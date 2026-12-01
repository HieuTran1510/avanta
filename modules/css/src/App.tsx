import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  Wrench, 
  ShieldAlert, 
  PhoneCall, 
  MessageSquare, 
  HelpCircle,
  Stethoscope,
  Building2,
  User,
  Users,
  LogOut,
  LogIn,
  ShieldCheck,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  BookOpen,
  BarChart3,
  Megaphone,
  Settings,
  Plus,
  Sparkles,
  Database,
  Lock,
  Calendar,
  Camera,
  Upload,
  RotateCcw,
  X,
  Image as ImageIcon,
  CheckCircle2
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  subscribeFirebaseAuth,
  signInWithGoogle,
  signOutFirebase,
  subscribeEngineersCloud,
  syncEngineersToCloud,
  subscribeSystemSettingsCloud,
  saveSystemSettingsToCloud,
  subscribeSOPsCloud,
  syncSOPsToCloud,
  upsertSOPsBatchToCloud,
  deleteSOPFromCloud,
  subscribeDossiersCloud,
  syncDossiersToCloud,
  upsertDossierToCloud,
  deleteDossierFromCloud,
  isVerifiedCloudAdmin,
  CloudEngineerSnapshotMeta,
  CloudSOPSnapshotMeta,
  CloudDossierSnapshotMeta
} from './firebase';
import { 
  SupportTicket, 
  SOPArticle, 
  MaintenanceRecord, 
  EngineerProfile, 
  SystemSettings,
  AuthUser,
  ADCBulletin,
  EquipmentDossier,
  getSavedMonthKey,
  formatMonthLabel,
  isSavedResultLocked
} from './types';
import { 
  getStoredSOPs, 
  saveSOPs, 
  deduplicateSOPs,
  getStoredDeletedSOPIds,
  setStoredDeletedSOPIds,
  markSOPDeleted,
  unmarkSOPDeleted,
  getStoredTickets, 
  saveTickets, 
  getStoredRecords, 
  saveRecords, 
  getStoredEngineers, 
  saveEngineers, 
  getStoredSettings, 
  saveSettings,
  getStoredAuthUser,
  saveAuthUser,
  isRememberLoginEnabled,
  getStoredBulletins,
  saveBulletins,
  getStoredDossiers,
  saveDossiers,
  normalizeSerial,
  inferCustomerType,
  isItemVisibleToSalesUser,
  resetToDefaults,
  resetRecordsToDefaults,
  ALL_ADMIN_TABS,
  getDefaultTabsForRole,
  ensureUniversalTabs,
  processLogoImageFile,
  linkTicketToChatSession,
  syncCitedSopVerificationsToSession,
  AutoMonthlyExportConfig,
  getAutoMonthlyExportConfig,
  saveAutoMonthlyExportConfig
} from './utils/storage';
import { syncLocalPdfToCloudIfPresent, deletePdfAttachment } from './utils/pdfStorage';
import {
  exportTicketsToExcel,
  exportTicketsToCSV,
  exportRecordsToExcel,
  exportRecordsToCSV,
  exportSOPsToExcel,
  exportSOPsToCSV,
  exportMonthlySummaryToExcel
} from './utils/excel';
import { CustomerPortal } from './components/CustomerPortal';
import { AdminPortal, AdminTabType } from './components/AdminPortal';
import { LoginModal } from './components/LoginModal';

const CSS_ROUTE_TABS: Record<string, AdminTabType> = {
  'danh-sach-cong-viec': 'dispatch',
  'ho-so-thiet-bi': 'dossiers',
  'tao-phieu-de-nghi': 'create_ticket',
  'kho-sop-ai': 'sop_mgmt',
  'so-tay-xu-ly-ky-thuat': 'records',
  'ban-tin-adc': 'bulletins',
  'bao-cao-sla-kpi': 'analytics',
  'chatbot-ai-nlp': 'chatbot_analytics',
  'hoc-tap-lien-tuc-ai': 'learning',
  'quan-tri-nhan-su': 'staff',
  'cai-dat-he-thong': 'settings',
  'nhap-xuat-file': 'excel'
};

function getRequestedCssTab(): AdminTabType {
  if (typeof window === 'undefined') return 'analytics';
  const route = window.location.pathname.split('/').filter(Boolean).pop() || '';
  return CSS_ROUTE_TABS[route] || 'analytics';
}

function isCssModulePath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/css' || window.location.pathname.startsWith('/css/');
}

export default function App() {
  // Global persistent states
  const [sops, setSops] = useState<SOPArticle[]>(() => getStoredSOPs());
  const [tickets, setTickets] = useState<SupportTicket[]>(() => getStoredTickets());
  const [records, setRecords] = useState<MaintenanceRecord[]>(() => getStoredRecords());
  const [engineers, setEngineers] = useState<EngineerProfile[]>(() => getStoredEngineers());
  const [settings, setSettings] = useState<SystemSettings>(() => getStoredSettings());
  const [bulletins, setBulletins] = useState<ADCBulletin[]>(() => getStoredBulletins());
  const [dossiers, setDossiers] = useState<EquipmentDossier[]>(() => getStoredDossiers());
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => isCssModulePath() ? null : getStoredAuthUser());
  const [rememberLogin, setRememberLogin] = useState<boolean>(() => isRememberLoginEnabled());

  const isDispatchLandingRole = (user: AuthUser | null): boolean => {
    if (!user) return false;
    const dept = (user.department || '').toLowerCase();
    return (
      user.role === 'field_engineer' ||
      user.role === 'css' ||
      user.role === 'director' ||
      dept.includes('kỹ thuật') ||
      dept.includes('css') ||
      dept.includes('giám đốc')
    );
  };

  // Current view: auto-open admin quickly if user enabled Remember Login, otherwise require login at startup
  const [viewMode, setViewMode] = useState<'customer' | 'admin'>(() =>
    isCssModulePath() || (getStoredAuthUser() && isRememberLoginEnabled()) ? 'admin' : 'customer'
  );
  const [adminTab, setAdminTab] = useState<AdminTabType>(() => getRequestedCssTab());
  const isCssModuleRoute = isCssModulePath();
  const [traBridgeAuth, setTraBridgeAuth] = useState(false);
  const navigateCssTab = (tab: AdminTabType, route: string) => {
    window.history.pushState({ cssTab: tab }, '', `/css/${route}`);
    setAdminTab(tab);
  };
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showCsdlMenu, setShowCsdlMenu] = useState(false);
  const [selectedResultMonth, setSelectedResultMonth] = useState<string>('all');
  const [autoMonthlyExportConfig, setAutoMonthlyExportConfig] = useState<AutoMonthlyExportConfig>(() =>
    getAutoMonthlyExportConfig()
  );
  const [autoSummaryToast, setAutoSummaryToast] = useState<{
    message: string;
    monthKey: string;
  } | null>(null);
  const autoExportAttemptedMonthRef = React.useRef<string>('');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [logoDraftUrl, setLogoDraftUrl] = useState('');
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const logoFileInputRef = React.useRef<HTMLInputElement>(null);

  // Firebase Cloud Sync state (Preserves configured personnel & long-term SOP repository across Dev & Published URLs)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'offline' | 'connecting' | 'synced' | 'syncing' | 'error'>('offline');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const cloudMetaRef = React.useRef<CloudEngineerSnapshotMeta | null>(null);
  const cloudSOPMetaRef = React.useRef<CloudSOPSnapshotMeta | null>(null);
  const cloudDossierMetaRef = React.useRef<CloudDossierSnapshotMeta | null>(null);
  const cloudSettingsExistsRef = React.useRef<boolean>(false);
  const latestEngineersRef = React.useRef<EngineerProfile[]>(engineers);
  const latestSettingsRef = React.useRef<SystemSettings>(settings);
  const latestSOPsRef = React.useRef<SOPArticle[]>(sops);
  const latestDossiersRef = React.useRef<EquipmentDossier[]>(dossiers);
  const hasSeededEngineersRef = React.useRef<boolean>(false);
  const hasSeededSettingsRef = React.useRef<boolean>(false);
  const hasSeededSOPsRef = React.useRef<boolean>(false);
  const hasSeededDossiersRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!isCssModuleRoute) return;
    let cancelled = false;
    setViewMode('admin');
    fetch('/api/css-context', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Chưa đăng nhập TRA.');
        return response.json();
      })
      .then((data) => {
        if (cancelled || !data?.user) return;
        setTraBridgeAuth(true);
        setCurrentUser(data.user as AuthUser);
        setAdminTab(getRequestedCssTab());
        setViewMode('admin');
      })
      .catch(() => {
        if (!cancelled) {
          setTraBridgeAuth(false);
          window.location.href = '/dang-nhap';
        }
      });
    return () => { cancelled = true; };
  }, [isCssModuleRoute]);

  useEffect(() => {
    if (!isCssModuleRoute) return;
    const handlePopState = () => {
      setAdminTab(getRequestedCssTab());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isCssModuleRoute]);

  useEffect(() => {
    latestEngineersRef.current = engineers;
  }, [engineers]);

  useEffect(() => {
    latestSettingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    latestSOPsRef.current = sops;
  }, [sops]);

  useEffect(() => {
    latestDossiersRef.current = dossiers;
  }, [dossiers]);

  // Auto-hydrate long-term SOP repository from Express persistent store on mount
  useEffect(() => {
    let cancelled = false;
    const hydrateSOPsFromServer = async () => {
      try {
        const res = await fetch('/api/sops');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        const serverSops: SOPArticle[] = Array.isArray(data?.sops) ? data.sops : [];
        const serverDeleted: string[] = Array.isArray(data?.deletedIds) ? data.deletedIds : [];
        const localDeleted = getStoredDeletedSOPIds();
        const combinedDeleted = Array.from(new Set([...localDeleted, ...serverDeleted]));
        const deletedSet = new Set(combinedDeleted);
        if (combinedDeleted.length !== localDeleted.length) {
          setStoredDeletedSOPIds(combinedDeleted);
        }

        if (serverSops.length > 0) {
          const localSops = latestSOPsRef.current;
          const serverIdSet = new Set(serverSops.map((s) => s.id));
          const extraLocalSops = localSops.filter((s) => !serverIdSet.has(s.id) && !deletedSet.has(s.id));
          const merged = deduplicateSOPs([...extraLocalSops, ...serverSops]).filter(
            (s) => !deletedSet.has(s.id)
          );
          setSops(merged);
          saveSOPs(merged);
          if (extraLocalSops.length > 0) {
            void fetch('/api/sops', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sops: merged, deletedIds: combinedDeleted })
            }).catch(() => {});
          }
        } else if (latestSOPsRef.current.length > 0) {
          void fetch('/api/sops', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sops: latestSOPsRef.current, deletedIds: combinedDeleted })
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('Could not hydrate SOP repository from server:', err);
      }
    };
    void hydrateSOPsFromServer();

    const hydrateDossiersFromServer = async () => {
      try {
        const res = await fetch('/api/dossiers');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const serverDossiers: EquipmentDossier[] = Array.isArray(data?.dossiers) ? data.dossiers : [];
        if (serverDossiers.length > 0) {
          const serverSerials = new Set(serverDossiers.map(d => normalizeSerial(d.serialNumber)));
          const extraLocal = latestDossiersRef.current.filter(
            d => !serverSerials.has(normalizeSerial(d.serialNumber))
          );
          const merged = [...extraLocal, ...serverDossiers];
          setDossiers(merged);
          saveDossiers(merged);
          if (extraLocal.length > 0) {
            void fetch('/api/dossiers', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ dossiers: merged })
            }).catch(() => {});
          }
        } else if (latestDossiersRef.current.length > 0) {
          void fetch('/api/dossiers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dossiers: latestDossiersRef.current })
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('Could not hydrate equipment dossiers from server:', err);
      }
    };
    void hydrateDossiersFromServer();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudSyncStatus('offline');
        setCloudSyncError(null);
        cloudMetaRef.current = null;
        cloudSOPMetaRef.current = null;
        cloudDossierMetaRef.current = null;
        cloudSettingsExistsRef.current = false;
        hasSeededEngineersRef.current = false;
        hasSeededSettingsRef.current = false;
        hasSeededSOPsRef.current = false;
        hasSeededDossiersRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      return;
    }

    setCloudSyncStatus('connecting');
    setCloudSyncError(null);

    const unsubEngineers = subscribeEngineersCloud(
      firebaseUser,
      async (cloudList, meta) => {
        cloudMetaRef.current = meta;

        if (cloudList.length === 0) {
          if (!hasSeededEngineersRef.current && latestEngineersRef.current.length > 0) {
            hasSeededEngineersRef.current = true;
            try {
              setCloudSyncStatus('syncing');
              await syncEngineersToCloud(latestEngineersRef.current, firebaseUser, null);
              setCloudSyncStatus('synced');
            } catch (err) {
              setCloudSyncStatus('error');
              setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ nhân sự lên Cloud.');
            }
          } else {
            setCloudSyncStatus('synced');
          }
          return;
        }

        hasSeededEngineersRef.current = true;
        const localById = new Map<string, EngineerProfile>(
          latestEngineersRef.current.map((e) => [e.id, e])
        );
        const cloudById = new Map<string, EngineerProfile>(
          cloudList.map((e) => [e.id, e])
        );
        const mergedList: EngineerProfile[] = [];

        for (const localEng of latestEngineersRef.current) {
          const cloudMatch = cloudById.get(localEng.id);
          if (cloudMatch) {
            mergedList.push(
              localEng.password ? { ...cloudMatch, password: localEng.password } : cloudMatch
            );
            cloudById.delete(localEng.id);
          }
        }
        for (const remaining of cloudById.values()) {
          const localMatch = localById.get(remaining.id);
          mergedList.push(
            localMatch?.password ? { ...remaining, password: localMatch.password } : remaining
          );
        }

        setEngineers(mergedList);
        saveEngineers(mergedList);
        setCloudSyncStatus('synced');
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudSyncError(err.message);
      }
    );

    const unsubSettings = subscribeSystemSettingsCloud(
      firebaseUser,
      async (partialSettings, exists) => {
        cloudSettingsExistsRef.current = exists;
        if (!exists) {
          if (!hasSeededSettingsRef.current && isVerifiedCloudAdmin(firebaseUser)) {
            hasSeededSettingsRef.current = true;
            try {
              await saveSystemSettingsToCloud(latestSettingsRef.current, firebaseUser, false);
            } catch (err) {
              console.warn('Cloud settings initial seed skipped:', err);
            }
          }
          return;
        }
        hasSeededSettingsRef.current = true;
        if (partialSettings) {
          const definedUpdates = Object.fromEntries(
            Object.entries(partialSettings).filter(([, v]) => v !== undefined)
          ) as Partial<SystemSettings>;
          if (Object.keys(definedUpdates).length > 0) {
            setSettings((prev) => ({ ...prev, ...definedUpdates }));
          }
        }
      },
      (err) => {
        console.warn('Cloud settings listener warning:', err.message);
      }
    );

    const unsubSOPs = subscribeSOPsCloud(
      firebaseUser,
      async (cloudList, sopMeta) => {
        cloudSOPMetaRef.current = sopMeta;

        if (cloudList.length === 0) {
          if (!hasSeededSOPsRef.current && latestSOPsRef.current.length > 0) {
            hasSeededSOPsRef.current = true;
            try {
              setCloudSyncStatus('syncing');
              await syncSOPsToCloud(latestSOPsRef.current, firebaseUser, null);
              setCloudSyncStatus('synced');
            } catch (err) {
              setCloudSyncStatus('error');
              setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ Kho SOP lên Cloud.');
            }
          }
          return;
        }

        hasSeededSOPsRef.current = true;
        const deletedSet = new Set(getStoredDeletedSOPIds());
        const cloudById = new Map<string, SOPArticle>(cloudList.map((s) => [s.id, s]));
        const localOnlySops = latestSOPsRef.current.filter(
          (s) => !cloudById.has(s.id) && !deletedSet.has(s.id)
        );
        const merged = deduplicateSOPs([...localOnlySops, ...cloudList]).filter(
          (s) => !deletedSet.has(s.id)
        );

        setSops(merged);
        saveSOPs(merged);
        void fetch('/api/sops', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sops: merged, deletedIds: Array.from(deletedSet) })
        }).catch(() => {});

        if (localOnlySops.length > 0) {
          void upsertSOPsBatchToCloud(localOnlySops, firebaseUser, sopMeta).catch(() => {});
        }
        setCloudSyncStatus('synced');
      },
      (err) => {
        console.warn('Cloud SOP listener warning:', err.message);
      }
    );

    const unsubDossiers = subscribeDossiersCloud(
      firebaseUser,
      async (cloudList, dossierMeta) => {
        cloudDossierMetaRef.current = dossierMeta;
        if (cloudList.length === 0) {
          if (!hasSeededDossiersRef.current && latestDossiersRef.current.length > 0) {
            hasSeededDossiersRef.current = true;
            try {
              await syncDossiersToCloud(latestDossiersRef.current, firebaseUser, null);
            } catch (err) {
              console.warn('Cloud dossiers initial seed skipped:', err);
            }
          }
          return;
        }
        hasSeededDossiersRef.current = true;
        const cloudIds = new Set(cloudList.map(d => d.id));
        const localOnly = latestDossiersRef.current.filter(d => !cloudIds.has(d.id));
        const merged = [...localOnly, ...cloudList];
        setDossiers(merged);
        saveDossiers(merged);
        void fetch('/api/dossiers', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dossiers: merged })
        }).catch(() => {});
      },
      (err) => {
        console.warn('Cloud dossiers listener warning:', err.message);
      }
    );

    return () => {
      unsubEngineers();
      unsubSettings();
      unsubSOPs();
      unsubDossiers();
    };
  }, [authReady, firebaseUser]);

  // Sync to storage on state change
  useEffect(() => {
    saveSOPs(sops);
  }, [sops]);

  useEffect(() => {
    saveTickets(tickets);
  }, [tickets]);

  useEffect(() => {
    saveRecords(records);
  }, [records]);

  useEffect(() => {
    saveEngineers(engineers);
  }, [engineers]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (isCssModuleRoute && traBridgeAuth) return;
    saveAuthUser(currentUser, rememberLogin);
  }, [currentUser, rememberLogin, isCssModuleRoute, traBridgeAuth]);

  useEffect(() => {
    saveBulletins(bulletins);
  }, [bulletins]);

  useEffect(() => {
    saveDossiers(dossiers);
  }, [dossiers]);

  // User Allowed Tabs (Checklist RBAC) - Tất cả nhân sự luôn xem được 4 module mặc định không cần phân quyền
  const userAllowedTabs: AdminTabType[] = React.useMemo(() => {
    if (!currentUser) return [...ALL_ADMIN_TABS];
    if (currentUser.role === 'director') return [...ALL_ADMIN_TABS];
    const baseTabs = (currentUser.allowedTabs && currentUser.allowedTabs.length > 0)
      ? currentUser.allowedTabs
      : getDefaultTabsForRole(currentUser.role);
    return ensureUniversalTabs(baseTabs);
  }, [currentUser]);

  const canManageLogo = Boolean(
    currentUser &&
    (currentUser.role === 'director' ||
      currentUser.role === 'css' ||
      userAllowedTabs.includes('settings'))
  );

  const handleOpenLogoModal = () => {
    if (!canManageLogo) return;
    setLogoDraftUrl(settings.logoUrl || '');
    setLogoUploadError(null);
    setIsLogoModalOpen(true);
  };

  const handleLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploadError(null);
    setIsProcessingLogo(true);
    try {
      const processedUrl = await processLogoImageFile(file);
      setLogoDraftUrl(processedUrl);
    } catch (err) {
      setLogoUploadError(err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh logo.');
    } finally {
      setIsProcessingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveLogoModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = logoDraftUrl.trim();
    handleUpdateSettings({
      ...settings,
      logoUrl: cleaned || undefined
    });
    setIsLogoModalOpen(false);
  };

  const handleResetDefaultLogo = () => {
    setLogoDraftUrl('');
    setLogoUploadError(null);
    handleUpdateSettings({
      ...settings,
      logoUrl: undefined
    });
    setIsLogoModalOpen(false);
  };

  const isSalesUser = currentUser?.role === 'sales';

  const scopedRecords = React.useMemo(() => {
    if (!isSalesUser) return records;
    return records.filter(r => isItemVisibleToSalesUser(r, currentUser, dossiers));
  }, [records, isSalesUser, currentUser, dossiers]);

  const scopedTickets = React.useMemo(() => {
    if (!isSalesUser) return tickets;
    return tickets.filter(t => isItemVisibleToSalesUser(t, currentUser, dossiers));
  }, [tickets, isSalesUser, currentUser, dossiers]);

  // Danh sách các tháng có kết quả lưu (từ Sổ tay 2026-XLKT và Ticket nghiệm thu)
  const availableResultMonths = React.useMemo(() => {
    const monthSet = new Set<string>([getSavedMonthKey()]);
    scopedRecords.forEach(r => {
      monthSet.add(r.savedMonth || getSavedMonthKey(r.savedAt || r.date));
    });
    scopedTickets.forEach(t => {
      if (t.engineerReport) {
        monthSet.add(
          t.engineerReport.savedMonth ||
          getSavedMonthKey(t.engineerReport.savedAt || t.engineerReport.completedAt || t.resolvedAt || t.createdAt)
        );
      } else {
        monthSet.add(getSavedMonthKey(t.resolvedAt || t.createdAt));
      }
    });
    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  }, [scopedRecords, scopedTickets]);

  const recordsBySelectedMonth = React.useMemo(() => {
    if (selectedResultMonth === 'all') return scopedRecords;
    return scopedRecords.filter(r => (r.savedMonth || getSavedMonthKey(r.savedAt || r.date)) === selectedResultMonth);
  }, [scopedRecords, selectedResultMonth]);

  const ticketsBySelectedMonth = React.useMemo(() => {
    if (selectedResultMonth === 'all') return scopedTickets;
    return scopedTickets.filter(t => {
      const m = t.engineerReport?.savedMonth ||
        getSavedMonthKey(t.engineerReport?.savedAt || t.engineerReport?.completedAt || t.resolvedAt || t.createdAt);
      return m === selectedResultMonth;
    });
  }, [scopedTickets, selectedResultMonth]);

  // Tab checklist access guard
  useEffect(() => {
    if (viewMode === 'admin' && adminTab !== 'home' && userAllowedTabs.length > 0 && !userAllowedTabs.includes(adminTab)) {
      setAdminTab('dispatch');
    }
  }, [userAllowedTabs, adminTab, viewMode]);

  const monthlySummaryDataRef = React.useRef({
    scopedTickets,
    scopedRecords,
    dossiers,
    sops,
    engineers,
    currentUser
  });
  monthlySummaryDataRef.current = {
    scopedTickets,
    scopedRecords,
    dossiers,
    sops,
    engineers,
    currentUser
  };

  const handleToggleAutoMonthlyExport = () => {
    setAutoMonthlyExportConfig(prev => {
      const next: AutoMonthlyExportConfig = {
        ...prev,
        enabled: !prev.enabled
      };
      saveAutoMonthlyExportConfig(next);
      return next;
    });
  };

  // Auto-download monthly summary Excel on the 1st day of every month
  useEffect(() => {
    if (viewMode !== 'admin' || !currentUser || !autoMonthlyExportConfig.enabled) {
      return;
    }

    const checkAndRunFirstOfMonthExport = () => {
      const now = new Date();
      if (now.getDate() !== 1) return;

      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const triggerMonthKey = `${yyyy}-${mm}`;

      const prevMonthDate = new Date(yyyy, now.getMonth() - 1, 1);
      const summaryMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

      const storedConfig = getAutoMonthlyExportConfig();
      if (!storedConfig.enabled) return;
      if (
        storedConfig.lastTriggeredMonth === triggerMonthKey ||
        autoExportAttemptedMonthRef.current === triggerMonthKey
      ) {
        return;
      }

      autoExportAttemptedMonthRef.current = triggerMonthKey;
      const updatedConfig: AutoMonthlyExportConfig = {
        enabled: true,
        lastTriggeredMonth: triggerMonthKey,
        lastSummaryMonth: summaryMonthKey,
        lastDownloadedAt: now.toISOString()
      };
      saveAutoMonthlyExportConfig(updatedConfig);
      setAutoMonthlyExportConfig(updatedConfig);

      const snapshot = monthlySummaryDataRef.current;
      exportMonthlySummaryToExcel({
        monthKey: summaryMonthKey,
        tickets: snapshot.scopedTickets,
        records: snapshot.scopedRecords,
        dossiers: snapshot.dossiers,
        sops: snapshot.sops,
        engineers: snapshot.engineers,
        exportedBy: snapshot.currentUser?.name || 'Hệ thống ADC',
        isAuto: true
      });

      setAutoSummaryToast({
        message: `Đã tự động tải về Bảng Tổng Kết ${formatMonthLabel(summaryMonthKey)} (định kỳ ngày 01 hàng tháng).`,
        monthKey: summaryMonthKey
      });
    };

    const startupTimer = window.setTimeout(checkAndRunFirstOfMonthExport, 1200);
    const intervalId = window.setInterval(checkAndRunFirstOfMonthExport, 5 * 60 * 1000);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
    };
  }, [viewMode, currentUser, autoMonthlyExportConfig.enabled]);

  // Auth Handlers - Sau khi đăng nhập mở Màn hình chính dạng icon của Cổng Quản Trị
  const handleLogin = (user: AuthUser, remember: boolean = rememberLogin) => {
    const defaultRoleTabs = getDefaultTabsForRole(user.role);
    const fallbackTabs: AdminTabType[] = defaultRoleTabs.length > 0 ? defaultRoleTabs : ['dispatch', 'create_ticket', 'bulletins'];
    const rawTabs: AdminTabType[] = (user.allowedTabs && user.allowedTabs.length > 0)
      ? user.allowedTabs
      : fallbackTabs;
    const userTabs: AdminTabType[] = ensureUniversalTabs(rawTabs);

    const normalizedUser = { ...user, allowedTabs: userTabs };
    setRememberLogin(remember);
    saveAuthUser(normalizedUser, remember);
    setCurrentUser(normalizedUser);
    setShowUserMenu(false);
    setViewMode('admin');
    setAdminTab(getRequestedCssTab());
  };

  const handleLogout = () => {
    if (traBridgeAuth) {
      void fetch('/api/auth?action=dang-xuat', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    }
    setTraBridgeAuth(false);
    setRememberLogin(false);
    saveAuthUser(null, false);
    setCurrentUser(null);
    setShowUserMenu(false);
    setIsLoginModalOpen(false);
    if (viewMode === 'admin') {
      setViewMode('customer');
    }
  };

  // Equipment Dossier Handlers
  const handleSaveDossier = (dossier: EquipmentDossier) => {
    const nowIso = new Date().toISOString();
    const normSn = normalizeSerial(dossier.serialNumber);
    const normalizedDossier: EquipmentDossier = {
      ...dossier,
      serialNumber: dossier.serialNumber.trim(),
      customerName: dossier.customerName.trim(),
      updatedAt: nowIso,
      createdAt: dossier.createdAt || nowIso
    };

    setDossiers(prev => {
      const idx = prev.findIndex(
        d => d.id === normalizedDossier.id || (normSn && normalizeSerial(d.serialNumber) === normSn)
      );
      let next: EquipmentDossier[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = { ...normalizedDossier, id: prev[idx].id };
      } else {
        next = [normalizedDossier, ...prev];
      }
      saveDossiers(next);
      return next;
    });

    // Keep linked Tickets & Maintenance Records with matching Serial in sync with the assigned Sales Rep
    if (normSn) {
      setTickets(prev =>
        prev.map(t =>
          normalizeSerial(t.serialNumber) === normSn
            ? {
                ...t,
                customerType: normalizedDossier.customerType,
                assignedSalesId: normalizedDossier.assignedSalesId,
                assignedSalesName: normalizedDossier.assignedSalesName
              }
            : t
        )
      );
      setRecords(prev =>
        prev.map(r =>
          normalizeSerial(r.serialNumber) === normSn
            ? {
                ...r,
                customerType: normalizedDossier.customerType,
                assignedSalesId: normalizedDossier.assignedSalesId,
                assignedSalesName: normalizedDossier.assignedSalesName
              }
            : r
        )
      );
    }

    void fetch('/api/dossiers/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dossier: normalizedDossier })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      void upsertDossierToCloud(normalizedDossier, firebaseUser, cloudDossierMetaRef.current).catch(() => {});
    }
  };

  const handleSaveMultipleDossiers = (incomingList: EquipmentDossier[]) => {
    if (!Array.isArray(incomingList) || incomingList.length === 0) return;
    const nowIso = new Date().toISOString();
    const normalizedItems: EquipmentDossier[] = incomingList.map((d) => ({
      ...d,
      serialNumber: d.serialNumber.trim(),
      customerName: d.customerName.trim(),
      updatedAt: nowIso,
      createdAt: d.createdAt || nowIso
    }));

    const byNormSerial = new Map<string, EquipmentDossier>();
    normalizedItems.forEach((item) => {
      const normSn = normalizeSerial(item.serialNumber);
      if (normSn) byNormSerial.set(normSn, item);
    });

    let mergedSnapshot: EquipmentDossier[] = [];
    setDossiers((prev) => {
      const next = [...prev];
      normalizedItems.forEach((item) => {
        const normSn = normalizeSerial(item.serialNumber);
        const idx = next.findIndex(
          (d) => d.id === item.id || (normSn && normalizeSerial(d.serialNumber) === normSn)
        );
        if (idx >= 0) {
          next[idx] = {
            ...item,
            id: next[idx].id,
            createdAt: next[idx].createdAt || item.createdAt
          };
        } else {
          next.unshift(item);
        }
      });
      mergedSnapshot = next;
      saveDossiers(next);
      return next;
    });

    if (byNormSerial.size > 0) {
      setTickets((prev) =>
        prev.map((t) => {
          const matched = byNormSerial.get(normalizeSerial(t.serialNumber));
          return matched
            ? {
                ...t,
                customerType: matched.customerType,
                assignedSalesId: matched.assignedSalesId,
                assignedSalesName: matched.assignedSalesName
              }
            : t;
        })
      );
      setRecords((prev) =>
        prev.map((r) => {
          const matched = byNormSerial.get(normalizeSerial(r.serialNumber));
          return matched
            ? {
                ...r,
                customerType: matched.customerType,
                assignedSalesId: matched.assignedSalesId,
                assignedSalesName: matched.assignedSalesName
              }
            : r;
        })
      );
    }

    void fetch('/api/dossiers/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dossiers: normalizedItems })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      const payloadToSync = mergedSnapshot.length > 0 ? mergedSnapshot : normalizedItems;
      void syncDossiersToCloud(payloadToSync, firebaseUser, cloudDossierMetaRef.current).catch(() => {});
    }
  };

  const handleDeleteDossier = (id: string) => {
    setDossiers(prev => {
      const next = prev.filter(d => d.id !== id);
      saveDossiers(next);
      return next;
    });

    void fetch(`/api/dossiers/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      void deleteDossierFromCloud(id, firebaseUser).catch(() => {});
    }
  };

  // Handlers
  const handleAddTicket = (ticketData: Omit<SupportTicket, 'id' | 'ticketCode' | 'createdAt' | 'status' | 'source'>): SupportTicket => {
    const normSn = normalizeSerial(ticketData.serialNumber);
    const matchedDossier = normSn
      ? latestDossiersRef.current.find(d => normalizeSerial(d.serialNumber) === normSn)
      : undefined;

    const resolvedSalesId =
      ticketData.assignedSalesId ||
      matchedDossier?.assignedSalesId ||
      (viewMode === 'admin' && currentUser?.role === 'sales' ? currentUser.id : undefined);
    const resolvedSalesName =
      ticketData.assignedSalesName ||
      matchedDossier?.assignedSalesName ||
      (viewMode === 'admin' && currentUser?.role === 'sales' ? currentUser.name : undefined);
    const resolvedCustomerType =
      ticketData.customerType ||
      matchedDossier?.customerType ||
      inferCustomerType(ticketData.hospitalClinic);

    const newCode = `TICK-2026-${String(tickets.length + 1).padStart(3, '0')}`;
    const newTicket: SupportTicket = {
      ...ticketData,
      customerType: resolvedCustomerType,
      assignedSalesId: resolvedSalesId,
      assignedSalesName: resolvedSalesName,
      id: `TICK-${Date.now()}`,
      ticketCode: newCode,
      createdAt: new Date().toISOString(),
      status: 'pending',
      source: viewMode === 'customer' ? 'customer_portal' : 'internal_sales'
    };

    setTickets(prev => [newTicket, ...prev]);

    if (newTicket.chatSessionId) {
      linkTicketToChatSession(newTicket.chatSessionId, newTicket.id, newTicket.ticketCode, {
        hospitalClinic: newTicket.hospitalClinic,
        contactPerson: newTicket.contactPerson,
        userPhone: newTicket.phone,
        serialNumber: newTicket.serialNumber,
        chatSummary: newTicket.chatSummary,
        citedSops: newTicket.citedSopVerifications
      });
    }

    // Auto-create or enrich Equipment Dossier when Serial is provided
    if (normSn) {
      if (!matchedDossier) {
        const autoDossier: EquipmentDossier = {
          id: `DEV-${normSn.slice(0, 60)}`,
          serialNumber: ticketData.serialNumber!.trim(),
          equipmentModel: ticketData.equipmentModel,
          customerName: ticketData.hospitalClinic,
          customerType: resolvedCustomerType,
          department: ticketData.department,
          contactPerson: ticketData.contactPerson,
          phone: ticketData.phone,
          assignedSalesId: resolvedSalesId,
          assignedSalesName: resolvedSalesName,
          warrantyStatus: 'Còn bảo hành',
          notes: `Khởi tạo tự động từ phiếu ${newCode}`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        handleSaveDossier(autoDossier);
      } else if (resolvedSalesId && !matchedDossier.assignedSalesId) {
        handleSaveDossier({
          ...matchedDossier,
          assignedSalesId: resolvedSalesId,
          assignedSalesName: resolvedSalesName
        });
      }
    }

    return newTicket;
  };

  const handleUpdateTicket = (updatedTicket: SupportTicket) => {
    setTickets(prev => prev.map(t => {
      if (t.id !== updatedTicket.id) return t;
      const existingLockAnchor = t.engineerReport?.savedAt || t.engineerReport?.completedAt || t.resolvedAt;
      if (t.engineerReport && isSavedResultLocked(existingLockAnchor)) {
        return {
          ...updatedTicket,
          engineerReport: t.engineerReport
        };
      }
      return updatedTicket;
    }));
    if (updatedTicket.chatSessionId && Array.isArray(updatedTicket.citedSopVerifications)) {
      syncCitedSopVerificationsToSession(updatedTicket.chatSessionId, updatedTicket.citedSopVerifications);
    }
  };

  const handleSaveSOP = (sop: SOPArticle) => {
    unmarkSOPDeleted([sop.id]);
    setSops(prev => {
      const idx = prev.findIndex(s => s.id === sop.id);
      let next: SOPArticle[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = sop;
      } else {
        next = [sop, ...prev];
      }
      saveSOPs(next);
      return next;
    });

    void fetch('/api/sops/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sop })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      void upsertSOPsBatchToCloud([sop], firebaseUser, cloudSOPMetaRef.current)
        .then(() => setCloudSyncStatus('synced'))
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi tự động lưu SOP lên Cloud.');
        });
    }
  };

  const handleDeleteSOP = (id: string) => {
    const targetSop = sops.find(s => s.id === id);
    const nextDeleted = markSOPDeleted(id);
    setSops(prev => {
      const next = prev.filter(s => s.id !== id);
      saveSOPs(next);
      return next;
    });

    if (targetSop?.pdfAttachment?.id) {
      void deletePdfAttachment(targetSop.pdfAttachment.id).catch(() => {});
    }

    void fetch(`/api/sops/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }).catch(() => {
      void fetch('/api/sops', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sops: latestSOPsRef.current.filter(s => s.id !== id), deletedIds: nextDeleted })
      }).catch(() => {});
    });

    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      void deleteSOPFromCloud(id, firebaseUser, targetSop?.pdfAttachment?.id)
        .then(() => setCloudSyncStatus('synced'))
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi xóa SOP trên Cloud.');
        });
    }
  };

  const handleAddMultipleSOPs = (newSops: SOPArticle[]) => {
    const uniqueNew = newSops.map((s, idx) => ({
      ...s,
      id:
        s.id && (s.id.startsWith('SOP-PDF-') || s.id.startsWith('SOP-IMP-'))
          ? s.id
          : `SOP-AUTO-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}-${idx}`
    }));
    unmarkSOPDeleted(uniqueNew.map(s => s.id));

    setSops(prev => {
      const merged = deduplicateSOPs([...uniqueNew, ...prev]);
      saveSOPs(merged);
      return merged;
    });

    void fetch('/api/sops/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sops: uniqueNew })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      void upsertSOPsBatchToCloud(uniqueNew, firebaseUser, cloudSOPMetaRef.current)
        .then(() => setCloudSyncStatus('synced'))
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi tự động lưu SOP lên Cloud.');
        });
    }
  };

  const handleUpdateAllSOPs = (newSops: SOPArticle[]) => {
    const cleaned = deduplicateSOPs(newSops);
    setSops(cleaned);
    saveSOPs(cleaned);

    void fetch('/api/sops', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sops: cleaned, deletedIds: getStoredDeletedSOPIds() })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      void syncSOPsToCloud(cleaned, firebaseUser, cloudSOPMetaRef.current)
        .then(() => setCloudSyncStatus('synced'))
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ kho SOP lên Cloud.');
        });
    }
  };

  const handleAddRecord = (record: MaintenanceRecord) => {
    const nowIso = new Date().toISOString();
    const normSn = normalizeSerial(record.serialNumber);
    const matchedDossier = normSn
      ? latestDossiersRef.current.find(d => normalizeSerial(d.serialNumber) === normSn)
      : undefined;

    const stampedRecord: MaintenanceRecord = {
      ...record,
      customerType: record.customerType || matchedDossier?.customerType || inferCustomerType(record.hospital),
      assignedSalesId:
        record.assignedSalesId ||
        matchedDossier?.assignedSalesId ||
        (currentUser?.role === 'sales' ? currentUser.id : undefined),
      assignedSalesName:
        record.assignedSalesName ||
        matchedDossier?.assignedSalesName ||
        (currentUser?.role === 'sales' ? currentUser.name : undefined),
      savedAt: record.savedAt || nowIso,
      savedMonth: record.savedMonth || getSavedMonthKey(record.date || nowIso)
    };
    setRecords(prev => [stampedRecord, ...prev]);
  };

  const handleUpdateRecord = (updatedRecord: MaintenanceRecord) => {
    setRecords(prev => prev.map(r => {
      if (r.id !== updatedRecord.id) return r;
      if (isSavedResultLocked(r.savedAt || r.date)) {
        return r;
      }
      return {
        ...updatedRecord,
        savedAt: r.savedAt || updatedRecord.savedAt || new Date().toISOString(),
        savedMonth: getSavedMonthKey(updatedRecord.date || r.savedAt || r.date)
      };
    }));
  };

  const handleDeleteRecord = (id: string) => {
    setRecords(prev => prev.filter(r => r.id !== id));
  };

  const handleDeleteMultipleRecords = (ids: string[]) => {
    const idSet = new Set(ids);
    setRecords(prev => prev.filter(r => !idSet.has(r.id)));
  };

  const handleAddMultipleRecords = (newRecords: MaintenanceRecord[]) => {
    const nowIso = new Date().toISOString();
    const stamped = newRecords.map(r => ({
      ...r,
      savedAt: r.savedAt || nowIso,
      savedMonth: r.savedMonth || getSavedMonthKey(r.date || nowIso)
    }));
    setRecords(prev => [...stamped, ...prev]);
  };

  const handleUpdateEngineers = (newEngineers: EngineerProfile[]) => {
    setEngineers(newEngineers);
    saveEngineers(newEngineers);
    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      void syncEngineersToCloud(newEngineers, firebaseUser, cloudMetaRef.current)
        .then(() => {
          setCloudSyncStatus('synced');
        })
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ Cloud.');
        });
    }
  };

  const handleUpdateSettings = (newSettings: SystemSettings) => {
    setSettings(newSettings);
    if (isVerifiedCloudAdmin(firebaseUser) && firebaseUser) {
      void saveSystemSettingsToCloud(newSettings, firebaseUser, cloudSettingsExistsRef.current)
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ cài đặt Cloud.');
        });
    }
  };

  const handleCloudSignIn = async () => {
    setCloudSyncError(null);
    setCloudSyncStatus('connecting');
    try {
      await signInWithGoogle();
    } catch (err) {
      setCloudSyncStatus(firebaseUser ? 'error' : 'offline');
      setCloudSyncError(
        err instanceof Error ? err.message : 'Không thể đăng nhập Google để đồng bộ Cloud.'
      );
    }
  };

  const handleCloudSignOut = async () => {
    try {
      await signOutFirebase();
      setCloudSyncStatus('offline');
      setCloudSyncError(null);
    } catch (err) {
      setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đăng xuất Cloud.');
    }
  };

  const handlePushCloudSync = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      await handleCloudSignIn();
      return;
    }
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);
    try {
      await syncEngineersToCloud(engineers, firebaseUser, cloudMetaRef.current);
      await syncSOPsToCloud(sops, firebaseUser, cloudSOPMetaRef.current);
      await syncDossiersToCloud(dossiers, firebaseUser, cloudDossierMetaRef.current);
      for (const sop of sops) {
        if (sop.pdfAttachment?.id) {
          await syncLocalPdfToCloudIfPresent(sop.pdfAttachment).catch(() => false);
        }
      }
      if (isVerifiedCloudAdmin(firebaseUser)) {
        await saveSystemSettingsToCloud(settings, firebaseUser, cloudSettingsExistsRef.current);
      }
      setCloudSyncStatus('synced');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đẩy dữ liệu lên Cloud.');
    }
  };

  const handleSaveBulletin = (bulletin: ADCBulletin) => {
    setBulletins(prev => {
      const idx = prev.findIndex(b => b.id === bulletin.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = bulletin;
        return next;
      }
      return [bulletin, ...prev];
    });
  };

  const handleDeleteBulletin = (id: string) => {
    setBulletins(prev => prev.filter(b => b.id !== id));
  };

  const handleApproveBulletin = (id: string, approverName: string = 'Ban Quản Trị ADC') => {
    const now = new Date().toLocaleString('vi-VN');
    setBulletins(prev => prev.map(b => {
      if (b.id === id) {
        return {
          ...b,
          status: 'published' as const,
          approvedBy: approverName,
          approvedAt: now,
          updatedAt: now
        };
      }
      return b;
    }));
  };

  const handleUnpublishBulletin = (id: string) => {
    const now = new Date().toLocaleString('vi-VN');
    setBulletins(prev => prev.map(b => {
      if (b.id === id) {
        return {
          ...b,
          status: 'draft' as const,
          approvedBy: undefined,
          approvedAt: undefined,
          updatedAt: now
        };
      }
      return b;
    }));
  };

  const handleTogglePinBulletin = (id: string) => {
    setBulletins(prev => prev.map(b => b.id === id ? { ...b, isPinned: !b.isPinned } : b));
  };

  const handleResetData = () => {
    resetToDefaults();
    const defaultSops = getStoredSOPs();
    const defaultEngineers = getStoredEngineers();
    const defaultSettings = getStoredSettings();
    const defaultDossiers = getStoredDossiers();
    setSops(defaultSops);
    setTickets(getStoredTickets());
    setRecords(getStoredRecords());
    setEngineers(defaultEngineers);
    setSettings(defaultSettings);
    setBulletins(getStoredBulletins());
    setDossiers(defaultDossiers);

    void fetch('/api/sops', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sops: defaultSops, deletedIds: [] })
    }).catch(() => {});

    void fetch('/api/dossiers', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dossiers: defaultDossiers })
    }).catch(() => {});

    if (firebaseUser && firebaseUser.emailVerified) {
      setCloudSyncStatus('syncing');
      void Promise.all([
        syncEngineersToCloud(defaultEngineers, firebaseUser, cloudMetaRef.current),
        syncSOPsToCloud(defaultSops, firebaseUser, cloudSOPMetaRef.current),
        syncDossiersToCloud(defaultDossiers, firebaseUser, cloudDossierMetaRef.current),
        isVerifiedCloudAdmin(firebaseUser)
          ? saveSystemSettingsToCloud(defaultSettings, firebaseUser, cloudSettingsExistsRef.current)
          : Promise.resolve()
      ])
        .then(() => setCloudSyncStatus('synced'))
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Lỗi đồng bộ sau reset.');
        });
    }
    alert('Đã khôi phục dữ liệu ban đầu!');
  };

  return (
    <div className={`h-[100dvh] max-h-[100dvh] overflow-hidden bg-slate-50 flex flex-col text-slate-800 antialiased selection:bg-emerald-500 selection:text-white pb-safe ${isCssModuleRoute ? 'pt-12 md:pt-0' : ''}`}>
      {/* Announcement bar */}
      {settings.announcement && (
        <div className="min-h-6 bg-emerald-950 text-emerald-200 text-[10px] leading-4 py-0.5 pt-[max(0.125rem,env(safe-area-inset-top,0px))] px-4 text-center font-medium flex items-center justify-center gap-2 border-b border-emerald-900/70 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{settings.announcement}</span>
        </div>
      )}

      {/* Dynamic Top Bar: Streamlined for Admin dispatch mode or clean Customer portal mode */}
      {viewMode === 'admin' ? (
        <header className={`bg-white border-b border-slate-200/90 shrink-0 z-40 ${!settings.announcement ? 'pt-safe' : ''}`}>
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 sm:py-0 sm:h-14 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
            {/* Brand Wordmark with Editable Admin Logo */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                onClick={canManageLogo ? handleOpenLogoModal : undefined}
                title={canManageLogo ? 'Quản trị: Nhấn để thay đổi logo hệ thống' : undefined}
                className={`rounded-xl flex items-center justify-center shadow-2xs relative overflow-hidden transition-all shrink-0 ${
                  settings.logoUrl
                    ? 'h-10 sm:h-11 max-w-[120px] sm:max-w-[148px] px-1.5 py-1 bg-white border border-slate-200/80'
                    : 'w-10 h-10 sm:w-11 sm:h-11 bg-emerald-600 text-white'
                } ${
                  canManageLogo
                    ? 'cursor-pointer group hover:ring-2 hover:ring-emerald-400 hover:ring-offset-1'
                    : ''
                }`}
              >
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.companyName || 'ADC Medical Tech'}
                    className="h-full w-auto max-w-full object-contain block"
                  />
                ) : (
                  <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                )}
                {canManageLogo && (
                  <span className="absolute inset-0 bg-slate-900/55 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Camera className="w-4 h-4" />
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigateCssTab('analytics', 'bao-cao-sla-kpi')}
                className="min-w-0 flex flex-col justify-center text-left cursor-pointer group"
                title="Quay về Màn hình chính Cổng Quản Trị"
              >
                <span className="text-[15px] sm:text-lg font-extrabold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors leading-tight block truncate">
                  ADC Medical Tech
                </span>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium leading-tight mt-0.5 truncate">
                  Hỗ trợ kỹ thuật &amp; điều phối 24/7
                </p>
              </button>
            </div>

            {/* Right Action Controls: CSDL, User Profile, Tab Menu Dropdown */}
            <div className="relative w-full sm:w-auto flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2.5 shrink-0">
              {/* 1. CSDL Dropdown Button */}
              <div className="sm:relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowCsdlMenu(prev => !prev);
                    setShowUserMenu(false);
                  }}
                  title={
                    autoMonthlyExportConfig.enabled
                      ? 'Cơ sở dữ liệu · Tự động tải Bảng Tổng Kết vào ngày 01 hàng tháng'
                      : 'Cơ sở dữ liệu & Xuất báo cáo'
                  }
                  className="h-9 sm:h-8 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1 sm:gap-1.5 shadow-2xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>CSDL</span>
                  {autoMonthlyExportConfig.enabled && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {selectedResultMonth !== 'all' && (
                    <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
                      {selectedResultMonth.split('-').reverse().join('/')}
                    </span>
                  )}
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>

                {showCsdlMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowCsdlMenu(false)} />
                    <div className="absolute top-full left-0 right-0 mt-2 sm:left-auto sm:right-0 sm:w-72 max-h-[calc(100dvh-8.5rem)] overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                      <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Thao tác Cơ Sở Dữ Liệu
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Khóa sau 30 ngày</span>
                        </span>
                      </div>

                      {/* Lưu & Xem kết quả theo tháng */}
                      <div className="px-3 py-2 bg-slate-50/80 border-b border-slate-100 space-y-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                          <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Lưu &amp; Xem kết quả theo tháng:</span>
                        </label>
                        <select
                          value={selectedResultMonth}
                          onChange={(e) => setSelectedResultMonth(e.target.value)}
                          className="w-full h-9 sm:h-8 px-2.5 py-1.5 text-sm sm:text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                        >
                          <option value="all">
                            Tất cả các tháng ({scopedRecords.length} biên bản · {scopedTickets.length} phiếu)
                          </option>
                          {availableResultMonths.map(monthKey => {
                            const recCount = scopedRecords.filter(r => (r.savedMonth || getSavedMonthKey(r.savedAt || r.date)) === monthKey).length;
                            const tickCount = scopedTickets.filter(t => {
                              const tm = t.engineerReport?.savedMonth ||
                                getSavedMonthKey(t.engineerReport?.savedAt || t.engineerReport?.completedAt || t.resolvedAt || t.createdAt);
                              return tm === monthKey;
                            }).length;
                            return (
                              <option key={monthKey} value={monthKey}>
                                {formatMonthLabel(monthKey)} ({recCount} XLKT · {tickCount} phiếu)
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (userAllowedTabs.includes('records')) {
                              setAdminTab('records');
                            } else {
                              setAdminTab('dispatch');
                            }
                            setShowCsdlMenu(false);
                          }}
                          className="w-full px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            Xem kết quả {selectedResultMonth === 'all' ? 'theo tháng' : formatMonthLabel(selectedResultMonth)}
                          </span>
                        </button>
                      </div>

                      {/* Bảng Tổng Kết Tháng & Tự động tải ngày 01 */}
                      <div className="px-3.5 py-2.5 bg-emerald-50/70 border-b border-emerald-100 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-emerald-950 truncate">
                              Bảng Tổng Kết ({selectedResultMonth === 'all' ? 'Toàn bộ' : formatMonthLabel(selectedResultMonth)})
                            </p>
                            <p className="text-[10px] text-emerald-700 truncate">
                              {autoMonthlyExportConfig.lastDownloadedAt
                                ? `Tự động tải gần nhất: ${new Date(autoMonthlyExportConfig.lastDownloadedAt).toLocaleDateString('vi-VN')}`
                                : 'Tự động tải về ngày 01 hàng tháng'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              exportMonthlySummaryToExcel({
                                monthKey: selectedResultMonth,
                                tickets: scopedTickets,
                                records: scopedRecords,
                                dossiers,
                                sops,
                                engineers,
                                exportedBy: currentUser?.name || 'Quản trị ADC',
                                isAuto: false
                              });
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Tải ngay Bảng Tổng Kết Excel nhiều sheet"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>Tổng kết</span>
                          </button>
                        </div>

                        <label className="flex items-center justify-between gap-2 pt-1 border-t border-emerald-200/70 cursor-pointer select-none">
                          <span className="text-[10px] font-semibold text-slate-700">
                            Tự động tải về ngày 01 hàng tháng
                          </span>
                          <input
                            type="checkbox"
                            checked={autoMonthlyExportConfig.enabled}
                            onChange={handleToggleAutoMonthlyExport}
                            className="w-3.5 h-3.5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer shrink-0"
                          />
                        </label>
                      </div>

                      <div className="px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                          <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">Phiếu Ticket ({ticketsBySelectedMonth.length})</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const suffix = selectedResultMonth !== 'all' ? `_Thang_${selectedResultMonth}` : '';
                              exportTicketsToExcel(
                                ticketsBySelectedMonth,
                                `Bao_Cao_Su_Co_Ky_Thuat_ADC${suffix || '_2026'}.xlsx`
                              );
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Phiếu Ticket ra Excel (.xlsx)"
                            aria-label="Xuất Excel"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const suffix = selectedResultMonth !== 'all' ? `_Thang_${selectedResultMonth}` : '';
                              exportTicketsToCSV(
                                ticketsBySelectedMonth,
                                `Bao_Cao_Phieu_Ky_Thuat_ADC${suffix || '_2026'}.csv`
                              );
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Phiếu Ticket ra CSV (.csv)"
                            aria-label="Xuất CSV"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>CSV</span>
                          </button>
                        </div>
                      </div>

                      <div className="px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                          <Download className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate">Sổ tay 2026-XLKT ({recordsBySelectedMonth.length})</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const suffix = selectedResultMonth !== 'all' ? `_Thang_${selectedResultMonth}` : '';
                              exportRecordsToExcel(
                                recordsBySelectedMonth,
                                `2026-XLKT_Nhat_Ky_Ky_Su${suffix}.xlsx`
                              );
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Sổ tay 2026-XLKT ra Excel (.xlsx)"
                            aria-label="Xuất Excel"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const suffix = selectedResultMonth !== 'all' ? `_Thang_${selectedResultMonth}` : '';
                              exportRecordsToCSV(
                                recordsBySelectedMonth,
                                `2026-XLKT_Nhat_Ky_Ky_Su${suffix}.csv`
                              );
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Sổ tay 2026-XLKT ra CSV (.csv)"
                            aria-label="Xuất CSV"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>CSV</span>
                          </button>
                        </div>
                      </div>

                      <div className="px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                          <Download className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span className="truncate">Kho Quy Trình SOP ({sops.length})</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              exportSOPsToExcel(sops);
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Kho SOP ra Excel (.xlsx)"
                            aria-label="Xuất Excel"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              exportSOPsToCSV(sops);
                              setShowCsdlMenu(false);
                            }}
                            className="h-8 px-2.5 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 text-[11px] font-bold"
                            title="Xuất Kho SOP ra CSV (.csv)"
                            aria-label="Xuất CSV"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>CSV</span>
                          </button>
                        </div>
                      </div>
                      {!isSalesUser && (
                        <>
                          <div className="border-t border-slate-100 my-1" />
                          <button
                            onClick={() => {
                              const defs = resetRecordsToDefaults();
                              setRecords(defs);
                              setShowCsdlMenu(false);
                              alert(`Đã nạp lại ${defs.length} biên bản thực chiến 2026-XLKT của KS. Nguyễn Quang Đạt!`);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700 flex items-center gap-2 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                            <span>Nạp lại Biên bản gốc 2026-XLKT</span>
                          </button>
                          <button
                            onClick={() => {
                              setShowCsdlMenu(false);
                              handleResetData();
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2 cursor-pointer"
                          >
                            <Database className="w-3.5 h-3.5 text-red-500" />
                            <span>Khôi phục CSDL ban đầu (Reset)</span>
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* 2. User Profile Dropdown Button */}
              <div className="sm:relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserMenu(prev => !prev);
                    setShowCsdlMenu(false);
                  }}
                  className="h-9 sm:h-8 flex items-center gap-2 px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 shadow-2xs cursor-pointer transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {currentUser?.name ? currentUser.name.trim().charAt(currentUser.name.trim().lastIndexOf(' ') + 1) || currentUser.name.charAt(0) : 'H'}
                  </div>
                  <div className="text-left hidden sm:block">
                    <p className="text-xs font-bold text-slate-900 leading-none">
                      {currentUser?.name || 'Hoàng Bảo Ngọc'}
                    </p>
                    <p className="text-[10px] font-semibold text-blue-700 leading-none mt-0.5">
                      {currentUser?.role === 'css' ? 'CSS' : currentUser?.role === 'sales' ? 'Kinh Doanh' : currentUser?.role === 'director' ? 'Giám Đốc' : currentUser?.role === 'warehouse' ? 'Kho' : currentUser?.role?.toUpperCase() || 'CSS'}
                    </p>
                  </div>
                  <ChevronDown className="w-3 h-3 text-slate-400 ml-0.5" />
                </button>

                {/* User Dropdown Menu */}
                {showUserMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                    <div className="absolute top-full left-0 right-0 mt-2 sm:left-auto sm:right-0 sm:w-80 max-h-[calc(100dvh-8.5rem)] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                      {currentUser && (
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                            {currentUser.name.trim().charAt(currentUser.name.trim().lastIndexOf(' ') + 1) || 'H'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                                {currentUser.name}
                              </p>
                              <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full">
                                ● Trực tuyến
                              </span>
                            </div>
                            <p className="text-[11px] text-blue-700 font-semibold truncate mt-0.5">
                              {currentUser.department} ({currentUser.roleTitle})
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {currentUser.phone} · {currentUser.email}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Footer Actions */}
                      <div className="pt-2.5 space-y-1.5">
                        <button
                          onClick={() => {
                            setViewMode('customer');
                            setShowUserMenu(false);
                          }}
                          className="w-full h-9 sm:h-8 text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                          <span>Xem Cổng Hỗ Trợ Khách Hàng</span>
                        </button>

                        <button
                          onClick={() => {
                            handleLogout();
                            setShowUserMenu(false);
                          }}
                          className="w-full h-9 sm:h-8 text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5 text-red-500" />
                          <span>Đăng Xuất (Thoát tài khoản)</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>
      ) : (
        <header className={`bg-white border-b border-slate-200/90 shrink-0 z-40 ${!settings.announcement ? 'pt-safe' : ''}`}>
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
            {/* Zone 1: Brand Wordmark */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`rounded-xl flex items-center justify-center shadow-2xs overflow-hidden shrink-0 ${
                  settings.logoUrl
                    ? 'h-10 sm:h-11 max-w-[120px] sm:max-w-[148px] px-1.5 py-1 bg-white border border-slate-200/80'
                    : 'w-10 h-10 sm:w-11 sm:h-11 bg-emerald-600 text-white'
                }`}
              >
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.companyName || 'ADC Medical Tech'}
                    className="h-full w-auto max-w-full object-contain block"
                  />
                ) : (
                  <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                )}
              </div>
              <div className="min-w-0 flex flex-col justify-center">
                <span className="text-[15px] sm:text-lg font-extrabold tracking-tight text-slate-900 leading-tight block truncate">
                  ADC Medical Tech
                </span>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium leading-tight mt-0.5 truncate">
                  Hỗ trợ kỹ thuật &amp; điều phối 24/7
                </p>
              </div>
            </div>

            {/* Login Action Button */}
            <div className="flex items-center justify-end shrink-0">
              <button
                onClick={() => {
                  if (currentUser) {
                    setViewMode('admin');
                    navigateCssTab('analytics', 'bao-cao-sla-kpi');
                  } else {
                    setIsLoginModalOpen(true);
                  }
                }}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
                title={currentUser ? 'Vào Cổng Quản Trị' : 'Đăng nhập tài khoản nhân sự'}
              >
                <User className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Router */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {viewMode === 'customer' ? (
          <CustomerPortal
            sops={sops}
            tickets={tickets}
            dossiers={dossiers}
            engineers={engineers}
            bulletins={bulletins}
            settings={settings}
            onAddTicket={handleAddTicket}
            onUpdateSOPs={handleUpdateAllSOPs}
          />
        ) : !currentUser ? (
          /* Authentication Gate when accessing Admin Portal while logged out */
          <div className="flex-1 flex items-center justify-center p-6 bg-slate-100">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 mx-auto flex items-center justify-center">
                <ShieldCheck className="w-8 h-8 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Yêu Cầu Đăng Nhập Cổng Quản Trị ADC
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Khu vực nội bộ dành cho Ban Quản trị và Kỹ sư điều phối kỹ thuật. Vui lòng đăng nhập để quản lý nhân sự và phân công hỗ trợ.
                </p>
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  onClick={() => setIsLoginModalOpen(true)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng Nhập Ngay</span>
                </button>
                <button
                  onClick={() => setViewMode('customer')}
                  className="w-full py-2 text-slate-600 hover:text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  ← Quay lại Cổng Hỗ Trợ Khách Hàng
                </button>
              </div>
            </div>
          </div>
        ) : (
          <AdminPortal
            tickets={tickets}
            sops={sops}
            records={records}
            engineers={engineers}
            settings={settings}
            bulletins={bulletins}
            dossiers={dossiers}
            onSaveDossier={handleSaveDossier}
            onSaveMultipleDossiers={handleSaveMultipleDossiers}
            onDeleteDossier={handleDeleteDossier}
            currentTab={adminTab}
            onTabChange={setAdminTab}
            currentUser={currentUser}
            onUpdateCurrentUser={setCurrentUser}
            onUpdateEngineers={handleUpdateEngineers}
            onUpdateTicket={handleUpdateTicket}
            onAddTicket={handleAddTicket}
            onSaveSOP={handleSaveSOP}
            onDeleteSOP={handleDeleteSOP}
            onAddMultipleSOPs={handleAddMultipleSOPs}
            onUpdateAllSOPs={handleUpdateAllSOPs}
            onAddRecord={handleAddRecord}
            onUpdateRecord={handleUpdateRecord}
            onDeleteRecord={handleDeleteRecord}
            onDeleteMultipleRecords={handleDeleteMultipleRecords}
            onAddMultipleRecords={handleAddMultipleRecords}
            onSaveBulletin={handleSaveBulletin}
            onDeleteBulletin={handleDeleteBulletin}
            onApproveBulletin={handleApproveBulletin}
            onUnpublishBulletin={handleUnpublishBulletin}
            onTogglePinBulletin={handleTogglePinBulletin}
            onUpdateSettings={handleUpdateSettings}
            onResetData={handleResetData}
            selectedMonthFilter={selectedResultMonth}
            onMonthFilterChange={setSelectedResultMonth}
            cloudUserEmail={firebaseUser?.email || null}
            cloudSyncStatus={cloudSyncStatus}
            cloudSyncError={cloudSyncError}
            onCloudSignIn={handleCloudSignIn}
            onCloudSignOut={handleCloudSignOut}
            onPushCloudSync={handlePushCloudSync}
          />
        )}
      </main>

      {/* Account Login / Logout Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        currentUser={currentUser}
        engineers={engineers}
        onLogin={handleLogin}
        onLogout={handleLogout}
        initialRememberMe={rememberLogin}
      />

      {/* Admin Logo Customizer Modal */}
      {isLogoModalOpen && canManageLogo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Thay Đổi Logo Hệ Thống</h3>
                  <p className="text-[11px] text-slate-500">Hiển thị đồng bộ trên thanh tiêu đề Quản trị &amp; Khách hàng</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLogoModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLogoModal} className="p-5 space-y-4">
              {/* Live Header Preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Xem trước trên thanh tiêu đề
                </span>
                <div className="bg-white px-3.5 py-2.5 rounded-lg border border-slate-200 flex items-center gap-3">
                  <div
                    className={`rounded-xl flex items-center justify-center shadow-xs overflow-hidden shrink-0 ${
                      logoDraftUrl.trim()
                        ? 'h-12 min-w-12 max-w-[170px] px-1 bg-white border border-slate-200'
                        : 'w-12 h-12 bg-emerald-600 text-white'
                    }`}
                  >
                    {logoDraftUrl.trim() ? (
                      <img
                        src={logoDraftUrl.trim()}
                        alt="Xem trước logo"
                        className="h-full w-auto max-w-full object-contain"
                        onError={() => setLogoUploadError('Không thể tải ảnh từ đường dẫn này. Vui lòng kiểm tra lại URL hoặc tải ảnh trực tiếp.')}
                      />
                    ) : (
                      <Stethoscope className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <div>
                    <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 leading-none block">
                      ADC Medical Tech
                    </span>
                    <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                      Hỗ trợ kỹ thuật & điều phối 24/7
                    </p>
                  </div>
                </div>
              </div>

              {/* Upload File */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tải ảnh Logo từ máy tính
                </label>
                <input
                  ref={logoFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileSelect}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isProcessingLogo}
                    onClick={() => logoFileInputRef.current?.click()}
                    className="flex-1 px-3 py-2 rounded-lg border border-dashed border-emerald-400 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isProcessingLogo ? 'Đang xử lý ảnh...' : 'Chọn tệp ảnh (PNG, JPG, WEBP, SVG)'}</span>
                  </button>
                </div>
              </div>

              {/* URL Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Hoặc nhập đường dẫn ảnh (URL)
                </label>
                <input
                  type="text"
                  value={logoDraftUrl}
                  onChange={(e) => {
                    setLogoUploadError(null);
                    setLogoDraftUrl(e.target.value);
                  }}
                  placeholder="https://example.com/logo.png"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                />
                <p className="text-[10px] text-slate-400">
                  Khuyên dùng ảnh vuông nền trong suốt (PNG/SVG) để hiển thị sắc nét ở kích thước thanh tiêu đề.
                </p>
              </div>

              {logoUploadError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-medium text-rose-700">
                  {logoUploadError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleResetDefaultLogo}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Về mặc định</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLogoModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessingLogo}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs transition-colors disabled:opacity-60"
                  >
                    Lưu Logo
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auto Monthly Summary Toast (1st of Month) */}
      {autoSummaryToast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-white border border-emerald-200 shadow-2xl rounded-2xl p-3.5 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs font-bold text-slate-900">
              Tổng Kết Cơ Sở Dữ Liệu Định Kỳ
            </p>
            <p className="text-[11px] text-slate-600 leading-snug">
              {autoSummaryToast.message}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  exportMonthlySummaryToExcel({
                    monthKey: autoSummaryToast.monthKey,
                    tickets: scopedTickets,
                    records: scopedRecords,
                    dossiers,
                    sops,
                    engineers,
                    exportedBy: currentUser?.name || 'Hệ thống ADC',
                    isAuto: true
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>Tải lại file</span>
              </button>
              <button
                type="button"
                onClick={() => setAutoSummaryToast(null)}
                className="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoSummaryToast(null)}
            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer shrink-0"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
