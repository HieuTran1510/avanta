import {
  ChatMessage,
  ChatSessionMessageSnapshot,
  ChatbotSessionRecord,
  CitedSOPVerification,
  EquipmentModel,
  SOPArticle,
  SupportTicket,
  TicketPriority
} from '../types';

export interface ChatCustomerProfile {
  hospitalClinic?: string;
  contactPerson?: string;
  phone?: string;
  serialNumber?: string;
}

const BOILERPLATE_USER_PATTERNS = [
  /^xin chào/i,
  /^tôi cần hỗ trợ kỹ thuật về máy/i,
  /^hướng dẫn bảo trì đầu ngày$/i,
  /^kiểm tra lại hiện tượng trên máy$/i,
  /^đã thực hiện nhưng vẫn còn lỗi$/i
];

function isBoilerplateUserText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return BOILERPLATE_USER_PATTERNS.some((re) => re.test(trimmed));
}

export function toMessageSnapshots(messages: ChatMessage[]): ChatSessionMessageSnapshot[] {
  return messages
    .filter((m) => m.id !== 'init-1')
    .map((m) => {
      const sopIds = new Set<string>();
      if (m.matchedSOP?.id) sopIds.add(m.matchedSOP.id);
      if (Array.isArray(m.citedSopIds)) {
        m.citedSopIds.forEach((id) => {
          if (id) sopIds.add(id);
        });
      }
      if (Array.isArray(m.citedPdfs)) {
        m.citedPdfs.forEach((c) => {
          if (c.sopId) sopIds.add(c.sopId);
        });
      }
      return {
        id: m.id,
        sender: m.sender,
        text: m.text.trim(),
        timestamp: m.timestamp,
        citedSopIds: sopIds.size > 0 ? Array.from(sopIds) : undefined
      };
    });
}

export function extractCitedSOPVerifications(
  messages: ChatMessage[],
  allSops: SOPArticle[],
  existing: CitedSOPVerification[] = [],
  fallbackMatchedSopId?: string
): CitedSOPVerification[] {
  const existingById = new Map<string, CitedSOPVerification>();
  existing.forEach((item) => {
    if (item.sopId) existingById.set(item.sopId, item);
  });

  const sopById = new Map<string, SOPArticle>();
  allSops.forEach((s) => sopById.set(s.id, s));

  const collectedMap = new Map<string, CitedSOPVerification>();
  const nowIso = new Date().toISOString();

  const registerSop = (
    sopId: string,
    opts?: {
      sopTitle?: string;
      errorCode?: string;
      equipmentModel?: EquipmentModel;
      fileName?: string;
      pdfAttachment?: SOPArticle['pdfAttachment'];
      excerpt?: string;
      matchedKeywords?: string[];
    }
  ) => {
    if (!sopId) return;
    const sopObj = sopById.get(sopId);
    const prev = existingById.get(sopId) || collectedMap.get(sopId);

    const resolvedModel: EquipmentModel =
      opts?.equipmentModel ||
      sopObj?.equipmentModel ||
      prev?.equipmentModel ||
      'Zybio EXC200/220';

    const resolvedTitle =
      opts?.sopTitle ||
      sopObj?.title ||
      prev?.sopTitle ||
      `Tài liệu SOP ${sopId}`;

    const resolvedErrorCode =
      (opts?.errorCode || sopObj?.errorCode || prev?.errorCode || '').trim() || undefined;

    const resolvedPdf =
      opts?.pdfAttachment || sopObj?.pdfAttachment || prev?.pdfAttachment;

    const resolvedFileName =
      opts?.fileName ||
      resolvedPdf?.fileName ||
      sopObj?.sourceFile ||
      prev?.fileName ||
      undefined;

    const resolvedExcerpt =
      opts?.excerpt ||
      sopObj?.symptom ||
      prev?.excerpt ||
      undefined;

    const mergedKeywords = Array.from(
      new Set([...(prev?.matchedKeywords || []), ...(opts?.matchedKeywords || [])])
    );

    collectedMap.set(sopId, {
      sopId,
      sopTitle: resolvedTitle,
      errorCode: resolvedErrorCode,
      equipmentModel: resolvedModel,
      fileName: resolvedFileName,
      pdfAttachment: resolvedPdf,
      excerpt: resolvedExcerpt,
      matchedKeywords: mergedKeywords.length > 0 ? mergedKeywords : undefined,
      citedAt: prev?.citedAt || nowIso,
      verificationStatus: prev?.verificationStatus || 'pending',
      verifiedBy: prev?.verifiedBy,
      verifiedAt: prev?.verifiedAt,
      verificationNote: prev?.verificationNote
    });
  };

  for (const msg of messages) {
    if (msg.sender !== 'bot') continue;

    if (msg.matchedSOP) {
      registerSop(msg.matchedSOP.id, {
        sopTitle: msg.matchedSOP.title,
        errorCode: msg.matchedSOP.errorCode,
        equipmentModel: msg.matchedSOP.equipmentModel,
        fileName: msg.matchedSOP.pdfAttachment?.fileName || msg.matchedSOP.sourceFile,
        pdfAttachment: msg.matchedSOP.pdfAttachment,
        excerpt: msg.matchedSOP.symptom,
        matchedKeywords: msg.searchKeywordsUsed
      });
    }

    if (Array.isArray(msg.citedPdfs)) {
      msg.citedPdfs.forEach((cite) => {
        registerSop(cite.sopId, {
          sopTitle: cite.sopTitle,
          errorCode: cite.errorCode,
          equipmentModel: cite.equipmentModel,
          fileName: cite.fileName,
          pdfAttachment: cite.pdfAttachment,
          excerpt: cite.excerpt,
          matchedKeywords: cite.matchedKeywords
        });
      });
    }

    if (Array.isArray(msg.citedSopIds)) {
      msg.citedSopIds.forEach((id) => {
        registerSop(id, { matchedKeywords: msg.searchKeywordsUsed });
      });
    }
  }

  if (fallbackMatchedSopId) {
    registerSop(fallbackMatchedSopId);
  }

  return Array.from(collectedMap.values());
}

export function collectCitedSOPsFromSession(
  session: ChatbotSessionRecord,
  allSops: SOPArticle[]
): CitedSOPVerification[] {
  const existing = Array.isArray(session.citedSops) ? session.citedSops : [];
  const existingById = new Map(existing.map((c) => [c.sopId, c]));
  const sopById = new Map(allSops.map((s) => [s.id, s]));
  const resultMap = new Map<string, CitedSOPVerification>();

  existing.forEach((item) => {
    resultMap.set(item.sopId, item);
  });

  const addByIdOrCode = (sopId?: string, sopCode?: string) => {
    const matched =
      (sopId ? sopById.get(sopId) : undefined) ||
      (sopCode
        ? allSops.find(
            (s) =>
              s.equipmentModel === session.equipmentModel &&
              s.errorCode?.trim().toLowerCase() === sopCode.trim().toLowerCase()
          ) ||
          allSops.find((s) => s.errorCode?.trim().toLowerCase() === sopCode.trim().toLowerCase())
        : undefined);

    if (!matched) return;
    const prev = existingById.get(matched.id) || resultMap.get(matched.id);
    resultMap.set(matched.id, {
      sopId: matched.id,
      sopTitle: matched.title,
      errorCode: matched.errorCode || prev?.errorCode,
      equipmentModel: matched.equipmentModel,
      fileName: matched.pdfAttachment?.fileName || matched.sourceFile || prev?.fileName,
      pdfAttachment: matched.pdfAttachment || prev?.pdfAttachment,
      excerpt: matched.symptom || prev?.excerpt,
      matchedKeywords: prev?.matchedKeywords || session.classification?.keywordsDetected,
      citedAt: prev?.citedAt || session.lastActivityAt || session.startedAt || new Date().toISOString(),
      verificationStatus: prev?.verificationStatus || 'pending',
      verifiedBy: prev?.verifiedBy,
      verifiedAt: prev?.verifiedAt,
      verificationNote: prev?.verificationNote
    });
  };

  if (Array.isArray(session.messages)) {
    session.messages.forEach((m) => {
      m.citedSopIds?.forEach((id) => addByIdOrCode(id));
    });
  }
  addByIdOrCode(session.matchedSOPId, session.matchedSOPCode);

  return Array.from(resultMap.values());
}

export function extractChatContextDetails(
  userTexts: string[],
  fallbackModel: EquipmentModel,
  customerProfile?: ChatCustomerProfile,
  citedSops: CitedSOPVerification[] = [],
  detectedFaultCode?: string
): {
  equipmentModel: EquipmentModel;
  errorCode?: string;
  serialNumber?: string;
  hospitalClinic?: string;
  contactPerson?: string;
  phone?: string;
  priority: TicketPriority;
} {
  const joined = userTexts.join('\n');
  const lower = joined.toLowerCase();

  let equipmentModel: EquipmentModel = fallbackModel;
  if (lower.includes('z3 crp') || lower.includes('z3crp')) {
    equipmentModel = 'Zybio Z3 CRP';
  } else if (lower.includes('z50') || lower.includes('5 thành phần') || lower.includes('5tp')) {
    equipmentModel = 'Zybio Z50';
  } else if (lower.includes('fs-205') || lower.includes('fs205') || lower.includes('fs 205')) {
    equipmentModel = 'FS-205';
  } else if (lower.includes('exc200') || lower.includes('exc220') || lower.includes('exc 200')) {
    equipmentModel = 'Zybio EXC200/220';
  }

  let errorCode = detectedFaultCode?.trim() || citedSops.find((c) => c.errorCode)?.errorCode;
  if (!errorCode) {
    const codeMatch = joined.match(/\b([EHZ][0-9]{3}|FS[0-9]{3}|FS-[A-Z]+-[0-9]{2}|ERR-[0-9]{2,4})\b/i);
    if (codeMatch?.[1]) {
      errorCode = codeMatch[1].toUpperCase();
    }
  }

  let serialNumber = customerProfile?.serialNumber?.trim() || undefined;
  if (!serialNumber) {
    const snMatch = joined.match(/(?:s\/n|sn|serial|số máy)[\s:#]*([A-Za-z0-9\-_]{4,24})/i);
    if (snMatch?.[1]) {
      serialNumber = snMatch[1].trim().toUpperCase();
    }
  }

  let phone = customerProfile?.phone?.trim() || undefined;
  if (!phone) {
    const phoneMatch = joined.match(/(?:\+84|84|0)(?:[3|5|7|8|9][0-9]{8}\b|[2][0-9]{9}\b|[1-9][0-9]{8}\b)/);
    if (phoneMatch?.[0]) phone = phoneMatch[0];
  }

  const urgentKeywords = ['khẩn', 'gấp', 'ngừng chạy', 'cháy', 'khét', 'rò điện', 'vỡ cuvette', 'tràn hóa chất', 'không khắc phục được'];
  const priority: TicketPriority = urgentKeywords.some((k) => lower.includes(k)) ? 'urgent' : 'normal';

  return {
    equipmentModel,
    errorCode,
    serialNumber,
    hospitalClinic: customerProfile?.hospitalClinic?.trim() || undefined,
    contactPerson: customerProfile?.contactPerson?.trim() || undefined,
    phone,
    priority
  };
}

export function buildConciseChatTicketSummary(params: {
  equipmentModel: EquipmentModel;
  userQueries: string[];
  citedSops?: CitedSOPVerification[];
  faultLabel?: string;
  errorCode?: string;
  customerFeedbackUnhelpful?: boolean;
  escalationReasonLabel?: string;
}): {
  conciseIssueDescription: string;
  chatSummary: string;
} {
  const meaningfulQueries = Array.from(
    new Set(
      params.userQueries
        .map((q) => q.replace(/\s+/g, ' ').trim())
        .filter((q) => q.length > 0 && !isBoilerplateUserText(q))
    )
  );

  const primaryQueries = meaningfulQueries.slice(0, 3).map((q) => (q.length > 130 ? `${q.slice(0, 127)}...` : q));
  const citedList = params.citedSops || [];
  const citedLabels = citedList.map((c) =>
    `${c.errorCode ? `[${c.errorCode}] ` : ''}${c.sopTitle}${c.fileName ? ` (${c.fileName})` : ''}`
  );

  const symptomsLine =
    primaryQueries.length > 0
      ? primaryQueries.join(' → ')
      : params.faultLabel || `Yêu cầu hỗ trợ kỹ thuật máy ${params.equipmentModel}`;

  const conciseIssueDescription = [
    params.errorCode ? `[${params.errorCode}]` : '',
    symptomsLine,
    citedList.length > 0
      ? `(Đã trích dẫn ${citedList.length} SOP trên chat${params.customerFeedbackUnhelpful ? ', KTV phản hồi chưa xử lý dứt điểm' : ''})`
      : ''
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const summaryLines: string[] = [
    `• Thiết bị & Mã lỗi: ${params.equipmentModel}${params.errorCode ? ` — Mã lỗi ${params.errorCode}` : ''}${params.faultLabel ? ` (${params.faultLabel.replace(/^\[.*?\]\s*/, '')})` : ''}`,
    `• Tóm tắt trao đổi KH: ${symptomsLine}`,
    `• SOP đã trích dẫn cho KH: ${citedLabels.length > 0 ? citedLabels.join('; ') : 'Chưa trích dẫn SOP cụ thể trên chat'}`,
    `• Tình trạng & Đề xuất: ${
      params.escalationReasonLabel
        ? `${params.escalationReasonLabel} — Cần kỹ sư liên hệ xác minh & hỗ trợ xử lý.`
        : params.customerFeedbackUnhelpful
        ? 'Khách hàng thử theo hướng dẫn chưa khắc phục triệt để — Đề nghị kỹ sư tiếp nhận & kiểm chứng lại SOP đã trích dẫn.'
        : 'Chuyển kỹ sư theo dõi xử lý & kiểm chứng độ chính xác của tài liệu SOP đã trích dẫn.'
    }`
  ];

  return {
    conciseIssueDescription,
    chatSummary: summaryLines.join('\n')
  };
}

export function buildAutoTicketPayloadFromLiveChat(params: {
  sessionId: string;
  messages: ChatMessage[];
  allSops: SOPArticle[];
  selectedModel: EquipmentModel;
  customerProfile?: ChatCustomerProfile;
  detectedFaultCode?: string;
  detectedFaultLabel?: string;
  existingCitedSops?: CitedSOPVerification[];
  escalationReasonLabel?: string;
}): Omit<SupportTicket, 'id' | 'ticketCode' | 'createdAt' | 'status' | 'source'> {
  const userQueries = params.messages.filter((m) => m.sender === 'user').map((m) => m.text);
  const citedSops = extractCitedSOPVerifications(params.messages, params.allSops, params.existingCitedSops);
  const ctx = extractChatContextDetails(
    userQueries,
    params.selectedModel,
    params.customerProfile,
    citedSops,
    params.detectedFaultCode
  );

  const hasUnhelpful = params.messages.some((m) => m.feedback?.rating === 'unhelpful');
  const { conciseIssueDescription, chatSummary } = buildConciseChatTicketSummary({
    equipmentModel: ctx.equipmentModel,
    userQueries,
    citedSops,
    faultLabel: params.detectedFaultLabel,
    errorCode: ctx.errorCode,
    customerFeedbackUnhelpful: hasUnhelpful,
    escalationReasonLabel: params.escalationReasonLabel
  });

  return {
    hospitalClinic: ctx.hospitalClinic || 'Khách hàng từ Chatbot AI',
    department: 'Khoa Xét nghiệm',
    contactPerson: ctx.contactPerson || 'KTV Trực Máy',
    phone: ctx.phone || 'Chưa cung cấp',
    equipmentModel: ctx.equipmentModel,
    serialNumber: ctx.serialNumber,
    errorCode: ctx.errorCode,
    issueDescription: conciseIssueDescription,
    priority: ctx.priority,
    chatSessionId: params.sessionId,
    chatSummary,
    chatTranscript: toMessageSnapshots(params.messages),
    citedSopVerifications: citedSops
  };
}

export function buildAutoTicketPayloadFromSession(
  session: ChatbotSessionRecord,
  allSops: SOPArticle[],
  overrides?: ChatCustomerProfile
): Omit<SupportTicket, 'id' | 'ticketCode' | 'createdAt' | 'status' | 'source'> {
  const citedSops = collectCitedSOPsFromSession(session, allSops);
  const userQueries =
    session.messages && session.messages.length > 0
      ? session.messages.filter((m) => m.sender === 'user').map((m) => m.text)
      : session.userQuerySnippets || [];

  const ctx = extractChatContextDetails(
    userQueries,
    session.equipmentModel,
    {
      hospitalClinic: overrides?.hospitalClinic || session.hospitalClinic,
      contactPerson: overrides?.contactPerson || session.contactPerson,
      phone: overrides?.phone || session.userPhone,
      serialNumber: overrides?.serialNumber || session.serialNumber
    },
    citedSops,
    session.classification?.faultCode || session.matchedSOPCode
  );

  const { conciseIssueDescription, chatSummary } = buildConciseChatTicketSummary({
    equipmentModel: ctx.equipmentModel,
    userQueries,
    citedSops,
    faultLabel: session.classification?.faultLabel || session.classification?.natureLabel,
    errorCode: ctx.errorCode,
    customerFeedbackUnhelpful: session.feedbackRating === 'unhelpful'
  });

  const fallbackTranscript: ChatSessionMessageSnapshot[] =
    session.messages && session.messages.length > 0
      ? session.messages
      : (session.userQuerySnippets || []).map((q, idx) => ({
          id: `${session.id}-q-${idx}`,
          sender: 'user',
          text: q,
          timestamp: session.startedAt ? new Date(session.startedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''
        }));

  return {
    hospitalClinic: ctx.hospitalClinic || session.hospitalClinic || 'Khách hàng từ phiên chat AI',
    department: 'Khoa Xét nghiệm',
    contactPerson: ctx.contactPerson || session.contactPerson || 'KTV Trực Máy',
    phone: ctx.phone || session.userPhone || 'Chưa cung cấp',
    equipmentModel: ctx.equipmentModel,
    serialNumber: ctx.serialNumber,
    errorCode: ctx.errorCode,
    issueDescription: conciseIssueDescription,
    priority: session.escalatedToEngineer ? 'urgent' : ctx.priority,
    escalationReason: session.escalatedToEngineer ? 'bot_unresolved' : undefined,
    chatSessionId: session.id,
    chatSummary: session.chatSummary || chatSummary,
    chatTranscript: fallbackTranscript,
    citedSopVerifications: citedSops
  };
}
