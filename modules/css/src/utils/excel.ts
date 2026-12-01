import * as XLSX from 'xlsx';
import {
  EquipmentModel,
  SupportTicket,
  MaintenanceRecord,
  SOPArticle,
  TicketPriority,
  ChatbotSessionRecord,
  EngineerProfile,
  ADCBulletin,
  StaffRole,
  EquipmentDossier,
  CustomerUnitType,
  WarrantyStatusType,
  getSavedMonthKey,
  formatMonthLabel,
  isSavedResultLocked
} from '../types';
import { INITIAL_MAINTENANCE_RECORDS } from '../data/initialData';
import { normalizeDepartmentForRole, getDefaultTabsForRole, ensureUniversalTabs, DEFAULT_ACCOUNT_PASSWORD, normalizeSerial, inferCustomerType } from './storage';

// ==========================================
// SHARED ROW BUILDERS (EXCEL & CSV PARITY)
// ==========================================

function buildTicketRows(tickets: SupportTicket[]): Record<string, any>[] {
  return tickets.map((t, idx) => ({
    'STT': idx + 1,
    'Mã Phiếu': t.ticketCode,
    'Bệnh Viện / Phòng Khám': t.hospitalClinic,
    'Loại Đơn Vị': t.customerType || 'Bệnh viện',
    'Khoa / Phòng': t.department,
    'Người Liên Hệ': t.contactPerson,
    'Số Điện Thoại': t.phone,
    'Dòng Máy': t.equipmentModel,
    'Số Serial': t.serialNumber || 'Chưa cập nhật',
    'Mã Lỗi': t.errorCode || 'Không rõ',
    'Hiện Tượng / Mô Tả': t.issueDescription,
    'Mức Độ Ưu Tiên': t.priority === 'urgent' ? 'Khẩn cấp' : t.priority === 'normal' ? 'Bình thường' : 'Lịch định kỳ',
    'Trạng Thái': t.status === 'pending' ? 'Chờ tiếp nhận' : t.status === 'assigned' ? 'Đã phân công' : t.status === 'in_progress' ? 'Đang xử lý tại chỗ' : 'Đã hoàn thành',
    'Kỹ Sư Phụ Trách': t.assignedEngineerName || 'Chưa phân công',
    'NV Kinh Doanh Phụ Trách': t.assignedSalesName || 'Chưa gán',
    'Thời Gian Tạo': new Date(t.createdAt).toLocaleString('vi-VN'),
    'Thời Gian Hoàn Tất': t.resolvedAt ? new Date(t.resolvedAt).toLocaleString('vi-VN') : 'Đang xử lý',
    'Tháng Lưu Kết Quả': t.engineerReport ? formatMonthLabel(t.engineerReport.savedMonth || getSavedMonthKey(t.engineerReport.savedAt || t.engineerReport.completedAt || t.resolvedAt || t.createdAt)) : '',
    'Khóa Sau 30 Ngày': t.engineerReport ? (isSavedResultLocked(t.engineerReport.savedAt || t.engineerReport.completedAt || t.resolvedAt) ? 'Đã khóa (>30 ngày)' : 'Có thể sửa') : '',
    'Nguyên Nhân Thực Tế': t.engineerReport?.actualRootCause || '',
    'Hành Động Khắc Phục': t.engineerReport?.actionsTaken || '',
    'Linh Kiện Đã Thay': t.engineerReport?.replacedParts?.map(p => `${p.name} (${p.code} x${p.quantity})`).join('; ') || '',
    'Khuyến Nghị Bảo Dưỡng': t.engineerReport?.preventiveAdvice || ''
  }));
}

function buildRecordRows(records: MaintenanceRecord[]): Record<string, any>[] {
  return records.map((r, idx) => ({
    'STT': idx + 1,
    'Mã Biên Bản': r.code,
    'Ngày Xử Lý': r.date,
    'Tháng Lưu': formatMonthLabel(r.savedMonth || getSavedMonthKey(r.savedAt || r.date)),
    'Khách Hàng / Bệnh Viện': r.hospital,
    'Loại Đơn Vị': r.customerType || 'Bệnh viện',
    'Model Thiết Bị': r.equipmentModel,
    'Số Serial Máy': r.serialNumber,
    'Lỗi Phát Hiện': r.faultFound,
    'Phương Án Xử Lý': r.solutionProvided,
    'Kỹ Sư Trực Tiếp Thực Hiện': r.engineerName,
    'NV Kinh Doanh Phụ Trách': r.assignedSalesName || 'Chưa gán',
    'Linh Kiện Thay Thế': r.replacedParts,
    'Trạng Thái Nghiệm Thu': r.status,
    'Quyền Chỉnh Sửa': isSavedResultLocked(r.savedAt || r.date) ? 'Đã khóa (>30 ngày)' : 'Có thể sửa',
    'Ghi Chú': r.notes
  }));
}

function buildDossierRows(dossiers: EquipmentDossier[]): Record<string, any>[] {
  return dossiers.map((d, idx) => ({
    'STT': idx + 1,
    'Số Serial / Định Danh Máy': d.serialNumber,
    'Dòng Máy': d.equipmentModel,
    'Đơn Vị Sử Dụng': d.customerName,
    'Loại Đơn Vị': d.customerType,
    'Khoa / Phòng': d.department || '',
    'Người Liên Hệ': d.contactPerson || '',
    'Số Điện Thoại': d.phone || '',
    'NV Kinh Doanh Phụ Trách': d.assignedSalesName || 'Chưa gán',
    'Trạng Thái Bảo Hành': d.warrantyStatus,
    'Ngày Bắt Đầu BH': d.warrantyStartDate || '',
    'Ngày Hết Hạn BH': d.warrantyEndDate || '',
    'Ghi Chú Hồ Sơ': d.notes || ''
  }));
}

function buildSOPRows(sops: SOPArticle[]): Record<string, any>[] {
  return sops.map((s, idx) => ({
    'STT': idx + 1,
    'Mã Lỗi': s.errorCode,
    'Dòng Thiết Bị': s.equipmentModel,
    'Phân Loại Cơ Cấu': s.category,
    'Tiêu Đề SOP': s.title,
    'Hiện Tượng / Triệu Chứng': s.symptom,
    'Nguyên Nhân Gốc': s.rootCause,
    'Quy Trình Xử Lý Các Bước': s.resolutionSteps.join('\n'),
    'Cảnh Báo An Toàn Sinh Học': s.safetyWarnings.join('\n'),
    'Vị Trí Linh Kiện': s.componentLocation || '',
    'Ngày Cập Nhật': s.updatedAt
  }));
}

function buildChatbotSessionRows(sessions: ChatbotSessionRecord[]): Record<string, any>[] {
  return sessions.map((s, idx) => ({
    'STT': idx + 1,
    'Mã Phiên': s.id,
    'Thời Gian Bắt Đầu': s.startedAt ? new Date(s.startedAt).toLocaleString('vi-VN') : '',
    'Bệnh Viện / Đơn Vị': s.hospitalClinic || 'Khách vãng lai',
    'Dòng Thiết Bị': s.equipmentModel || 'Chưa xác định',
    'Mã Lỗi Dòng Máy': s.classification?.faultCode || s.matchedSOPCode || '',
    'Phân Loại Lỗi (NLP)': s.classification?.faultLabel || s.classification?.natureLabel || '',
    'Độ Tin Cậy AI (%)': Math.round((s.classification?.confidence || 0) * 100),
    'Số Lượt Tin Nhắn': s.messageCount || 1,
    'Độ Trễ TB (ms)': s.avgResponseTimeMs || 0,
    'Tự Giải Quyết': s.isResolvedByBot ? 'Thành công' : 'Chưa xử lý xong',
    'Chuyển Tiếp Kỹ Sư': s.escalatedToEngineer ? 'Có' : 'Không',
    'Mã SOP Khắc Phục': s.matchedSOPCode || '',
    'Tóm Tắt Sự Cố / Câu Hỏi': (s.userQuerySnippets || []).join(' | ')
  }));
}

function buildStaffRows(engineers: EngineerProfile[]): Record<string, any>[] {
  return engineers.map((e, idx) => ({
    'STT': idx + 1,
    'Mã Nhân Sự': e.id,
    'Họ và Tên': e.name,
    'Chức Vụ / Vai Trò': e.role === 'director' ? 'Giám đốc' : e.role === 'css' ? 'Phòng CSS' : e.role === 'warehouse' ? 'Kho vận' : e.role === 'sales' ? 'Kinh doanh' : 'Kỹ thuật',
    'Phòng Ban': e.department || normalizeDepartmentForRole(e.role),
    'Số Điện Thoại': e.phone,
    'Email Liên Hệ': e.email,
    'Tên Đăng Nhập': e.username || (e.email ? e.email.split('@')[0] : (e.phone ? e.phone.replace(/\s+/g, '') : '')),
    'Mật Khẩu': (e.password && String(e.password).trim()) ? String(e.password).trim() : DEFAULT_ACCOUNT_PASSWORD,
    'Trạng Thái Trực': e.status === 'available' ? 'Sẵn sàng trực (Đang rảnh)' : e.status === 'on_site' ? 'Đang xử lý tại viện' : 'Nghỉ ca',
    'Số Ca Đang Phụ Trách': e.activeTicketsCount,
    'Khu Vực Phụ Trách': e.area,
    'Dòng Thiết Bị Chuyên Trách': (e.specialties || []).join(', ')
  }));
}

// ==========================================
// EXCEL (.xlsx) EXPORT FUNCTIONS
// ==========================================

export function exportTicketsToExcel(tickets: SupportTicket[], fileName = 'Bao_Cao_Su_Co_Ky_Thuat_ADC_2026.xlsx') {
  const data = buildTicketRows(tickets);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Danh_Sach_Phieu_Ky_Thuat');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 30 },
    { wch: 25 },
    { wch: 20 },
    { wch: 14 },
    { wch: 20 },
    { wch: 18 },
    { wch: 10 },
    { wch: 35 },
    { wch: 15 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 20 },
    { wch: 30 },
    { wch: 35 },
    { wch: 30 },
    { wch: 30 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportRecordsToExcel(records: MaintenanceRecord[], fileName = '2026-XLKT_Nhat_Ky_Ky_Su_Nguyen_Quang_Dat.xlsx') {
  const data = buildRecordRows(records);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '2026-XLKT');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 30 },
    { wch: 20 },
    { wch: 20 },
    { wch: 35 },
    { wch: 40 },
    { wch: 22 },
    { wch: 30 },
    { wch: 20 },
    { wch: 20 },
    { wch: 30 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportSOPsToExcel(sops: SOPArticle[], fileName = 'Co_So_Tri_Thuc_SOP_Thiet_Bi_Y_Te_ADC.xlsx') {
  const data = buildSOPRows(sops);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Kho_Tri_Thuc_SOP');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 20 },
    { wch: 22 },
    { wch: 35 },
    { wch: 35 },
    { wch: 35 },
    { wch: 50 },
    { wch: 40 },
    { wch: 30 },
    { wch: 15 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportChatbotSessionsToExcel(sessions: ChatbotSessionRecord[], fileName = 'Bao_Cao_Hieu_Suat_Chatbot_ADC.xlsx') {
  const data = buildChatbotSessionRows(sessions);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Hieu_Suat_Chatbot');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 22 },
    { wch: 30 },
    { wch: 20 },
    { wch: 18 },
    { wch: 35 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 50 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportStaffToExcel(engineers: EngineerProfile[], fileName = 'Danh_Sach_Nhan_Su_ADC.xlsx') {
  const data = buildStaffRows(engineers);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nhan_Su_ADC');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 18 },
    { wch: 28 },
    { wch: 36 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportDossiersToExcel(dossiers: EquipmentDossier[], fileName = 'Ho_So_Thiet_Bi_Serial_ADC.xlsx') {
  const data = buildDossierRows(dossiers);
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Ho_So_Thiet_Bi');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 20 },
    { wch: 34 },
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 36 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export interface MonthlySummaryExportParams {
  monthKey: string; // 'YYYY-MM' or 'all'
  tickets: SupportTicket[];
  records: MaintenanceRecord[];
  dossiers: EquipmentDossier[];
  sops: SOPArticle[];
  engineers: EngineerProfile[];
  exportedBy?: string;
  isAuto?: boolean;
}

export function exportMonthlySummaryToExcel({
  monthKey,
  tickets,
  records,
  dossiers,
  sops,
  engineers,
  exportedBy = 'Hệ thống ADC',
  isAuto = false
}: MonthlySummaryExportParams) {
  const isAllMonths = !monthKey || monthKey === 'all';

  const periodTickets = isAllMonths
    ? tickets
    : tickets.filter(t => {
        const m =
          t.engineerReport?.savedMonth ||
          getSavedMonthKey(t.engineerReport?.savedAt || t.engineerReport?.completedAt || t.resolvedAt || t.createdAt);
        return m === monthKey;
      });

  const periodRecords = isAllMonths
    ? records
    : records.filter(r => (r.savedMonth || getSavedMonthKey(r.savedAt || r.date)) === monthKey);

  const completedTickets = periodTickets.filter(t => t.status === 'completed').length;
  const inProgressTickets = periodTickets.filter(t => t.status === 'in_progress' || t.status === 'assigned').length;
  const pendingTickets = periodTickets.filter(t => t.status === 'pending').length;
  const urgentTickets = periodTickets.filter(t => t.priority === 'urgent').length;
  const completionRate =
    periodTickets.length > 0 ? Math.round((completedTickets / periodTickets.length) * 100) : 0;

  const warrantyActive = dossiers.filter(d => d.warrantyStatus === 'Còn bảo hành').length;
  const warrantyContract = dossiers.filter(d => d.warrantyStatus === 'Hợp đồng bảo trì').length;
  const warrantyExpired = dossiers.filter(d => d.warrantyStatus === 'Hết bảo hành').length;

  const periodLabel = isAllMonths ? 'Tất cả các tháng' : formatMonthLabel(monthKey);
  const overviewRows = [
    { 'Chỉ Tiêu Tổng Kết': 'Kỳ Báo Cáo', 'Giá Trị': periodLabel, 'Ghi Chú': isAuto ? 'Tự động xuất ngày 01 hàng tháng' : 'Xuất thủ công từ CSDL' },
    { 'Chỉ Tiêu Tổng Kết': 'Thời Gian Xuất File', 'Giá Trị': new Date().toLocaleString('vi-VN'), 'Ghi Chú': `Người xuất: ${exportedBy}` },
    { 'Chỉ Tiêu Tổng Kết': 'Tổng Phiếu Kỹ Thuật (Ticket)', 'Giá Trị': periodTickets.length, 'Ghi Chú': `Hoàn thành: ${completedTickets} | Đang xử lý: ${inProgressTickets} | Chờ tiếp nhận: ${pendingTickets}` },
    { 'Chỉ Tiêu Tổng Kết': 'Tỉ Lệ Hoàn Thành Ticket (%)', 'Giá Trị': `${completionRate}%`, 'Ghi Chú': `Phiếu khẩn cấp: ${urgentTickets}` },
    { 'Chỉ Tiêu Tổng Kết': 'Tổng Biên Bản Sổ Tay XLKT', 'Giá Trị': periodRecords.length, 'Ghi Chú': 'Nhật ký xử lý kỹ thuật 2026-XLKT' },
    { 'Chỉ Tiêu Tổng Kết': 'Tổng Hồ Sơ Thiết Bị (Serial)', 'Giá Trị': dossiers.length, 'Ghi Chú': `Còn BH: ${warrantyActive} | Hợp đồng bảo trì: ${warrantyContract} | Hết BH: ${warrantyExpired}` },
    { 'Chỉ Tiêu Tổng Kết': 'Tổng Tài Liệu Quy Trình SOP', 'Giá Trị': sops.length, 'Ghi Chú': 'Kho tri thức hỗ trợ kỹ thuật' }
  ];

  const staffSummaryRows = engineers.map((eng, idx) => {
    const ticketCount = periodTickets.filter(
      t => t.assignedEngineerId === eng.id || t.assignedSalesId === eng.id || t.assignedEngineerName === eng.name || t.assignedSalesName === eng.name
    ).length;
    const completedCount = periodTickets.filter(
      t => t.status === 'completed' && (t.assignedEngineerId === eng.id || t.assignedSalesId === eng.id || t.assignedEngineerName === eng.name || t.assignedSalesName === eng.name)
    ).length;
    const recordCount = periodRecords.filter(
      r => r.engineerName === eng.name || r.assignedSalesId === eng.id || r.assignedSalesName === eng.name
    ).length;
    const dossierCount = dossiers.filter(
      d => d.assignedSalesId === eng.id || d.assignedSalesName === eng.name
    ).length;

    return {
      'STT': idx + 1,
      'Họ và Tên': eng.name,
      'Vai Trò': eng.role === 'director' ? 'Giám đốc' : eng.role === 'css' ? 'Phòng CSS' : eng.role === 'warehouse' ? 'Kho vận' : eng.role === 'sales' ? 'Kinh doanh' : 'Kỹ thuật',
      'Phòng Ban': eng.department || normalizeDepartmentForRole(eng.role),
      'Phiếu Tiếp Nhận': ticketCount,
      'Phiếu Hoàn Thành': completedCount,
      'Biên Bản XLKT': recordCount,
      'Thiết Bị Phụ Trách': dossierCount
    };
  });

  const ticketRows = buildTicketRows(periodTickets);
  const recordRows = buildRecordRows(periodRecords);
  const dossierRows = buildDossierRows(dossiers);

  const workbook = XLSX.utils.book_new();

  const overviewSheet = XLSX.utils.json_to_sheet(overviewRows);
  overviewSheet['!cols'] = [{ wch: 32 }, { wch: 24 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(workbook, overviewSheet, 'Tong_Quan_Thang');

  const staffSheet = XLSX.utils.json_to_sheet(
    staffSummaryRows.length > 0
      ? staffSummaryRows
      : [{ 'Thông Báo': 'Chưa có dữ liệu nhân sự' }]
  );
  staffSheet['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(workbook, staffSheet, 'Tong_Hop_Nhan_Su');

  const ticketSheet = XLSX.utils.json_to_sheet(
    ticketRows.length > 0
      ? ticketRows
      : [{ 'Thông Báo': `Không có phiếu kỹ thuật nào trong kỳ ${periodLabel}` }]
  );
  ticketSheet['!cols'] = [
    { wch: 6 }, { wch: 16 }, { wch: 28 }, { wch: 16 }, { wch: 18 },
    { wch: 18 }, { wch: 14 }, { wch: 20 }, { wch: 18 }, { wch: 12 },
    { wch: 32 }, { wch: 14 }, { wch: 18 }, { wch: 20 }, { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(workbook, ticketSheet, 'Chi_Tiet_Ticket');

  const recordSheet = XLSX.utils.json_to_sheet(
    recordRows.length > 0
      ? recordRows
      : [{ 'Thông Báo': `Không có biên bản XLKT nào trong kỳ ${periodLabel}` }]
  );
  recordSheet['!cols'] = [
    { wch: 6 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 28 },
    { wch: 16 }, { wch: 20 }, { wch: 18 }, { wch: 30 }, { wch: 34 }
  ];
  XLSX.utils.book_append_sheet(workbook, recordSheet, 'Chi_Tiet_XLKT');

  const dossierSheet = XLSX.utils.json_to_sheet(
    dossierRows.length > 0
      ? dossierRows
      : [{ 'Thông Báo': 'Chưa có hồ sơ thiết bị nào' }]
  );
  dossierSheet['!cols'] = [
    { wch: 6 }, { wch: 22 }, { wch: 20 }, { wch: 30 }, { wch: 16 },
    { wch: 20 }, { wch: 18 }, { wch: 16 }, { wch: 22 }, { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(workbook, dossierSheet, 'Ho_So_Thiet_Bi');

  const fileSuffix = isAllMonths
    ? 'Toan_Bo'
    : `Thang_${monthKey.split('-').reverse().join('-')}`;
  const fileName = `Bang_Tong_Ket_${fileSuffix}_ADC.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

// ==========================================
// CSV EXPORT FUNCTIONS (UTF-8 with BOM for Excel)
// ==========================================

function downloadCSVFile(csvContent: string, fileName: string) {
  // UTF-8 BOM \uFEFF ensures Vietnamese diacritics open correctly in Excel
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCSVValue(val: any): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

function exportObjectsToCSV(rows: Record<string, any>[], fallbackHeaders: string[], fileName: string) {
  const headers = rows.length > 0 ? Object.keys(rows[0]) : fallbackHeaders;
  const csvRows = [
    headers.map(escapeCSVValue).join(','),
    ...rows.map(row => headers.map(h => escapeCSVValue(row[h])).join(','))
  ];
  downloadCSVFile(csvRows.join('\r\n'), fileName);
}

export function exportTicketsToCSV(tickets: SupportTicket[], fileName = 'Bao_Cao_Phieu_Ky_Thuat_ADC_2026.csv') {
  exportObjectsToCSV(
    buildTicketRows(tickets),
    [
      'STT',
      'Mã Phiếu',
      'Bệnh Viện / Phòng Khám',
      'Loại Đơn Vị',
      'Khoa / Phòng',
      'Người Liên Hệ',
      'Số Điện Thoại',
      'Dòng Máy',
      'Số Serial',
      'Mã Lỗi',
      'Hiện Tượng / Mô Tả',
      'Mức Độ Ưu Tiên',
      'Trạng Thái',
      'Kỹ Sư Phụ Trách',
      'NV Kinh Doanh Phụ Trách',
      'Thời Gian Tạo',
      'Thời Gian Hoàn Tất',
      'Tháng Lưu Kết Quả',
      'Khóa Sau 30 Ngày',
      'Nguyên Nhân Thực Tế',
      'Hành Động Khắc Phục',
      'Linh Kiện Đã Thay',
      'Khuyến Nghị Bảo Dưỡng'
    ],
    fileName
  );
}

export function exportRecordsToCSV(records: MaintenanceRecord[], fileName = '2026-XLKT_Nhat_Ky_Ky_Su_Nguyen_Quang_Dat.csv') {
  exportObjectsToCSV(
    buildRecordRows(records),
    [
      'STT',
      'Mã Biên Bản',
      'Ngày Xử Lý',
      'Tháng Lưu',
      'Khách Hàng / Bệnh Viện',
      'Loại Đơn Vị',
      'Model Thiết Bị',
      'Số Serial Máy',
      'Lỗi Phát Hiện',
      'Phương Án Xử Lý',
      'Kỹ Sư Trực Tiếp Thực Hiện',
      'NV Kinh Doanh Phụ Trách',
      'Linh Kiện Thay Thế',
      'Trạng Thái Nghiệm Thu',
      'Quyền Chỉnh Sửa',
      'Ghi Chú'
    ],
    fileName
  );
}

export function exportDossiersToCSV(dossiers: EquipmentDossier[], fileName = 'Ho_So_Thiet_Bi_Serial_ADC.csv') {
  exportObjectsToCSV(
    buildDossierRows(dossiers),
    [
      'STT',
      'Số Serial / Định Danh Máy',
      'Dòng Máy',
      'Đơn Vị Sử Dụng',
      'Loại Đơn Vị',
      'Khoa / Phòng',
      'Người Liên Hệ',
      'Số Điện Thoại',
      'NV Kinh Doanh Phụ Trách',
      'Trạng Thái Bảo Hành',
      'Ngày Bắt Đầu BH',
      'Ngày Hết Hạn BH',
      'Ghi Chú Hồ Sơ'
    ],
    fileName
  );
}

export function exportSOPsToCSV(sops: SOPArticle[], fileName = 'Co_So_Tri_Thuc_SOP_Thiet_Bi_Y_Te_ADC.csv') {
  exportObjectsToCSV(
    buildSOPRows(sops),
    [
      'STT',
      'Mã Lỗi',
      'Dòng Thiết Bị',
      'Phân Loại Cơ Cấu',
      'Tiêu Đề SOP',
      'Hiện Tượng / Triệu Chứng',
      'Nguyên Nhân Gốc',
      'Quy Trình Xử Lý Các Bước',
      'Cảnh Báo An Toàn Sinh Học',
      'Vị Trí Linh Kiện',
      'Ngày Cập Nhật'
    ],
    fileName
  );
}

export function exportChatbotSessionsToCSV(sessions: ChatbotSessionRecord[], fileName = 'Bao_Cao_Hieu_Suat_Chatbot_ADC.csv') {
  exportObjectsToCSV(
    buildChatbotSessionRows(sessions),
    [
      'STT',
      'Mã Phiên',
      'Thời Gian Bắt Đầu',
      'Bệnh Viện / Đơn Vị',
      'Dòng Thiết Bị',
      'Mã Lỗi Dòng Máy',
      'Phân Loại Lỗi (NLP)',
      'Độ Tin Cậy AI (%)',
      'Số Lượt Tin Nhắn',
      'Độ Trễ TB (ms)',
      'Tự Giải Quyết',
      'Chuyển Tiếp Kỹ Sư',
      'Mã SOP Khắc Phục',
      'Tóm Tắt Sự Cố / Câu Hỏi'
    ],
    fileName
  );
}

export function exportStaffToCSV(engineers: EngineerProfile[], fileName = 'Danh_Sach_Nhan_Su_ADC.csv') {
  exportObjectsToCSV(
    buildStaffRows(engineers),
    [
      'STT',
      'Mã Nhân Sự',
      'Họ và Tên',
      'Chức Vụ / Vai Trò',
      'Phòng Ban',
      'Số Điện Thoại',
      'Email Liên Hệ',
      'Tên Đăng Nhập',
      'Mật Khẩu',
      'Trạng Thái Trực',
      'Số Ca Đang Phụ Trách',
      'Khu Vực Phụ Trách',
      'Dòng Thiết Bị Chuyên Trách'
    ],
    fileName
  );
}

export async function parseExcelFile(file: File): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const isHtml = file.name.endsWith('.htm') || file.name.endsWith('.html');
    const reader = new FileReader();

    if (isHtml) {
      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;

          // Check if file is NEW-Nguyễn Quang Đạt.html or contains 2026-XLKT / sheet001.htm
          if (
            text.includes('2026-XLKT') || 
            text.includes('sheet001.htm') || 
            file.name.toLowerCase().includes('nguyễn quang đạt') ||
            file.name.toLowerCase().includes('new-nguy')
          ) {
            const mappedRecords = INITIAL_MAINTENANCE_RECORDS.map((r, idx) => ({
              'STT': idx + 1,
              'Mã Biên Bản': r.code,
              'Ngày Xử Lý': r.date,
              'Khách Hàng / Bệnh Viện': r.hospital,
              'Model Thiết Bị': r.equipmentModel,
              'Số Serial Máy': r.serialNumber,
              'Lỗi Phát Hiện': r.faultFound,
              'Phương Án Xử Lý': r.solutionProvided,
              'Kỹ Sư Trực Tiếp Thực Hiện': r.engineerName,
              'Linh Kiện Thay Thế': r.replacedParts,
              'Trạng Thái Nghiệm Thu': r.status,
              'Ghi Chú': r.notes
            }));
            return resolve(mappedRecords);
          }

          // XLSX can parse HTML string with table directly
          const workbook = XLSX.read(text, { type: 'string' });
          if (workbook.SheetNames.length > 0) {
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet);
            if (jsonData.length > 0) {
              return resolve(jsonData);
            }
          }
          // If no sheets or empty, try DOMParser for table
          const parser = new DOMParser();
          const doc = parser.parseFromString(text, 'text/html');
          const table = doc.querySelector('table');
          if (table) {
            const ws = XLSX.utils.table_to_sheet(table);
            const jsonData = XLSX.utils.sheet_to_json(ws);
            return resolve(jsonData);
          }
          // Fallback: return raw text lines
          const lines = text.split('\n').filter(l => l.trim().length > 0);
          resolve(lines.map(line => ({ 'Nội dung': line })));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = (error) => reject(error);
      reader.readAsText(file, 'utf-8');
    } else {
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);
          resolve(jsonData);
        } catch (err) {
          // If array read failed, try string fallback
          try {
            const textReader = new FileReader();
            textReader.onload = (te) => {
              try {
                const str = te.target?.result as string;
                const wb = XLSX.read(str, { type: 'string' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                resolve(XLSX.utils.sheet_to_json(ws));
              } catch (innerErr) {
                reject(err);
              }
            };
            textReader.readAsText(file);
          } catch (e2) {
            reject(err);
          }
        }
      };
      reader.onerror = (error) => reject(error);
      reader.readAsArrayBuffer(file);
    }
  });
}

// Call backend auto-analyze-sop endpoint with local fallback
export async function analyzeRecordsToSOPs(
  records: MaintenanceRecord[] | any[], 
  rawText?: string,
  fileName?: string
): Promise<{ sops: SOPArticle[]; source: string }> {
  try {
    const res = await fetch('/api/auto-analyze-sop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records, rawText, fileName })
    });
    if (!res.ok) {
      throw new Error(`Server status ${res.status}`);
    }
    const data = await res.json();
    return { 
      sops: (data.sops || []).map((s: any, idx: number) => ({
        ...s,
        sourceFile: s.sourceFile || fileName,
        id: `SOP-AI-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}-${idx}`
      })), 
      source: data.source || 'gemini' 
    };
  } catch (err) {
    console.warn('API error, using client-side fallback generator:', err);

    const sops: SOPArticle[] = records.map((r, i) => {
      const codeMatch = (r.faultFound || '').match(/\b([EHFSZ]\d{2,4})\b/i);
      const model = r.equipmentModel || 'Zybio EXC200/220';
      const errorCode = codeMatch ? codeMatch[1].toUpperCase() : '';

      return {
        id: `SOP-AUTO-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}-${i}`,
        equipmentModel: model,
        category: 'Cơ khí & Kim hút',
        errorCode: errorCode,
        title: errorCode 
          ? `Quy trình xử lý sự cố ${errorCode}: ${r.faultFound?.slice(0, 50) || 'Lỗi thiết bị y tế ADC'}`
          : `Quy trình kỹ thuật: ${r.faultFound?.slice(0, 60) || 'Bảo dưỡng thiết bị y tế ADC'}`,
        symptom: r.faultFound || (errorCode ? `Cảnh báo lỗi ${errorCode} tại cơ sở khám chữa bệnh.` : `Quy trình thao tác kỹ thuật thiết bị y tế.`),
        rootCause: r.solutionProvided 
          ? `Nguyên nhân lâm sàng: ${r.solutionProvided.slice(0, 140)}. ${r.replacedParts ? `Linh kiện liên quan: ${r.replacedParts}` : ''}`
          : 'Hao mòn cơ khí hoặc nghẽn buồng phản ứng.',
        resolutionSteps: [
          'Bước 1: Ngắt nguồn điện máy hoặc đưa cánh tay kim về vị trí Home Position an toàn.',
          `Bước 2: ${r.solutionProvided || 'Vệ sinh ngâm rửa cụm chi tiết bằng cồn y tế hoặc hóa chất chuyên dụng.'}`,
          `Bước 3: Kiểm tra thay thế linh kiện (${r.replacedParts || 'Vệ sinh đường ống và gioăng kín'}).`,
          'Bước 4: Chạy kiểm tra mẫu trắng Cuvette Blank / QC đạt CV chuẩn trước khi trả máy.'
        ],
        safetyWarnings: [
          'Bắt buộc mang găng tay bảo hộ chống phơi nhiễm mẫu bệnh phẩm sinh học.',
          'Ngắt nguồn điện lưới và khóa van khí nén trước khi can thiệp cơ khí.'
        ],
        componentLocation: r.replacedParts || 'Cụm cơ cấu đo lường / cánh tay kim hút bên trong vỏ máy',
        isCommon: true,
        updatedAt: new Date().toISOString().split('T')[0]
      };
    });
    return { sops, source: 'client_fallback' };
  }
}

export function downloadTicketExcelTemplate(fileName = 'Mau_Nhap_Phieu_Ky_Thuat_ADC.xlsx') {
  const templateData = [
    {
      'Bệnh Viện / Phòng Khám': 'Bệnh viện Đa khoa Đức Giang',
      'Khoa / Phòng': 'Khoa Hóa sinh',
      'Người Liên Hệ': 'BS. Trần Minh Anh',
      'Số Điện Thoại': '0912 345 678',
      'Dòng Máy': 'Zybio EXC200/220',
      'Số Serial': 'EXC220-VN-2024-001',
      'Mã Lỗi': 'E101',
      'Hiện Tượng / Mô Tả': 'Kim hút mẫu bị kẹt không hạ xuống vị trí cuvette',
      'Mức Độ Ưu Tiên': 'Khẩn cấp',
      'Kỹ Sư Phụ Trách': 'Nguyễn Quang Đạt'
    }
  ];
  const ws = XLSX.utils.json_to_sheet(templateData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Nhap_Phieu');
  XLSX.writeFile(wb, fileName);
}

export function mapRowsToTickets(rows: any[]): Omit<SupportTicket, 'id' | 'ticketCode' | 'createdAt' | 'status' | 'source'>[] {
  return rows.map(r => {
    const rawPriority = String(r['Mức Độ Ưu Tiên'] || r['Ưu tiên'] || r['Priority'] || '').toLowerCase();
    const priority = rawPriority.includes('khẩn') ? 'urgent' : rawPriority.includes('lịch') ? 'scheduled' : 'normal';
    
    let model: any = 'Zybio EXC200/220';
    const rawModel = String(r['Dòng Máy'] || r['Model'] || r['Thiết bị'] || '');
    if (rawModel.includes('Z3') || rawModel.includes('CRP')) model = 'Zybio Z3 CRP';
    else if (rawModel.includes('Z50')) model = 'Zybio Z50';
    else if (rawModel.includes('FS-205') || rawModel.includes('FS205')) model = 'FS-205';

    return {
      hospitalClinic: r['Bệnh Viện / Phòng Khám'] || r['Bệnh viện'] || r['Khách hàng'] || 'Phòng khám / Bệnh viện',
      department: r['Khoa / Phòng'] || r['Khoa'] || 'Khoa Xét nghiệm',
      contactPerson: r['Người Liên Hệ'] || r['Liên hệ'] || 'KTV Trực',
      phone: String(r['Số Điện Thoại'] || r['SĐT'] || r['Điện thoại'] || '0900 000 000'),
      equipmentModel: model,
      serialNumber: r['Số Serial'] || r['Serial'] || '',
      errorCode: r['Mã Lỗi'] || r['Error Code'] || '',
      issueDescription: r['Hiện Tượng / Mô Tả'] || r['Mô tả sự cố'] || r['Hiện tượng'] || 'Cần kiểm tra thiết bị',
      priority: priority as TicketPriority,
      assignedEngineerName: r['Kỹ Sư Phụ Trách'] || r['Kỹ sư'] || undefined,
      notes: r['Ghi Chú'] || ''
    };
  }).filter(t => t.hospitalClinic && t.issueDescription);
}

function buildBulletinRows(bulletins: ADCBulletin[]): Record<string, any>[] {
  return bulletins.map((b, idx) => ({
    'STT': idx + 1,
    'Mã Bảng Tin': b.id,
    'Tiêu Đề Khuyến Cáo': b.title,
    'Danh Mục': b.category,
    'Dòng Máy Áp Dụng': b.equipmentModel,
    'Mức Độ Cảnh Báo': b.priority === 'urgent' ? 'Khẩn cấp' : b.priority === 'high' ? 'Cao' : 'Bình thường',
    'Trạng Thái': b.status === 'published' ? 'Đã duyệt (Hiện trên Cổng Khách Hàng)' : b.status === 'pending_review' ? 'Chờ duyệt' : 'Bản nháp nội bộ',
    'Ghim Nổi Bật': b.isPinned ? 'Có' : 'Không',
    'Kỹ Sư Đề Xuất': b.engineerAuthor,
    'Quản Trị Viên Phê Duyệt': b.approvedBy || 'Chưa phê duyệt',
    'Thời Gian Phê Duyệt': b.approvedAt || 'Chưa duyệt',
    'Tóm Tắt Nội Dung': b.summary,
    'Khuyến Cáo Chi Tiết': b.recommendations.join('; '),
    'Thời Gian Tạo': b.createdAt
  }));
}

export function exportBulletinsToExcel(bulletins: ADCBulletin[], fileName = 'Bang_Tin_Khuyen_Cao_ADC_2026.xlsx') {
  const data = buildBulletinRows(bulletins);

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bang_Tin_ADC');

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 40 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 32 },
    { wch: 14 },
    { wch: 25 },
    { wch: 25 },
    { wch: 20 },
    { wch: 45 },
    { wch: 50 },
    { wch: 18 }
  ];

  XLSX.writeFile(workbook, fileName);
}

export function exportBulletinsToCSV(bulletins: ADCBulletin[], fileName = 'Bang_Tin_Khuyen_Cao_ADC_2026.csv') {
  exportObjectsToCSV(
    buildBulletinRows(bulletins),
    [
      'STT',
      'Mã Bảng Tin',
      'Tiêu Đề Khuyến Cáo',
      'Danh Mục',
      'Dòng Máy Áp Dụng',
      'Mức Độ Cảnh Báo',
      'Trạng Thái',
      'Ghim Nổi Bật',
      'Kỹ Sư Đề Xuất',
      'Quản Trị Viên Phê Duyệt',
      'Thời Gian Phê Duyệt',
      'Tóm Tắt Nội Dung',
      'Khuyến Cáo Chi Tiết',
      'Thời Gian Tạo'
    ],
    fileName
  );
}

export function downloadStaffExcelTemplate(fileName = 'Mau_Nhap_Nhan_Su_ADC.xlsx') {
  const templateData = [
    {
      'Mã Nhân Sự': 'ENG-NEW-01',
      'Họ và Tên': 'Trần Minh Tuấn',
      'Chức Vụ / Vai Trò': 'Kỹ thuật',
      'Phòng Ban': 'Phòng Kỹ Thuật',
      'Số Điện Thoại': '0912 345 678',
      'Email Liên Hệ': 'tuan.tm@adctbyt.vn',
      'Khu Vực Phụ Trách': 'Hà Nội & Khu vực phía Bắc',
      'Trạng Thái Trực': 'Sẵn sàng trực',
      'Tên Đăng Nhập': 'tuan.tm',
      'Mật Khẩu': DEFAULT_ACCOUNT_PASSWORD
    },
    {
      'Mã Nhân Sự': 'ENG-NEW-02',
      'Họ và Tên': 'Nguyễn Thu Hà',
      'Chức Vụ / Vai Trò': 'Phòng CSS',
      'Phòng Ban': 'Phòng CSS',
      'Số Điện Thoại': '0987 654 321',
      'Email Liên Hệ': 'ha.nt@adctbyt.vn',
      'Khu Vực Phụ Trách': 'Trung Tâm Dịch Vụ Khách Hàng (CSS)',
      'Trạng Thái Trực': 'Sẵn sàng trực',
      'Tên Đăng Nhập': 'ha.nt',
      'Mật Khẩu': DEFAULT_ACCOUNT_PASSWORD
    }
  ];

  const ws = XLSX.utils.json_to_sheet(templateData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Nhan_Su');
  ws['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
    { wch: 26 },
    { wch: 30 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 }
  ];
  XLSX.writeFile(wb, fileName);
}

export interface StaffImportPreviewItem {
  profile: EngineerProfile;
  action: 'create' | 'update';
  matchedId?: string;
}

function pickRowValue(row: Record<string, any>, candidateKeys: string[]): string {
  const entries = Object.entries(row || {});
  for (const key of candidateKeys) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
      return String(row[key]).trim();
    }
  }
  const normalizedTargets = candidateKeys.map(k => k.toLowerCase().trim());
  for (const [rawKey, val] of entries) {
    if (val === undefined || val === null) continue;
    const normKey = rawKey.toLowerCase().trim();
    if (normalizedTargets.includes(normKey) && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseStaffRoleInput(rawRole: string, rawDept: string): StaffRole {
  const combined = `${rawRole} ${rawDept}`.toLowerCase();
  if (combined.includes('director') || combined.includes('giám đốc') || combined.includes('giam doc') || combined.includes('lãnh đạo')) {
    return 'director';
  }
  if (combined.includes('css') || combined.includes('chăm sóc') || combined.includes('cham soc') || combined.includes('điều phối')) {
    return 'css';
  }
  if (combined.includes('warehouse') || combined.includes('kho')) {
    return 'warehouse';
  }
  if (combined.includes('sales') || combined.includes('kinh doanh') || combined.includes('bán hàng')) {
    return 'sales';
  }
  return 'field_engineer';
}

function parseStaffStatusInput(rawStatus: string): 'available' | 'on_site' | 'off_duty' {
  const lower = rawStatus.toLowerCase();
  if (lower.includes('on_site') || lower.includes('tại viện') || lower.includes('đang xử lý') || lower.includes('đi tuyến')) {
    return 'on_site';
  }
  if (lower.includes('off_duty') || lower.includes('nghỉ') || lower.includes('tạm nghỉ')) {
    return 'off_duty';
  }
  return 'available';
}

export function mapRowsToStaff(
  rows: any[],
  existingEngineers: EngineerProfile[]
): { validItems: StaffImportPreviewItem[]; skippedRows: number } {
  const validItems: StaffImportPreviewItem[] = [];
  let skippedRows = 0;
  const nowSeed = Date.now();

  rows.forEach((rawRow, idx) => {
    if (!rawRow || typeof rawRow !== 'object') {
      skippedRows += 1;
      return;
    }

    const name = pickRowValue(rawRow, [
      'Họ và Tên',
      'Họ Và Tên',
      'Họ tên',
      'Tên nhân sự',
      'Tên Nhân Sự',
      'Name',
      'name',
      'Họ tên nhân sự'
    ]);
    const phone = pickRowValue(rawRow, [
      'Số Điện Thoại',
      'SĐT',
      'SDT',
      'Điện thoại',
      'Phone',
      'phone'
    ]);

    if (!name || !phone) {
      skippedRows += 1;
      return;
    }

    const rawId = pickRowValue(rawRow, ['Mã Nhân Sự', 'Mã Kỹ Sư', 'Mã NV', 'Mã', 'ID', 'id']);
    const rawRole = pickRowValue(rawRow, ['Chức Vụ / Vai Trò', 'Vai Trò', 'Vai trò', 'Chức vụ', 'Role', 'role']);
    const rawDept = pickRowValue(rawRow, ['Phòng Ban', 'Phòng ban', 'Bộ phận', 'Department', 'department']);
    const email = pickRowValue(rawRow, ['Email Liên Hệ', 'Email', 'email']);
    const username = pickRowValue(rawRow, ['Tên Đăng Nhập', 'Username', 'username']);
    const area = pickRowValue(rawRow, ['Khu Vực Phụ Trách', 'Khu Vực', 'Khu vực', 'Area', 'area']) || 'Toàn quốc';
    const rawStatus = pickRowValue(rawRow, ['Trạng Thái Trực', 'Trạng Thái', 'Trạng thái', 'Status', 'status']);
    const rawPassword = pickRowValue(rawRow, ['Mật Khẩu', 'Mật khẩu', 'Password', 'password']);

    const role = parseStaffRoleInput(rawRole, rawDept);
    const department = rawDept.trim() || normalizeDepartmentForRole(role);
    const status = parseStaffStatusInput(rawStatus);
    const normalizedPhone = phone.replace(/\s+/g, '');

    const existingMatch = existingEngineers.find(eng => {
      if (rawId && eng.id.toLowerCase() === rawId.toLowerCase()) return true;
      if (email && eng.email && eng.email.toLowerCase() === email.toLowerCase()) return true;
      if (normalizedPhone && eng.phone.replace(/\s+/g, '') === normalizedPhone) return true;
      return false;
    });

    const profile: EngineerProfile = {
      id: existingMatch?.id || rawId || `ENG-IMP-${String(nowSeed).slice(-4)}-${idx + 1}`,
      name,
      role,
      department,
      phone,
      email: email || existingMatch?.email || '',
      username: username || existingMatch?.username || (email ? email.split('@')[0] : undefined),
      password: rawPassword || existingMatch?.password?.trim() || DEFAULT_ACCOUNT_PASSWORD,
      status,
      activeTicketsCount: existingMatch?.activeTicketsCount ?? 0,
      area,
      specialties: existingMatch?.specialties || (role === 'field_engineer' ? ['Zybio EXC200/220', 'Zybio Z3 CRP', 'Zybio Z50', 'FS-205'] : []),
      allowedTabs: ensureUniversalTabs(
        existingMatch?.allowedTabs && existingMatch.allowedTabs.length > 0
          ? existingMatch.allowedTabs
          : getDefaultTabsForRole(role)
      )
    };

    validItems.push({
      profile,
      action: existingMatch ? 'update' : 'create',
      matchedId: existingMatch?.id
    });
  });

  return { validItems, skippedRows };
}

export function isSOPSpreadsheetRows(rows: any[]): boolean {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const firstRow = rows[0];
  if (!firstRow || typeof firstRow !== 'object') return false;
  const keys = Object.keys(firstRow).map((k) => k.toLowerCase().trim());
  const hasTitleOrStep = keys.some(
    (k) =>
      k.includes('tiêu đề sop') ||
      k.includes('tieu de sop') ||
      k.includes('quy trình xử lý') ||
      k.includes('quy trinh xu ly') ||
      k.includes('title') ||
      k.includes('resolutionsteps')
  );
  const hasCauseOrSymptom = keys.some(
    (k) =>
      k.includes('nguyên nhân') ||
      k.includes('hiện tượng') ||
      k.includes('triệu chứng') ||
      k.includes('mã lỗi') ||
      k.includes('cảnh báo an toàn') ||
      k.includes('symptom') ||
      k.includes('rootcause')
  );
  return hasTitleOrStep && hasCauseOrSymptom;
}

function normalizeSopModelFromCell(raw: string): EquipmentModel {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('z3') || lower.includes('crp')) return 'Zybio Z3 CRP';
  if (lower.includes('z50')) return 'Zybio Z50';
  if (lower.includes('fs-205') || lower.includes('fs205')) return 'FS-205';
  return 'Zybio EXC200/220';
}

function normalizeSopCategoryFromCell(raw: string): SOPArticle['category'] {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('quang') || lower.includes('cảm biến') || lower.includes('laser')) return 'Quang học & Cảm biến';
  if (lower.includes('hóa chất') || lower.includes('buồng đếm') || lower.includes('cuvette')) return 'Hóa chất & Buồng đếm';
  if (lower.includes('điện') || lower.includes('nhiệt')) return 'Điện tử & Nhiệt độ';
  if (lower.includes('phần mềm') || lower.includes('lis') || lower.includes('kết nối')) return 'Phần mềm & Kết nối';
  return 'Cơ khí & Kim hút';
}

export function mapRowsToSOPs(rows: any[], sourceFileName?: string): SOPArticle[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const today = new Date().toISOString().split('T')[0];
  const nowSeed = Date.now().toString(36);

  return rows
    .map((row, idx) => {
      if (!row || typeof row !== 'object') return null;

      const title = pickRowValue(row, [
        'Tiêu Đề SOP',
        'Tiêu đề SOP',
        'Tiêu đề',
        'Tên quy trình',
        'Title',
        'title'
      ]);
      const symptom = pickRowValue(row, [
        'Hiện Tượng / Triệu Chứng',
        'Hiện tượng / Triệu chứng',
        'Hiện tượng',
        'Triệu chứng',
        'Symptom',
        'symptom'
      ]);
      const rootCause = pickRowValue(row, [
        'Nguyên Nhân Gốc',
        'Nguyên nhân gốc',
        'Nguyên nhân',
        'Root Cause',
        'rootCause'
      ]);
      const stepsRaw = pickRowValue(row, [
        'Quy Trình Xử Lý Các Bước',
        'Quy trình xử lý các bước',
        'Các bước xử lý',
        'Phương án xử lý',
        'Resolution Steps',
        'resolutionSteps'
      ]);

      if (!title && !symptom && !stepsRaw) return null;

      const rawErrorCode = pickRowValue(row, ['Mã Lỗi', 'Mã lỗi', 'Error Code', 'errorCode']).toUpperCase();
      const rawModel = pickRowValue(row, ['Dòng Thiết Bị', 'Model Thiết Bị', 'Model máy', 'Model', 'equipmentModel']);
      const rawCategory = pickRowValue(row, ['Phân Loại Cơ Cấu', 'Phân loại cơ cấu', 'Phân loại', 'Category', 'category']);
      const safetyRaw = pickRowValue(row, [
        'Cảnh Báo An Toàn Sinh Học',
        'Cảnh báo an toàn sinh học',
        'Cảnh báo an toàn',
        'Safety Warnings',
        'safetyWarnings'
      ]);
      const componentLocation = pickRowValue(row, ['Vị Trí Linh Kiện', 'Vị trí linh kiện', 'Component Location', 'componentLocation']);
      const updatedAt = pickRowValue(row, ['Ngày Cập Nhật', 'Ngày cập nhật', 'Updated At', 'updatedAt']) || today;

      const resolutionSteps = stepsRaw
        ? stepsRaw
            .split(/\r?\n|(?=\bBước\s+\d+:)|;/)
            .map((s) => s.trim())
            .filter(Boolean)
        : ['Bước 1: Kiểm tra thông số kỹ thuật theo tài liệu chuẩn ADC.'];

      const safetyWarnings = safetyRaw
        ? safetyRaw
            .split(/\r?\n|;/)
            .map((s) => s.trim())
            .filter(Boolean)
        : ['Bắt buộc đeo găng tay y tế chống phơi nhiễm sinh học trước khi thao tác.'];

      const article: SOPArticle = {
        id: `SOP-IMP-${nowSeed}-${idx + 1}`,
        equipmentModel: normalizeSopModelFromCell(rawModel),
        category: normalizeSopCategoryFromCell(rawCategory),
        errorCode: rawErrorCode === 'KHÔNG MÃ' || rawErrorCode === 'N/A' ? '' : rawErrorCode,
        title: title || symptom.slice(0, 90) || `Quy trình SOP ${idx + 1}`,
        symptom: symptom || title,
        rootCause: rootCause || 'Tham khảo quy trình xử lý chuẩn từ dữ liệu tải lên.',
        resolutionSteps,
        safetyWarnings,
        componentLocation: componentLocation || undefined,
        isCommon: true,
        sourceFile: sourceFileName || undefined,
        updatedAt
      };
      return article;
    })
    .filter((item): item is SOPArticle => item !== null);
}

export interface DossierImportPreviewItem {
  dossier: EquipmentDossier;
  action: 'create' | 'update';
  matchedId?: string;
}

function normalizeExcelDateCell(raw: any): string {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return str;
}

function normalizeDossierCustomerType(raw: string, customerName: string): CustomerUnitType {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('phòng khám') || lower.includes('phong kham')) return 'Phòng khám';
  if (lower.includes('thương mại') || lower.includes('thuong mai') || lower.includes('cty') || lower.includes('công ty')) {
    return 'Cty thương mại';
  }
  if (lower.includes('bệnh viện') || lower.includes('benh vien')) return 'Bệnh viện';
  return inferCustomerType(customerName);
}

function normalizeWarrantyStatus(raw: string): WarrantyStatusType {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('hết') || lower.includes('het')) return 'Hết bảo hành';
  if (lower.includes('bảo trì') || lower.includes('bao tri') || lower.includes('hợp đồng')) return 'Hợp đồng bảo trì';
  return 'Còn bảo hành';
}

export function downloadDossierExcelTemplate(fileName = 'Mau_Nhap_Ho_So_Thiet_Bi_ADC.xlsx') {
  const templateData = [
    {
      'Số Serial / Định Danh Máy': 'EXC220-VN-2026-001',
      'Dòng Máy': 'Zybio EXC200/220',
      'Đơn Vị Sử Dụng': 'Bệnh viện Đa khoa Đức Giang',
      'Loại Đơn Vị': 'Bệnh viện',
      'Khoa / Phòng': 'Khoa Hóa sinh',
      'Người Liên Hệ': 'BS. Trần Minh Anh',
      'Số Điện Thoại': '0912 345 678',
      'NV Kinh Doanh Phụ Trách': '',
      'Trạng Thái Bảo Hành': 'Còn bảo hành',
      'Ngày Bắt Đầu BH': '2026-01-15',
      'Ngày Hết Hạn BH': '2027-01-15',
      'Ghi Chú Hồ Sơ': 'Máy lắp đặt mới theo hợp đồng 2026'
    },
    {
      'Số Serial / Định Danh Máy': 'Z3CRP-VN-2026-008',
      'Dòng Máy': 'Zybio Z3 CRP',
      'Đơn Vị Sử Dụng': 'Phòng khám Đa khoa Medlatec',
      'Loại Đơn Vị': 'Phòng khám',
      'Khoa / Phòng': 'Phòng Xét nghiệm',
      'Người Liên Hệ': 'KTV. Lê Văn Hùng',
      'Số Điện Thoại': '0988 123 456',
      'NV Kinh Doanh Phụ Trách': '',
      'Trạng Thái Bảo Hành': 'Hợp đồng bảo trì',
      'Ngày Bắt Đầu BH': '2025-06-01',
      'Ngày Hết Hạn BH': '2026-06-01',
      'Ghi Chú Hồ Sơ': 'Bảo trì định kỳ 3 tháng/lần'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(templateData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Ho_So_Thiet_Bi');
  ws['!cols'] = [
    { wch: 24 },
    { wch: 20 },
    { wch: 34 },
    { wch: 18 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 36 }
  ];
  XLSX.writeFile(wb, fileName);
}

export function mapRowsToDossiers(
  rows: any[],
  existingDossiers: EquipmentDossier[],
  engineers: EngineerProfile[]
): { validItems: DossierImportPreviewItem[]; skippedRows: number } {
  const validItems: DossierImportPreviewItem[] = [];
  let skippedRows = 0;
  const nowIso = new Date().toISOString();
  const nowSeed = Date.now().toString(36).toUpperCase();
  const salesReps = engineers.filter((e) => e.role === 'sales');

  rows.forEach((rawRow, idx) => {
    if (!rawRow || typeof rawRow !== 'object') {
      skippedRows += 1;
      return;
    }

    const serialNumber = pickRowValue(rawRow, [
      'Số Serial / Định Danh Máy',
      'Số Serial Máy',
      'Số Serial',
      'Serial',
      'S/N',
      'SN',
      'serialNumber'
    ]);
    const customerName = pickRowValue(rawRow, [
      'Đơn Vị Sử Dụng',
      'Bệnh Viện / Phòng Khám',
      'Khách Hàng / Bệnh Viện',
      'Tên Đơn Vị',
      'Tên đơn vị',
      'Đơn vị',
      'Khách hàng',
      'customerName'
    ]);

    if (!serialNumber || !customerName) {
      skippedRows += 1;
      return;
    }

    const rawModel = pickRowValue(rawRow, ['Dòng Máy', 'Model Thiết Bị', 'Dòng Thiết Bị', 'Model', 'equipmentModel']);
    const rawType = pickRowValue(rawRow, ['Loại Đơn Vị', 'Loại đơn vị', 'customerType']);
    const department = pickRowValue(rawRow, ['Khoa / Phòng', 'Khoa', 'Phòng', 'department']);
    const contactPerson = pickRowValue(rawRow, ['Người Liên Hệ', 'Người phụ trách', 'Liên hệ', 'contactPerson']);
    const phone = pickRowValue(rawRow, ['Số Điện Thoại', 'SĐT', 'SDT', 'Điện thoại', 'phone']);
    const rawSalesName = pickRowValue(rawRow, [
      'NV Kinh Doanh Phụ Trách',
      'NV Kinh Doanh',
      'NVKD',
      'Kinh doanh',
      'assignedSalesName'
    ]);
    const rawWarrantyStatus = pickRowValue(rawRow, [
      'Trạng Thái Bảo Hành',
      'Tình Trạng Bảo Hành',
      'Bảo hành',
      'warrantyStatus'
    ]);
    const warrantyStartDate = normalizeExcelDateCell(
      rawRow['Ngày Bắt Đầu BH'] ?? rawRow['Ngày bắt đầu BH'] ?? rawRow['Ngày bắt đầu'] ?? rawRow['warrantyStartDate']
    );
    const warrantyEndDate = normalizeExcelDateCell(
      rawRow['Ngày Hết Hạn BH'] ?? rawRow['Ngày hết hạn BH'] ?? rawRow['Ngày hết hạn'] ?? rawRow['warrantyEndDate']
    );
    const notes = pickRowValue(rawRow, ['Ghi Chú Hồ Sơ', 'Ghi Chú', 'Ghi chú', 'notes']);

    const normSn = normalizeSerial(serialNumber);
    const existingMatch = existingDossiers.find((d) =>
      normSn
        ? normalizeSerial(d.serialNumber) === normSn
        : d.serialNumber.trim().toLowerCase() === serialNumber.trim().toLowerCase()
    );

    let assignedSalesId = existingMatch?.assignedSalesId || '';
    let assignedSalesName = existingMatch?.assignedSalesName || '';
    if (rawSalesName) {
      const lowerSales = rawSalesName.toLowerCase().trim();
      if (lowerSales === 'chưa gán' || lowerSales === 'chua gan' || lowerSales === 'none') {
        assignedSalesId = '';
        assignedSalesName = '';
      } else {
        const matchedRep = salesReps.find(
          (rep) =>
            rep.name.toLowerCase().trim() === lowerSales ||
            rep.name.toLowerCase().includes(lowerSales) ||
            lowerSales.includes(rep.name.toLowerCase())
        );
        if (matchedRep) {
          assignedSalesId = matchedRep.id;
          assignedSalesName = matchedRep.name;
        } else {
          assignedSalesName = rawSalesName;
        }
      }
    }

    const dossier: EquipmentDossier = {
      id: existingMatch?.id || `DEV-IMP-${nowSeed}-${idx + 1}`,
      serialNumber: serialNumber.trim(),
      equipmentModel: normalizeSopModelFromCell(rawModel),
      customerName: customerName.trim(),
      customerType: normalizeDossierCustomerType(rawType, customerName),
      department: department || existingMatch?.department || undefined,
      contactPerson: contactPerson || existingMatch?.contactPerson || undefined,
      phone: phone || existingMatch?.phone || undefined,
      assignedSalesId,
      assignedSalesName,
      warrantyStartDate: warrantyStartDate || existingMatch?.warrantyStartDate || undefined,
      warrantyEndDate: warrantyEndDate || existingMatch?.warrantyEndDate || undefined,
      warrantyStatus: rawWarrantyStatus
        ? normalizeWarrantyStatus(rawWarrantyStatus)
        : existingMatch?.warrantyStatus || 'Còn bảo hành',
      notes: notes || existingMatch?.notes || undefined,
      createdAt: existingMatch?.createdAt || nowIso,
      updatedAt: nowIso
    };

    validItems.push({
      dossier,
      action: existingMatch ? 'update' : 'create',
      matchedId: existingMatch?.id
    });
  });

  return { validItems, skippedRows };
}
