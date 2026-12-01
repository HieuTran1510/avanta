import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDocs,
  collection,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  query,
  where,
  Timestamp,
  Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  EngineerProfile,
  SystemSettings,
  StaffRole,
  SOPArticle,
  EquipmentModel,
  SOPPdfAttachment,
  EquipmentDossier,
  CustomerUnitType,
  WarrantyStatusType
} from './types';
import { normalizeStaffRole, normalizeDepartmentForRole, getDefaultTabsForRole, ensureUniversalTabs } from './utils/storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const CLOUD_ADMIN_EMAIL = 'qdat1202@gmail.com';
const ENGINEERS_COLLECTION = 'engineers';
const SETTINGS_COLLECTION = 'system_settings';
const SETTINGS_DOC_ID = 'main';
const SOPS_COLLECTION = 'sop_articles';
const SOP_PDF_CHUNKS_COLLECTION = 'sop_pdf_chunks';
const DOSSIERS_COLLECTION = 'equipment_dossiers';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isVerifiedCloudAdmin(user: User | null): boolean {
  return Boolean(user && user.emailVerified && user.email === CLOUD_ADMIN_EMAIL);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

function sanitizeDocId(rawId: string, fallbackPrefix: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  if (cleaned.length >= 2) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`.slice(0, 128);
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  return str.slice(0, maxLen);
}

export interface CloudEngineerSnapshotMeta {
  ids: Set<string>;
  ownerById: Map<string, string>;
  createdAtById: Map<string, Timestamp | unknown>;
}

function buildEngineerWriteFields(eng: EngineerProfile) {
  const safeId = sanitizeDocId(eng.id, 'ENG');
  const safeRole: StaffRole = normalizeStaffRole(eng.role);
  const safeDept = clampString(eng.department || normalizeDepartmentForRole(safeRole), 80, normalizeDepartmentForRole(safeRole));
  const safeName = clampString(eng.name, 120, 'Nhân sự ADC') || 'Nhân sự ADC';
  const rawPhone = clampString(eng.phone, 32, '0000');
  const safePhone = rawPhone.length >= 4 ? rawPhone : rawPhone.padEnd(4, '0');
  const safeEmail = clampString(eng.email, 160, '');
  const safeStatus: 'available' | 'on_site' | 'off_duty' =
    eng.status === 'on_site' || eng.status === 'off_duty' ? eng.status : 'available';
  const safeTicketsCount = Math.min(10000, Math.max(0, Math.round(Number(eng.activeTicketsCount) || 0)));
  const safeArea = clampString(eng.area, 160, '');
  const safeSpecialties = Array.isArray(eng.specialties)
    ? eng.specialties
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 10)
        .map((s) => String(s).trim().slice(0, 64))
    : [];
  const rawTabs = Array.isArray(eng.allowedTabs) && eng.allowedTabs.length > 0
    ? eng.allowedTabs
    : getDefaultTabsForRole(safeRole);
  const safeTabs: string[] = ensureUniversalTabs(
    rawTabs
      .filter((t) => typeof t === 'string' && t.trim().length > 0)
      .slice(0, 20)
      .map((t) => String(t).trim().slice(0, 32)) as any
  );
  const safeUsername = clampString(eng.username, 80, '');

  return {
    id: safeId,
    name: safeName,
    role: safeRole,
    department: safeDept,
    phone: safePhone,
    email: safeEmail,
    status: safeStatus,
    activeTicketsCount: safeTicketsCount,
    area: safeArea,
    specialties: safeSpecialties,
    allowedTabs: safeTabs,
    username: safeUsername
  };
}

export function subscribeEngineersCloud(
  user: User,
  onData: (engineers: EngineerProfile[], meta: CloudEngineerSnapshotMeta) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const isAdminUser = isVerifiedCloudAdmin(user);
  const targetQuery = isAdminUser
    ? collection(db, ENGINEERS_COLLECTION)
    : query(collection(db, ENGINEERS_COLLECTION), where('ownerUid', '==', user.uid));

  return onSnapshot(
    targetQuery,
    (snapshot) => {
      const ids = new Set<string>();
      const ownerById = new Map<string, string>();
      const createdAtById = new Map<string, Timestamp | unknown>();
      const list: EngineerProfile[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const role = normalizeStaffRole(data.role);
        const eng: EngineerProfile = {
          id: typeof data.id === 'string' ? data.id : docSnap.id,
          name: typeof data.name === 'string' ? data.name : 'Nhân sự ADC',
          role,
          department: typeof data.department === 'string' ? data.department : normalizeDepartmentForRole(role),
          phone: typeof data.phone === 'string' ? data.phone : '',
          email: typeof data.email === 'string' ? data.email : '',
          status:
            data.status === 'on_site' || data.status === 'off_duty' ? data.status : 'available',
          activeTicketsCount: typeof data.activeTicketsCount === 'number' ? data.activeTicketsCount : 0,
          area: typeof data.area === 'string' ? data.area : '',
          specialties: Array.isArray(data.specialties) ? data.specialties : [],
          allowedTabs: ensureUniversalTabs(
            Array.isArray(data.allowedTabs) && data.allowedTabs.length > 0
              ? data.allowedTabs
              : getDefaultTabsForRole(role)
          ),
          username: typeof data.username === 'string' && data.username ? data.username : undefined
        };
        ids.add(docSnap.id);
        if (typeof data.ownerUid === 'string') {
          ownerById.set(docSnap.id, data.ownerUid);
        }
        if (data.createdAt !== undefined) {
          createdAtById.set(docSnap.id, data.createdAt);
        }
        list.push(eng);
      });

      onData(list, { ids, ownerById, createdAtById });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ENGINEERS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function syncEngineersToCloud(
  engineers: EngineerProfile[],
  user: User,
  cloudMeta: CloudEngineerSnapshotMeta | null
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Tài khoản Google chưa xác minh email để đồng bộ Cloud.');
  }

  const knownIds = cloudMeta?.ids ?? new Set<string>();
  const nextIds = new Set<string>();
  const batch = writeBatch(db);
  let opCount = 0;

  for (const eng of engineers) {
    const fields = buildEngineerWriteFields(eng);
    nextIds.add(fields.id);
    const ref = doc(db, ENGINEERS_COLLECTION, fields.id);

    if (knownIds.has(fields.id)) {
      const { id: _ignoreId, ...updatableFields } = fields;
      batch.update(ref, {
        ...updatableFields,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(ref, {
        ...fields,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    opCount++;
  }

  if (cloudMeta) {
    for (const existingId of cloudMeta.ids) {
      if (!nextIds.has(existingId)) {
        batch.delete(doc(db, ENGINEERS_COLLECTION, existingId));
        opCount++;
      }
    }
  }

  if (opCount === 0) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ENGINEERS_COLLECTION);
  }
}

export function subscribeSystemSettingsCloud(
  user: User,
  onData: (partialSettings: Partial<SystemSettings> | null, exists: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!isVerifiedCloudAdmin(user)) {
    onData(null, false);
    return () => {};
  }

  const ref = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
  return onSnapshot(
    ref,
    (docSnap) => {
      if (!docSnap.exists()) {
        onData(null, false);
        return;
      }
      const data = docSnap.data();
      onData(
        {
          companyName: typeof data.companyName === 'string' ? data.companyName : undefined,
          supportHours: typeof data.supportHours === 'string' ? data.supportHours : undefined,
          dutyEngineerName: typeof data.dutyEngineerName === 'string' ? data.dutyEngineerName : undefined,
          dutyEngineerPhone: typeof data.dutyEngineerPhone === 'string' ? data.dutyEngineerPhone : undefined,
          hotline: typeof data.hotline === 'string' && data.hotline ? data.hotline : undefined,
          hotlineDisplay: typeof data.hotlineDisplay === 'string' && data.hotlineDisplay ? data.hotlineDisplay : undefined,
          zaloNumber: typeof data.zaloNumber === 'string' && data.zaloNumber ? data.zaloNumber : undefined,
          announcement: typeof data.announcement === 'string' && data.announcement ? data.announcement : undefined
        },
        true
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `${SETTINGS_COLLECTION}/${SETTINGS_DOC_ID}`);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveSystemSettingsToCloud(
  settings: SystemSettings,
  user: User,
  existsInCloud: boolean
): Promise<void> {
  if (!isVerifiedCloudAdmin(user)) return;

  const ref = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
  const rawDutyPhone = clampString(settings.dutyEngineerPhone, 32, '0968 220 800');
  const safeDutyPhone = rawDutyPhone.length >= 4 ? rawDutyPhone : rawDutyPhone.padEnd(4, '0');
  const payload = {
    companyName: clampString(settings.companyName, 160, 'Công ty Cổ phần Thiết Bị Y Tế ADC') || 'Công ty Cổ phần Thiết Bị Y Tế ADC',
    supportHours: clampString(settings.supportHours, 120, 'Hỗ trợ kỹ thuật trực tuyến 24/7') || 'Hỗ trợ kỹ thuật trực tuyến 24/7',
    dutyEngineerName: clampString(settings.dutyEngineerName, 120, 'Nguyễn Quang Đạt') || 'Nguyễn Quang Đạt',
    dutyEngineerPhone: safeDutyPhone,
    hotline: clampString(settings.hotline, 32, ''),
    hotlineDisplay: clampString(settings.hotlineDisplay, 40, ''),
    zaloNumber: clampString(settings.zaloNumber, 32, ''),
    announcement: clampString(settings.announcement, 500, '')
  };

  try {
    const batch = writeBatch(db);
    if (existsInCloud) {
      batch.update(ref, {
        ...payload,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(ref, {
        id: SETTINGS_DOC_ID,
        ...payload,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COLLECTION}/${SETTINGS_DOC_ID}`);
  }
}

// ==========================================
// LONG-TERM SOP REPOSITORY CLOUD SYNC
// ==========================================

const VALID_MODELS: EquipmentModel[] = [
  'Zybio EXC200/220',
  'Zybio Z3 CRP',
  'Zybio Z50',
  'FS-205'
];

const VALID_CATEGORIES: SOPArticle['category'][] = [
  'Cơ khí & Kim hút',
  'Quang học & Cảm biến',
  'Hóa chất & Buồng đếm',
  'Điện tử & Nhiệt độ',
  'Phần mềm & Kết nối'
];

function normalizeSopModel(raw: unknown): EquipmentModel {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if ((VALID_MODELS as string[]).includes(s)) return s as EquipmentModel;
  const lower = s.toLowerCase();
  if (lower.includes('z3') || lower.includes('crp')) return 'Zybio Z3 CRP';
  if (lower.includes('z50')) return 'Zybio Z50';
  if (lower.includes('fs-205') || lower.includes('fs205')) return 'FS-205';
  return 'Zybio EXC200/220';
}

function normalizeSopCategory(raw: unknown): SOPArticle['category'] {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if ((VALID_CATEGORIES as string[]).includes(s)) return s as SOPArticle['category'];
  const lower = s.toLowerCase();
  if (lower.includes('quang') || lower.includes('cảm biến') || lower.includes('laser')) return 'Quang học & Cảm biến';
  if (lower.includes('hóa chất') || lower.includes('buồng đếm') || lower.includes('cuvette')) return 'Hóa chất & Buồng đếm';
  if (lower.includes('điện') || lower.includes('nhiệt')) return 'Điện tử & Nhiệt độ';
  if (lower.includes('phần mềm') || lower.includes('lis') || lower.includes('kết nối')) return 'Phần mềm & Kết nối';
  return 'Cơ khí & Kim hút';
}

export interface CloudSOPSnapshotMeta {
  ids: Set<string>;
  ownerById: Map<string, string>;
}

function buildSOPWriteFields(sop: SOPArticle) {
  const safeId = sanitizeDocId(sop.id, 'SOP');
  const safeModel = normalizeSopModel(sop.equipmentModel);
  const safeCategory = normalizeSopCategory(sop.category);
  const safeErrorCode = clampString(sop.errorCode, 40, '').toUpperCase();
  const safeTitle = clampString(sop.title, 240, 'Quy trình SOP kỹ thuật') || 'Quy trình SOP kỹ thuật';
  const safeSymptom = clampString(sop.symptom, 2000, '');
  const safeRootCause = clampString(sop.rootCause, 2000, '');
  const safeSteps = Array.isArray(sop.resolutionSteps)
    ? sop.resolutionSteps
        .map((step) => clampString(step, 1000, ''))
        .filter((s) => s.length > 0)
        .slice(0, 40)
    : [];
  const safeWarnings = Array.isArray(sop.safetyWarnings)
    ? sop.safetyWarnings
        .map((w) => clampString(w, 500, ''))
        .filter((s) => s.length > 0)
        .slice(0, 20)
    : [];
  const safeUpdatedAtDate = clampString(
    sop.updatedAt || new Date().toISOString().split('T')[0],
    32,
    new Date().toISOString().split('T')[0]
  );

  const payload: Record<string, any> = {
    id: safeId,
    equipmentModel: safeModel,
    category: safeCategory,
    errorCode: safeErrorCode,
    title: safeTitle,
    symptom: safeSymptom,
    rootCause: safeRootCause,
    resolutionSteps: safeSteps,
    safetyWarnings: safeWarnings,
    updatedAtDate: safeUpdatedAtDate
  };

  const safeLocation = clampString(sop.componentLocation, 240, '');
  if (safeLocation) {
    payload.componentLocation = safeLocation;
  }
  if (typeof sop.isCommon === 'boolean') {
    payload.isCommon = sop.isCommon;
  }
  const safeSourceFile = clampString(sop.sourceFile, 260, '');
  if (safeSourceFile) {
    payload.sourceFile = safeSourceFile;
  }
  if (sop.pdfAttachment && sop.pdfAttachment.id) {
    const safePdfId = sanitizeDocId(sop.pdfAttachment.id, 'PDF');
    payload.pdfAttachment = {
      id: safePdfId,
      fileName: clampString(sop.pdfAttachment.fileName, 260, `${safePdfId}.pdf`) || `${safePdfId}.pdf`,
      fileSize: Math.min(52428800, Math.max(0, Math.round(Number(sop.pdfAttachment.fileSize) || 0))),
      mimeType: clampString(sop.pdfAttachment.mimeType, 64, 'application/pdf') || 'application/pdf',
      uploadedAt: clampString(
        sop.pdfAttachment.uploadedAt || new Date().toISOString().split('T')[0],
        32,
        new Date().toISOString().split('T')[0]
      )
    } as SOPPdfAttachment;
  }

  return payload;
}

export function subscribeSOPsCloud(
  user: User,
  onData: (sops: SOPArticle[], meta: CloudSOPSnapshotMeta) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const isAdminUser = isVerifiedCloudAdmin(user);
  const targetQuery = isAdminUser
    ? collection(db, SOPS_COLLECTION)
    : query(collection(db, SOPS_COLLECTION), where('ownerUid', '==', user.uid));

  return onSnapshot(
    targetQuery,
    (snapshot) => {
      const ids = new Set<string>();
      const ownerById = new Map<string, string>();
      const list: SOPArticle[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const item: SOPArticle = {
          id: typeof data.id === 'string' ? data.id : docSnap.id,
          equipmentModel: normalizeSopModel(data.equipmentModel),
          category: normalizeSopCategory(data.category),
          errorCode: typeof data.errorCode === 'string' ? data.errorCode : '',
          title: typeof data.title === 'string' ? data.title : 'Quy trình SOP kỹ thuật',
          symptom: typeof data.symptom === 'string' ? data.symptom : '',
          rootCause: typeof data.rootCause === 'string' ? data.rootCause : '',
          resolutionSteps: Array.isArray(data.resolutionSteps) ? data.resolutionSteps : [],
          safetyWarnings: Array.isArray(data.safetyWarnings) ? data.safetyWarnings : [],
          componentLocation: typeof data.componentLocation === 'string' && data.componentLocation ? data.componentLocation : undefined,
          isCommon: typeof data.isCommon === 'boolean' ? data.isCommon : undefined,
          sourceFile: typeof data.sourceFile === 'string' && data.sourceFile ? data.sourceFile : undefined,
          pdfAttachment:
            data.pdfAttachment && typeof data.pdfAttachment === 'object' && data.pdfAttachment.id
              ? (data.pdfAttachment as SOPPdfAttachment)
              : undefined,
          updatedAt:
            typeof data.updatedAtDate === 'string' && data.updatedAtDate
              ? data.updatedAtDate
              : new Date().toISOString().split('T')[0]
        };
        ids.add(docSnap.id);
        if (typeof data.ownerUid === 'string') {
          ownerById.set(docSnap.id, data.ownerUid);
        }
        list.push(item);
      });

      onData(list, { ids, ownerById });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, SOPS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function syncSOPsToCloud(
  sops: SOPArticle[],
  user: User,
  cloudMeta: CloudSOPSnapshotMeta | null
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Tài khoản Google chưa xác minh email để đồng bộ Kho SOP Cloud.');
  }

  const knownIds = cloudMeta?.ids ?? new Set<string>();
  const nextIds = new Set<string>();
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const sop of sops) {
    const fields = buildSOPWriteFields(sop);
    nextIds.add(fields.id);
    const ref = doc(db, SOPS_COLLECTION, fields.id);

    if (knownIds.has(fields.id)) {
      const { id: _ignoreId, ...updatableFields } = fields;
      ops.push((b) =>
        b.update(ref, {
          ...updatableFields,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push((b) =>
        b.set(ref, {
          ...fields,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  }

  if (cloudMeta) {
    for (const existingId of cloudMeta.ids) {
      if (!nextIds.has(existingId)) {
        ops.push((b) => b.delete(doc(db, SOPS_COLLECTION, existingId)));
      }
    }
  }

  if (ops.length === 0) return;

  try {
    const CHUNK_LIMIT = 350;
    for (let i = 0; i < ops.length; i += CHUNK_LIMIT) {
      const batch = writeBatch(db);
      const slice = ops.slice(i, i + CHUNK_LIMIT);
      slice.forEach((fn) => fn(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SOPS_COLLECTION);
  }
}

export async function upsertSOPsBatchToCloud(
  sops: SOPArticle[],
  user: User,
  cloudMeta: CloudSOPSnapshotMeta | null
): Promise<void> {
  if (!user.emailVerified || sops.length === 0) return;

  const knownIds = cloudMeta?.ids ?? new Set<string>();
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const sop of sops) {
    const fields = buildSOPWriteFields(sop);
    const ref = doc(db, SOPS_COLLECTION, fields.id);
    if (knownIds.has(fields.id)) {
      const { id: _ignoreId, ...updatableFields } = fields;
      ops.push((b) =>
        b.update(ref, {
          ...updatableFields,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push((b) =>
        b.set(ref, {
          ...fields,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  }

  try {
    const CHUNK_LIMIT = 350;
    for (let i = 0; i < ops.length; i += CHUNK_LIMIT) {
      const batch = writeBatch(db);
      ops.slice(i, i + CHUNK_LIMIT).forEach((fn) => fn(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SOPS_COLLECTION);
  }
}

export async function deleteSOPFromCloud(
  sopId: string,
  user: User,
  pdfId?: string
): Promise<void> {
  if (!user.emailVerified || !sopId) return;
  const safeId = sanitizeDocId(sopId, 'SOP');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, SOPS_COLLECTION, safeId));
    await batch.commit();
    if (pdfId) {
      await deletePdfChunksFromCloud(pdfId, user);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${SOPS_COLLECTION}/${safeId}`);
  }
}

export async function uploadPdfChunksToCloud(
  pdfId: string,
  fileName: string,
  mimeType: string,
  base64Data: string,
  user: User
): Promise<void> {
  if (!user.emailVerified || !pdfId || !base64Data) return;
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  if (!cleanBase64) return;

  const CHUNK_CHAR_SIZE = 650000;
  const totalChunks = Math.ceil(cleanBase64.length / CHUNK_CHAR_SIZE);
  // Firestore rule guards totalChunks <= 64 (~30MB PDF binary)
  if (totalChunks < 1 || totalChunks > 64) {
    throw new Error('Dung lượng file PDF vượt quá giới hạn đồng bộ Cloud (tối đa ~30MB). Đã lưu trên máy chủ & trình duyệt.');
  }

  const safePdfId = sanitizeDocId(pdfId, 'PDF');
  const safeName = clampString(fileName, 260, `${safePdfId}.pdf`) || `${safePdfId}.pdf`;
  const safeMime = clampString(mimeType, 64, 'application/pdf') || 'application/pdf';

  try {
    // Delete older chunks for this pdfId first if re-uploading
    await deletePdfChunksFromCloud(safePdfId, user);

    for (let idx = 0; idx < totalChunks; idx += 20) {
      const batch = writeBatch(db);
      const end = Math.min(totalChunks, idx + 20);
      for (let c = idx; c < end; c++) {
        const slice = cleanBase64.slice(c * CHUNK_CHAR_SIZE, (c + 1) * CHUNK_CHAR_SIZE);
        const chunkId = `${safePdfId}_c${c}`.slice(0, 128);
        const ref = doc(db, SOP_PDF_CHUNKS_COLLECTION, chunkId);
        batch.set(ref, {
          id: chunkId,
          pdfId: safePdfId,
          fileName: safeName,
          mimeType: safeMime,
          chunkIndex: c,
          totalChunks,
          dataBase64: slice,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${SOP_PDF_CHUNKS_COLLECTION}/${safePdfId}`);
  }
}

export async function fetchPdfBlobFromCloud(pdfId: string, user: User): Promise<Blob | null> {
  if (!user.emailVerified || !pdfId) return null;
  const safePdfId = sanitizeDocId(pdfId, 'PDF');
  try {
    const q = isVerifiedCloudAdmin(user)
      ? query(collection(db, SOP_PDF_CHUNKS_COLLECTION), where('pdfId', '==', safePdfId))
      : query(
          collection(db, SOP_PDF_CHUNKS_COLLECTION),
          where('pdfId', '==', safePdfId),
          where('ownerUid', '==', user.uid)
        );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const chunks = snap.docs
      .map((d) => d.data())
      .sort((a, b) => Number(a.chunkIndex || 0) - Number(b.chunkIndex || 0));

    const expectedTotal = Number(chunks[0]?.totalChunks || chunks.length);
    if (chunks.length < expectedTotal) return null;

    const fullBase64 = chunks.map((c) => String(c.dataBase64 || '')).join('');
    if (!fullBase64) return null;

    const binaryStr = atob(fullBase64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'application/pdf' });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SOP_PDF_CHUNKS_COLLECTION);
  }
}

export async function deletePdfChunksFromCloud(pdfId: string, user: User): Promise<void> {
  if (!user.emailVerified || !pdfId) return;
  const safePdfId = sanitizeDocId(pdfId, 'PDF');
  try {
    const q = isVerifiedCloudAdmin(user)
      ? query(collection(db, SOP_PDF_CHUNKS_COLLECTION), where('pdfId', '==', safePdfId))
      : query(
          collection(db, SOP_PDF_CHUNKS_COLLECTION),
          where('pdfId', '==', safePdfId),
          where('ownerUid', '==', user.uid)
        );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, SOP_PDF_CHUNKS_COLLECTION);
  }
}

// ==========================================
// EQUIPMENT DOSSIERS CLOUD SYNC
// ==========================================

function normalizeCustomerUnitType(raw: unknown): CustomerUnitType {
  if (raw === 'Phòng khám' || raw === 'Cty thương mại' || raw === 'Bệnh viện') return raw;
  return 'Bệnh viện';
}

function normalizeWarrantyStatus(raw: unknown): WarrantyStatusType {
  if (raw === 'Còn bảo hành' || raw === 'Hết bảo hành' || raw === 'Hợp đồng bảo trì') return raw;
  return 'Còn bảo hành';
}

export interface CloudDossierSnapshotMeta {
  ids: Set<string>;
  ownerById: Map<string, string>;
}

function buildDossierWriteFields(dossier: EquipmentDossier) {
  const safeId = sanitizeDocId(dossier.id, 'DEV');
  const safeSerial = clampString(dossier.serialNumber, 80, safeId) || safeId;
  const safeModel = normalizeSopModel(dossier.equipmentModel);
  const safeCustomer = clampString(dossier.customerName, 200, 'Đơn vị sử dụng thiết bị') || 'Đơn vị sử dụng thiết bị';
  const safeCustomerType = normalizeCustomerUnitType(dossier.customerType);
  const safeWarrantyStatus = normalizeWarrantyStatus(dossier.warrantyStatus);

  return {
    id: safeId,
    serialNumber: safeSerial,
    equipmentModel: safeModel,
    customerName: safeCustomer,
    customerType: safeCustomerType,
    department: clampString(dossier.department, 120, ''),
    contactPerson: clampString(dossier.contactPerson, 120, ''),
    phone: clampString(dossier.phone, 32, ''),
    assignedSalesId: clampString(dossier.assignedSalesId, 128, ''),
    assignedSalesName: clampString(dossier.assignedSalesName, 120, ''),
    warrantyStartDate: clampString(dossier.warrantyStartDate, 32, ''),
    warrantyEndDate: clampString(dossier.warrantyEndDate, 32, ''),
    warrantyStatus: safeWarrantyStatus,
    notes: clampString(dossier.notes, 1000, '')
  };
}

export function subscribeDossiersCloud(
  user: User,
  onData: (dossiers: EquipmentDossier[], meta: CloudDossierSnapshotMeta) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const isAdminUser = isVerifiedCloudAdmin(user);
  const targetQuery = isAdminUser
    ? collection(db, DOSSIERS_COLLECTION)
    : query(collection(db, DOSSIERS_COLLECTION), where('ownerUid', '==', user.uid));

  return onSnapshot(
    targetQuery,
    (snapshot) => {
      const ids = new Set<string>();
      const ownerById = new Map<string, string>();
      const list: EquipmentDossier[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const toIsoString = (val: unknown, fallback: string) => {
          if (typeof val === 'string' && val) return val;
          if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
            return (val as { toDate: () => Date }).toDate().toISOString();
          }
          return fallback;
        };
        const nowIso = new Date().toISOString();
        const item: EquipmentDossier = {
          id: typeof data.id === 'string' ? data.id : docSnap.id,
          serialNumber: typeof data.serialNumber === 'string' ? data.serialNumber : docSnap.id,
          equipmentModel: normalizeSopModel(data.equipmentModel),
          customerName: typeof data.customerName === 'string' ? data.customerName : '',
          customerType: normalizeCustomerUnitType(data.customerType),
          department: typeof data.department === 'string' && data.department ? data.department : undefined,
          contactPerson: typeof data.contactPerson === 'string' && data.contactPerson ? data.contactPerson : undefined,
          phone: typeof data.phone === 'string' && data.phone ? data.phone : undefined,
          assignedSalesId: typeof data.assignedSalesId === 'string' && data.assignedSalesId ? data.assignedSalesId : undefined,
          assignedSalesName: typeof data.assignedSalesName === 'string' && data.assignedSalesName ? data.assignedSalesName : undefined,
          warrantyStartDate: typeof data.warrantyStartDate === 'string' && data.warrantyStartDate ? data.warrantyStartDate : undefined,
          warrantyEndDate: typeof data.warrantyEndDate === 'string' && data.warrantyEndDate ? data.warrantyEndDate : undefined,
          warrantyStatus: normalizeWarrantyStatus(data.warrantyStatus),
          notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
          createdAt: toIsoString(data.createdAt, nowIso),
          updatedAt: toIsoString(data.updatedAt, nowIso)
        };
        ids.add(docSnap.id);
        if (typeof data.ownerUid === 'string') {
          ownerById.set(docSnap.id, data.ownerUid);
        }
        list.push(item);
      });

      onData(list, { ids, ownerById });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, DOSSIERS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function syncDossiersToCloud(
  dossiers: EquipmentDossier[],
  user: User,
  cloudMeta: CloudDossierSnapshotMeta | null
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Tài khoản Google chưa xác minh email để đồng bộ Hồ sơ thiết bị Cloud.');
  }

  const knownIds = cloudMeta?.ids ?? new Set<string>();
  const nextIds = new Set<string>();
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const dossier of dossiers) {
    const fields = buildDossierWriteFields(dossier);
    nextIds.add(fields.id);
    const ref = doc(db, DOSSIERS_COLLECTION, fields.id);

    if (knownIds.has(fields.id)) {
      const { id: _ignoreId, ...updatableFields } = fields;
      ops.push((b) =>
        b.update(ref, {
          ...updatableFields,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push((b) =>
        b.set(ref, {
          ...fields,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  }

  if (cloudMeta) {
    for (const existingId of cloudMeta.ids) {
      if (!nextIds.has(existingId)) {
        ops.push((b) => b.delete(doc(db, DOSSIERS_COLLECTION, existingId)));
      }
    }
  }

  if (ops.length === 0) return;

  try {
    const CHUNK_LIMIT = 350;
    for (let i = 0; i < ops.length; i += CHUNK_LIMIT) {
      const batch = writeBatch(db);
      ops.slice(i, i + CHUNK_LIMIT).forEach((fn) => fn(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, DOSSIERS_COLLECTION);
  }
}

export async function upsertDossierToCloud(
  dossier: EquipmentDossier,
  user: User,
  cloudMeta: CloudDossierSnapshotMeta | null
): Promise<void> {
  if (!user.emailVerified) return;
  const fields = buildDossierWriteFields(dossier);
  const knownIds = cloudMeta?.ids ?? new Set<string>();
  const ref = doc(db, DOSSIERS_COLLECTION, fields.id);

  try {
    const batch = writeBatch(db);
    if (knownIds.has(fields.id)) {
      const { id: _ignoreId, ...updatableFields } = fields;
      batch.update(ref, {
        ...updatableFields,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(ref, {
        ...fields,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${DOSSIERS_COLLECTION}/${fields.id}`);
  }
}

export async function deleteDossierFromCloud(
  dossierId: string,
  user: User
): Promise<void> {
  if (!user.emailVerified || !dossierId) return;
  const safeId = sanitizeDocId(dossierId, 'DEV');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, DOSSIERS_COLLECTION, safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${DOSSIERS_COLLECTION}/${safeId}`);
  }
}

