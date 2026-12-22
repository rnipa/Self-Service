import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { doc, getDoc, getDocFromCache } from 'firebase/firestore';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  Settings,
  UserCircle2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { OfflineBanner } from '../components/OfflineBanner';
import { Toast, type ToastMessage } from '../components/Toast';
import {
  type AdminNotificationPermission,
  bindAdminNotificationTap,
  getAdminNotificationPermission,
  requestAdminNotificationPermission,
  sendAdminTransactionNotification,
} from '../lib/adminNotifications';
import { playNotificationChime, toBnDigits, toDate } from '../lib/bn';
import { ADMIN_CACHE_KEYS, CACHE_KEYS, clearAdminCache, readCache, sanitizeForJson, writeCache } from '../lib/cache';
import { nativeGoogleSignOut } from '../lib/nativeAuth';
import {
  checkLanHealth,
  getLanConfig,
  LAN_CONFIG_CHANGED_EVENT,
  LAN_DIRTY_EVENT,
  lanSyncCatalog,
  lanTxToRecord,
  runAutoBackupToFirestore,
  subscribeLanEvents,
} from '../lib/lanSync';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BRAND_ASSETS,
  DEFAULT_APP_NAME,
  DEFAULT_BUSINESS_NAME,
  TERMINAL_STATUSES,
} from '../lib/constants';
import {
  ensureAdminProfile,
  subscribeAdmins,
  subscribeAnnouncements,
  subscribeAppSettings,
  subscribeAuditLogs,
  subscribeBanners,
  subscribeCashOutSettings,
  subscribeCustomerMessages,
  subscribeQRCodes,
  subscribeServices,
  subscribeServiceTypes,
  subscribeTransactions,
} from '../lib/db';
import { auth, db } from '../lib/firebase';
import { getLastAdminRoute, setDeviceMode, setLastAdminRoute } from '../lib/kioskLock';
import type {
  AdminUser,
  Announcement,
  AppSettings,
  AuditLogEntry,
  CashOutSetting,
  CustomerMessage,
  PromotionalBanner,
  ServiceProvider,
  ServiceType,
  StaticQRCode,
  TransactionRecord,
} from '../lib/types';
import { AdminLogin } from './AdminLogin';
import { TransactionActionModal } from './TransactionActionModal';
import { AnnouncementsView } from './views/AnnouncementsView';
import { CashOutSettingsView } from './views/CashOutSettingsView';
import { DashboardView } from './views/DashboardView';
import { ProfileView } from './views/ProfileView';
import { PromotionsView } from './views/PromotionsView';
import { QRManagementView } from './views/QRManagementView';
import { ReportsView } from './views/ReportsView';
import { RequestsView } from './views/RequestsView';
import { ServicesView } from './views/ServicesView';
import { SettingsView } from './views/SettingsView';
import { TransactionsView } from './views/TransactionsView';

interface AdminAppProps {
  pathname: string;
  navigate: (to: string, replace?: boolean) => void;
  onResetMode?: () => void;
}

const NAV_ITEMS = [
  { path: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { path: '/admin/requests', label: 'নতুন রিকোয়েস্ট', icon: BellRing },
  { path: '/admin/transactions', label: 'সকল লেনদেন', icon: ListChecks },
  { path: '/admin/services', label: 'সার্ভিস ম্যানেজমেন্ট', icon: Layers },
  { path: '/admin/cashout-settings', label: 'Cash Out সেটিংস', icon: Banknote },
  { path: '/admin/qr-management', label: 'QR কোড ব্যবস্থাপনা', icon: QrCode },
  { path: '/admin/promotions', label: 'অফার ও ব্যানার', icon: ImageIcon },
  { path: '/admin/announcements', label: 'ঘোষণা ব্যবস্থাপনা', icon: Megaphone },
  { path: '/admin/reports', label: 'রিপোর্ট', icon: BarChart3 },
  { path: '/admin/settings', label: 'সেটিংস', icon: Settings },
  { path: '/admin/profile', label: 'অ্যাডমিন প্রোফাইল', icon: UserCircle2 },
];

export const AdminApp: React.FC<AdminAppProps> = ({ pathname, navigate, onResetMode }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings | null>(() =>
    readCache<AppSettings>(CACHE_KEYS.settings)
  );
  const [services, setServices] = useState<ServiceProvider[]>(
    () => readCache<ServiceProvider[]>(CACHE_KEYS.services) || []
  );
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>(
    () => readCache<ServiceType[]>(CACHE_KEYS.serviceTypes) || []
  );
  const [cashOutSettings, setCashOutSettings] = useState<CashOutSetting[]>(
    () => readCache<CashOutSetting[]>(CACHE_KEYS.cashOutSettings) || []
  );
  const [qrCodes, setQrCodes] = useState<StaticQRCode[]>(
    () => readCache<StaticQRCode[]>(CACHE_KEYS.qrCodes) || []
  );
  const [banners, setBanners] = useState<PromotionalBanner[]>(
    () => readCache<PromotionalBanner[]>(CACHE_KEYS.banners) || []
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(
    () => readCache<Announcement[]>(CACHE_KEYS.announcements) || []
  );
  const [messages, setMessages] = useState<CustomerMessage[]>(
    () => readCache<CustomerMessage[]>(CACHE_KEYS.messages) || []
  );
  const [fsTransactions, setFsTransactions] = useState<TransactionRecord[]>(
    () => readCache<TransactionRecord[]>(ADMIN_CACHE_KEYS.transactions) || []
  );
  const [lanConfig, setLanConfig] = useState(() => getLanConfig());
  const [lanConnected, setLanConnected] = useState(false);
  const [lanLatencyMs, setLanLatencyMs] = useState<number | null>(null);
  const [lanPendingBackupCount, setLanPendingBackupCount] = useState(0);
  const [lanTxMap, setLanTxMap] = useState<Record<string, TransactionRecord>>({});
  const [lanDeletedIds, setLanDeletedIds] = useState<string[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(
    () => readCache<AuditLogEntry[]>(ADMIN_CACHE_KEYS.auditLogs) || []
  );
  const [admins, setAdmins] = useState<AdminUser[]>(
    () => readCache<AdminUser[]>(ADMIN_CACHE_KEYS.admins) || []
  );

  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [notifPerm, setNotifPerm] = useState<AdminNotificationPermission>('prompt');
  const backupInFlightRef = useRef(false);
  const knownPendingIds = useRef<Set<string>>(
    new Set(
      (readCache<TransactionRecord[]>(ADMIN_CACHE_KEYS.transactions) || [])
        .filter((tx) => !(TERMINAL_STATUSES as readonly string[]).includes(tx.status))
        .map((tx) => tx.transactionId)
    )
  );
  const firstSnapshotDone = useRef(false);
  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = settings?.soundEnabled !== false;

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  const notifyNewPending = useCallback(
    (items: TransactionRecord[]) => {
      const pendingItems = items.filter(
        (tx) => !(TERMINAL_STATUSES as readonly string[]).includes(tx.status)
      );
      if (!firstSnapshotDone.current) {
        pendingItems.forEach((tx) => knownPendingIds.current.add(tx.transactionId));
        firstSnapshotDone.current = true;
        return;
      }
      const newlyArrived = pendingItems.filter(
        (tx) => !knownPendingIds.current.has(tx.transactionId)
      );
      if (newlyArrived.length > 0) {
        newlyArrived.forEach((tx) => knownPendingIds.current.add(tx.transactionId));
        const latest = newlyArrived[0];
        if (soundEnabledRef.current) {
          playNotificationChime();
        }
        showToast(`নতুন ${latest.serviceTypeLabelBn} অনুরোধ: ${latest.providerNameBn}`);
        newlyArrived.slice(0, 3).forEach((tx) => {
          void sendAdminTransactionNotification(tx, () => navigate('/admin/requests'));
        });
      }
    },
    [navigate, showToast]
  );

  // Merge Firestore + Local LAN transactions (deduped by transactionId, newest wins)
  const transactions = useMemo(() => {
    const deletedSet = new Set(lanDeletedIds);
    const map = new Map<string, TransactionRecord>();

    const shouldReplace = (current: TransactionRecord, candidate: TransactionRecord) => {
      const curTerminal = (TERMINAL_STATUSES as readonly string[]).includes(current.status);
      const candTerminal = (TERMINAL_STATUSES as readonly string[]).includes(candidate.status);
      if (candTerminal && !curTerminal) return true;
      if (curTerminal && !candTerminal) return false;
      const curMs = toDate(current.updatedAt)?.getTime() || toDate(current.createdAt)?.getTime() || 0;
      const candMs = toDate(candidate.updatedAt)?.getTime() || toDate(candidate.createdAt)?.getTime() || 0;
      return candMs >= curMs;
    };

    for (const tx of fsTransactions) {
      if (deletedSet.has(tx.transactionId)) continue;
      map.set(tx.transactionId, tx);
    }
    for (const tx of Object.values(lanTxMap)) {
      if (deletedSet.has(tx.transactionId)) continue;
      const existing = map.get(tx.transactionId);
      if (!existing || shouldReplace(existing, tx)) {
        map.set(tx.transactionId, tx);
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const aMs = toDate(a.createdAt)?.getTime() || 0;
      const bMs = toDate(b.createdAt)?.getTime() || 0;
      return bMs - aMs;
    });
  }, [fsTransactions, lanTxMap, lanDeletedIds]);

  // Keep Admin localStorage cache updated with latest merged view
  useEffect(() => {
    if (authReady && isAuthorized && transactions.length > 0) {
      writeCache(ADMIN_CACHE_KEYS.transactions, transactions.slice(0, 200));
    }
  }, [authReady, isAuthorized, transactions]);

  // Reusable role verification helper (also called after email verification reload)
  const verifyAdminUser = async (u: User | null) => {
    setUser(u);
    if (!u || !u.emailVerified) {
      setIsAuthorized(false);
      setAuthReady(true);
      return;
    }

    if (u.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      setIsAuthorized(true);
      setAuthReady(true);
      void ensureAdminProfile(u.uid, u.email, u.displayName || 'মালিক', 'OWNER').catch(() => {});
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'admins', u.uid));
      setIsAuthorized(snap.exists() && snap.data().active !== false);
    } catch {
      try {
        const cached = await getDocFromCache(doc(db, 'admins', u.uid));
        setIsAuthorized(cached.exists() && cached.data().active !== false);
      } catch {
        setIsAuthorized(false);
      }
    } finally {
      setAuthReady(true);
    }
  };

  // Auth & Role Verification Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      void verifyAdminUser(u);
    });
    return () => unsub();
  }, []);

  // Redirect authenticated admin away from /admin or /admin/login to their last visited page
  useEffect(() => {
    if (!authReady) return;
    if (isAuthorized && (pathname === '/admin' || pathname === '/admin/' || pathname === '/admin/login')) {
      navigate(getLastAdminRoute(), true);
    } else if (!isAuthorized && pathname !== '/admin/login') {
      navigate('/admin/login', true);
    }
  }, [authReady, isAuthorized, pathname, navigate]);

  // Persist Admin mode and last visited Admin sub-page so reopening the app lands right back here
  useEffect(() => {
    if (!authReady) return;
    setDeviceMode('ADMIN');
    if (isAuthorized && pathname.startsWith('/admin/') && pathname !== '/admin/login') {
      setLastAdminRoute(pathname);
    }
  }, [authReady, isAuthorized, pathname]);

  // Admin-only notification permission & tap-to-open listener (NEVER runs in Customer View)
  useEffect(() => {
    if (!authReady || !isAuthorized) return;
    let active = true;
    void getAdminNotificationPermission().then((p) => {
      if (!active) return;
      setNotifPerm(p);
      if (p === 'prompt') {
        void requestAdminNotificationPermission().then((next) => {
          if (active) setNotifPerm(next);
        });
      }
    });
    const unbind = bindAdminNotificationTap((route) => {
      navigate(route);
    });
    return () => {
      active = false;
      unbind();
    };
  }, [authReady, isAuthorized, navigate]);

  // Listen for live LAN configuration updates from Settings
  useEffect(() => {
    const onCfg = () => setLanConfig(getLanConfig());
    window.addEventListener(LAN_CONFIG_CHANGED_EVENT, onCfg);
    return () => window.removeEventListener(LAN_CONFIG_CHANGED_EVENT, onCfg);
  }, []);

  // Triggerable auto-backup from Local LAN Hub -> Firebase Firestore
  const triggerLanBackup = useCallback(
    async (manual = false) => {
      if (!user || !isAuthorized) return;
      if (!lanConfig.enabled || !lanConfig.hubUrl || !lanConfig.pairingKey) return;
      if (backupInFlightRef.current) return;
      backupInFlightRef.current = true;
      try {
        const res = await runAutoBackupToFirestore(lanConfig, user.uid, user.email || '');
        if (res.pendingBackupCount >= 0) {
          setLanPendingBackupCount(res.pendingBackupCount);
        }
        if (manual) {
          if (res.error === 'INVALID_HUB_KEY') {
            showToast('লোকাল LAN পেয়ারিং কোড (Key) সঠিক নয়।', 'error');
          } else if (res.skipped) {
            showToast('ইন্টারনেট বা লোকাল হাব সংযোগ পাওয়া যায়নি। সংযোগ এলে অটো ব্যাকআপ হবে।', 'error');
          } else if (res.synced > 0 || res.deleted > 0) {
            showToast(`ক্লাউডে ব্যাকআপ সম্পন্ন: ${toBnDigits(res.synced + res.deleted)}টি লেনদেন।`);
          } else if (res.failed > 0) {
            showToast(`কিছু লেনদেন ব্যাকআপ হয়নি (${toBnDigits(res.failed)}টি), পরে আবার চেষ্টা হবে।`, 'error');
          } else {
            showToast('সব লেনদেন ইতিমধ্যেই ক্লাউডে ব্যাকআপ করা আছে।');
          }
        }
      } finally {
        backupInFlightRef.current = false;
      }
    },
    [user, isAuthorized, lanConfig, showToast]
  );

  // Real-time Local Wi-Fi Router (LAN) SSE subscription for Admin
  useEffect(() => {
    if (!authReady || !isAuthorized || !user || !lanConfig.enabled || !lanConfig.hubUrl) {
      setLanConnected(false);
      setLanLatencyMs(null);
      setLanPendingBackupCount(0);
      setLanTxMap({});
      setLanDeletedIds([]);
      return;
    }

    const measureLatency = () => {
      void checkLanHealth(lanConfig).then((res) => {
        setLanConnected(res.ok);
        setLanLatencyMs(res.ok ? res.latencyMs : null);
        if (typeof res.pendingBackupCount === 'number') {
          setLanPendingBackupCount(res.pendingBackupCount);
        }
      });
    };
    measureLatency();
    const healthTimer = window.setInterval(measureLatency, 25000);

    const unsubLan = subscribeLanEvents(lanConfig, {
      isAdmin: true,
      onConnectionChange: setLanConnected,
      onState: (state) => {
        setLanPendingBackupCount(state.pendingBackupCount || 0);
        if (Array.isArray(state.transactions)) {
          const nextMap: Record<string, TransactionRecord> = {};
          state.transactions.forEach((raw) => {
            nextMap[raw.transactionId] = lanTxToRecord(raw);
          });
          setLanTxMap(nextMap);
          notifyNewPending(Object.values(nextMap));
        }
      },
      onTransaction: (ev) => {
        if (ev.action === 'DELETE' && ev.transactionId) {
          setLanDeletedIds((prev) =>
            prev.includes(ev.transactionId!) ? prev : [...prev, ev.transactionId!]
          );
          setLanTxMap((prev) => {
            const copy = { ...prev };
            delete copy[ev.transactionId!];
            return copy;
          });
          return;
        }
        if (ev.transaction) {
          const rec = lanTxToRecord(ev.transaction);
          setLanDeletedIds((prev) => prev.filter((id) => id !== rec.transactionId));
          setLanTxMap((prev) => ({ ...prev, [rec.transactionId]: rec }));
          if (ev.action === 'CREATE') {
            notifyNewPending([rec]);
          }
        }
      },
    });

    const backupTimer = window.setInterval(() => {
      void triggerLanBackup(false);
    }, 15000);
    const onOnline = () => void triggerLanBackup(false);
    const onDirty = () => {
      window.setTimeout(() => void triggerLanBackup(false), 600);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener(LAN_DIRTY_EVENT, onDirty);
    void triggerLanBackup(false);

    return () => {
      window.clearInterval(healthTimer);
      window.clearInterval(backupTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(LAN_DIRTY_EVENT, onDirty);
      unsubLan();
    };
  }, [authReady, isAuthorized, user, lanConfig, notifyNewPending, triggerLanBackup]);

  // Mirror latest catalog snapshot into Local LAN Hub (debounced 2s)
  useEffect(() => {
    if (!authReady || !isAuthorized || !lanConfig.enabled || !lanConfig.hubUrl || !lanConfig.pairingKey) {
      return;
    }
    if (services.length === 0 && cashOutSettings.length === 0) return;

    const timer = window.setTimeout(() => {
      void lanSyncCatalog(lanConfig, {
        settings: settings ? (sanitizeForJson(settings) as Omit<AppSettings, 'updatedAt'>) : null,
        services: sanitizeForJson(services) as Array<Omit<ServiceProvider, 'updatedAt'>>,
        serviceTypes: sanitizeForJson(serviceTypes) as Array<Omit<ServiceType, 'updatedAt'>>,
        cashOutSettings: sanitizeForJson(cashOutSettings) as Array<Omit<CashOutSetting, 'updatedAt'>>,
        qrCodes: sanitizeForJson(qrCodes) as Array<Omit<StaticQRCode, 'updatedAt'>>,
        banners: sanitizeForJson(banners) as Array<Omit<PromotionalBanner, 'updatedAt'>>,
        announcements: sanitizeForJson(announcements) as Array<Omit<Announcement, 'updatedAt'>>,
        messages: sanitizeForJson(messages) as Array<Omit<CustomerMessage, 'updatedAt'>>,
      });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    isAuthorized,
    lanConfig,
    settings,
    services,
    serviceTypes,
    cashOutSettings,
    qrCodes,
    banners,
    announcements,
    messages,
  ]);

  // Real-time Firestore listeners (only after auth & role confirmed!)
  useEffect(() => {
    if (!authReady || !isAuthorized || !user) return;
    const unsubs = [
      subscribeAppSettings(setSettings),
      subscribeServices(setServices),
      subscribeServiceTypes(setServiceTypes),
      subscribeCashOutSettings(setCashOutSettings),
      subscribeQRCodes(setQrCodes),
      subscribeBanners(setBanners),
      subscribeAnnouncements(setAnnouncements),
      subscribeCustomerMessages(setMessages),
      subscribeAuditLogs(setAuditLogs),
      subscribeAdmins(setAdmins),
      subscribeTransactions((items) => {
        setFsTransactions(items);
        notifyNewPending(items);
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authReady, isAuthorized, user, notifyNewPending]);

  const pendingCount = useMemo(
    () =>
      transactions.filter(
        (tx) => !(TERMINAL_STATUSES as readonly string[]).includes(tx.status)
      ).length,
    [transactions]
  );

  const handleSignOut = async () => {
    clearAdminCache();
    await nativeGoogleSignOut();
    await signOut(auth);
    setFsTransactions([]);
    setLanTxMap({});
    setLanDeletedIds([]);
    setAuditLogs([]);
    setAdmins([]);
    firstSnapshotDone.current = false;
    knownPendingIds.current.clear();
    navigate('/admin/login', true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f3f7f4] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-700 rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-emerald-900">অ্যাডমিন প্যানেল লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await verifyAdminUser(auth.currentUser);
  };

  if (!user || !isAuthorized) {
    return (
      <>
        <AdminLogin
          unverifiedEmail={user && !user.emailVerified ? user.email : null}
          unauthorizedEmail={user && user.emailVerified && !isAuthorized ? user.email : null}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={user ? () => void handleSignOut() : undefined}
          onBackToModeSelect={() => {
            if (onResetMode) onResetMode();
            else {
              setDeviceMode('UNSET');
              navigate('/', true);
            }
          }}
        />
        <OfflineBanner />
      </>
    );
  }

  const adminUid = user.uid;
  const adminEmail = user.email || '';

  const renderPage = () => {
    switch (pathname) {
      case '/admin/requests':
        return (
          <RequestsView
            transactions={transactions}
            onSelectTx={setSelectedTx}
            onToast={showToast}
          />
        );
      case '/admin/transactions':
        return (
          <TransactionsView
            transactions={transactions}
            services={services}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onSelectTx={setSelectedTx}
            onToast={showToast}
          />
        );
      case '/admin/services':
        return (
          <ServicesView
            services={services}
            serviceTypes={serviceTypes}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
          />
        );
      case '/admin/cashout-settings':
        return (
          <CashOutSettingsView
            settings={cashOutSettings}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
          />
        );
      case '/admin/qr-management':
        return (
          <QRManagementView
            qrCodes={qrCodes}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
          />
        );
      case '/admin/promotions':
        return (
          <PromotionsView
            banners={banners}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
          />
        );
      case '/admin/announcements':
        return (
          <AnnouncementsView
            announcements={announcements}
            messages={messages}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
          />
        );
      case '/admin/reports':
        return <ReportsView transactions={transactions} onToast={showToast} />;
      case '/admin/settings':
        return (
          <SettingsView
            settings={settings}
            auditLogs={auditLogs}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={showToast}
            lanConnected={lanConnected}
            lanLatencyMs={lanLatencyMs}
            lanPendingBackupCount={lanPendingBackupCount}
            onTriggerLanBackup={() => triggerLanBackup(true)}
          />
        );
      case '/admin/profile':
        return (
          <ProfileView
            userEmail={adminEmail}
            displayName={user.displayName || 'মালিক'}
            admins={admins}
            onSignOut={() => void handleSignOut()}
          />
        );
      default:
        return (
          <DashboardView
            transactions={transactions}
            hasServices={services.length > 0}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onSelectTx={setSelectedTx}
            onNavigate={(p) => navigate(p)}
            onToast={showToast}
          />
        );
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.path === pathname) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#f3f7f4] flex text-[#0f1f18]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Bengali Admin Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[270px] bg-[#022c22] text-emerald-50 flex flex-col shrink-0 transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_ASSETS.logo}
              alt={DEFAULT_BUSINESS_NAME}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white truncate">
                {settings?.businessName || DEFAULT_BUSINESS_NAME}
              </p>
              <p className="text-[11px] text-emerald-200 truncate">অ্যাডমিন প্যানেল</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
            aria-label="মেনু বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.path === '/admin/requests' && pendingCount > 0 && (
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-400 text-emerald-950 tabular-nums">
                    {toBnDigits(pendingCount)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (onResetMode) onResetMode();
              else {
                setDeviceMode('UNSET');
                navigate('/', true);
              }
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800/70 hover:bg-emerald-700 text-emerald-50 text-xs font-bold transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
            মোড নির্বাচনে ফিরুন
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-rose-600/80 text-white text-xs font-bold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Main Admin Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden p-2 rounded-xl hover:bg-slate-100 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#0f1f18] truncate">
                {activeNav.label}
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                {settings?.appName || DEFAULT_APP_NAME} · মালিকানাধীন ব্যবস্থাপনা প্যানেল
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lanConfig.enabled && lanConfig.hubUrl && (
              <button
                type="button"
                onClick={() => navigate('/admin/settings')}
                title="লোকাল ওয়াইফাই (LAN) ও ক্লাউড ব্যাকআপ স্ট্যাটাস"
                className={`hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  lanConnected
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                {lanConnected ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-rose-600" />
                )}
                <span>
                  {lanConnected
                    ? lanLatencyMs
                      ? `LAN · ${toBnDigits(lanLatencyMs)} ms`
                      : 'LAN যুক্ত'
                    : 'LAN অফলাইন'}
                </span>
                {lanPendingBackupCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[11px] tabular-nums">
                    ব্যাকআপ {toBnDigits(lanPendingBackupCount)}
                  </span>
                )}
              </button>
            )}
            {notifPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={async () => {
                  const next = await requestAdminNotificationPermission();
                  setNotifPerm(next);
                  if (next === 'granted') {
                    showToast('অ্যাডমিন নোটিফিকেশন চালু আছে।');
                  } else if (next === 'denied') {
                    showToast(
                      'ফোনের Settings → Apps → রুবাইয়া সেবা → Notifications থেকে অনুমতি চালু করুন।',
                      'error'
                    );
                  }
                }}
                aria-label="নোটিফিকেশন সেটিংস"
                title={notifPerm === 'granted' ? 'নোটিফিকেশন চালু আছে' : 'নোটিফিকেশন চালু করুন'}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  notifPerm === 'granted'
                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                }`}
              >
                {notifPerm === 'granted' ? (
                  <Bell className="w-4 h-4" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/admin/requests')}
              className={`h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                pendingCount > 0
                  ? 'bg-amber-100 text-amber-950 border border-amber-300'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <BellRing className="w-4 h-4" />
              অপেক্ষমাণ: <span className="tabular-nums">{toBnDigits(pendingCount)}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {selectedTx && (
        <TransactionActionModal
          tx={selectedTx}
          adminUid={adminUid}
          adminEmail={adminEmail}
          onClose={() => setSelectedTx(null)}
          onToast={showToast}
        />
      )}

      <Toast toast={toast} />
      <OfflineBanner />
    </div>
  );
};
