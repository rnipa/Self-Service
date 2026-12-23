import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, ChevronDown, Lock, Maximize2, Minimize2, Megaphone, MonitorPlay, Smartphone, Volume2, VolumeX, Wallet } from 'lucide-react';
import { KioskUnlockModal } from '../components/KioskUnlockModal';
import { OfflineBanner } from '../components/OfflineBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useWakeLock } from '../hooks/useWakeLock';
import { formatBdtBn, toDate } from '../lib/bn';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
import { CACHE_KEYS, readCache, writeCache } from '../lib/cache';
import { setKioskModeLocked } from '../lib/kioskLock';
import {
  cacheAllBgMusicTracks,
  setBgMusicDucked,
  startBgMusic,
  stopBgMusic,
  unlockBgMusicAudio,
} from '../lib/ambientMusic';
import {
  setVoiceActivityListener,
  speakBn,
  stopVoice,
  syncCachedVoicePackFromServer,
  syncVoiceSettingsFromAdmin,
  useVoiceEnabled,
} from '../lib/voiceGuide';
import {
  getLanConfig,
  LAN_CONFIG_CHANGED_EVENT,
  lanKioskStatusToActive,
  subscribeLanEvents,
} from '../lib/lanSync';
import {
  subscribeActiveKioskStatus,
  subscribeAnnouncements,
  subscribeAppSettings,
  subscribeBanners,
  subscribeCashOutSettings,
  subscribeCustomerMessages,
  subscribeQRCodes,
  subscribeServices,
} from '../lib/db';
import type {
  ActiveKioskStatus,
  Announcement,
  AppSettings,
  CashOutSetting,
  CustomerMessage,
  PromotionalBanner,
  ServiceProvider,
  StaticQRCode,
} from '../lib/types';
import { BannerSlider } from './BannerSlider';
import { CashOutFlowModal } from './CashOutFlowModal';
import { FullScreenAdOverlay } from './FullScreenAdOverlay';
import { FunLoadingCartoon } from './FunLoadingCartoon';
import { KioskStatusScreen } from './KioskStatusScreen';
import { ServiceFlowModal } from './ServiceFlowModal';

const SESSION_KEY = 'rubaiya_kiosk_session_token';
const DISMISSED_TX_KEY = 'rubaiya_kiosk_dismissed_tx';

function getOrCreateSessionToken(): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const token = `kiosk-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;
    localStorage.setItem(SESSION_KEY, token);
    return token;
  } catch {
    return `kiosk-${Date.now()}`;
  }
}

interface CustomerKioskAppProps {
  onExitKiosk?: () => void;
}

export const CustomerKioskApp: React.FC<CustomerKioskAppProps> = ({ onExitKiosk }) => {
  // Keep dedicated counter Android phone awake whenever supported
  useWakeLock(true);

  const [sessionToken] = useState<string>(() => getOrCreateSessionToken());
  const [settings, setSettings] = useState<AppSettings | null>(() =>
    readCache<AppSettings>(CACHE_KEYS.settings)
  );
  const [services, setServices] = useState<ServiceProvider[]>(
    () => readCache<ServiceProvider[]>(CACHE_KEYS.services) || []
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
  const [kioskStatus, setKioskStatus] = useState<ActiveKioskStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(() => {
    const cachedServices = readCache<ServiceProvider[]>(CACHE_KEYS.services);
    const cachedCashOut = readCache<CashOutSetting[]>(CACHE_KEYS.cashOutSettings);
    return !(
      (cachedServices && cachedServices.length > 0) ||
      (cachedCashOut && cachedCashOut.length > 0)
    );
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [selectedService, setSelectedService] = useState<ServiceProvider | null>(null);
  const [selectedCashOut, setSelectedCashOut] = useState<CashOutSetting | null>(null);
  const [showFullScreenAd, setShowFullScreenAd] = useState(true);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('section-mfs');
  const [voiceEnabled, toggleVoice] = useVoiceEnabled();
  const lastAnnouncedStatusRef = useRef('');
  const lastAdminVoiceEnabledRef = useRef<boolean | undefined>(undefined);
  const lastAdminVoiceGenderRef = useRef<'FEMALE' | 'MALE' | undefined>(undefined);
  const announcementChunkIdxRef = useRef(0);
  const [dismissedTxId, setDismissedTxId] = useState<string>(() => {
    try {
      return localStorage.getItem(DISMISSED_TX_KEY) || '';
    } catch {
      return '';
    }
  });

  // Persist device kiosk lock so reload/reopen stays inside Customer View until unlocked with password
  useEffect(() => {
    setKioskModeLocked(true);
  }, []);

  // Warm offline local audio cache (4 bundled music MP3s + any already-cached server AI voice clips)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void cacheAllBgMusicTracks();
      void syncCachedVoicePackFromServer();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  const handleUnlockedExit = useCallback(async () => {
    setKioskModeLocked(false);
    setShowUnlockModal(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
    if (onExitKiosk) {
      onExitKiosk();
    }
  }, [onExitKiosk]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const lanConnectedRef = useRef(false);
  const [lanConfig, setLanConfig] = useState(() => getLanConfig());

  useEffect(() => {
    const onLanCfg = () => setLanConfig(getLanConfig());
    window.addEventListener(LAN_CONFIG_CHANGED_EVENT, onLanCfg);
    return () => window.removeEventListener(LAN_CONFIG_CHANGED_EVENT, onLanCfg);
  }, []);

  // Local Wi-Fi router (LAN) real-time SSE stream for < 10ms zero-internet sync
  useEffect(() => {
    if (!lanConfig.enabled || !lanConfig.hubUrl) {
      lanConnectedRef.current = false;
      return;
    }
    const unsub = subscribeLanEvents(lanConfig, {
      isAdmin: false,
      onConnectionChange: (connected) => {
        lanConnectedRef.current = connected;
      },
      onState: (state) => {
        setKioskStatus(lanKioskStatusToActive(state.kioskStatus));
        const cat = state.catalog;
        if (cat) {
          if (cat.settings) {
            setSettings(cat.settings as AppSettings);
            writeCache(CACHE_KEYS.settings, cat.settings);
          }
          if (Array.isArray(cat.services) && cat.services.length > 0) {
            setServices(cat.services as ServiceProvider[]);
            writeCache(CACHE_KEYS.services, cat.services);
            setLoading(false);
          }
          if (Array.isArray(cat.cashOutSettings) && cat.cashOutSettings.length > 0) {
            setCashOutSettings(cat.cashOutSettings as CashOutSetting[]);
            writeCache(CACHE_KEYS.cashOutSettings, cat.cashOutSettings);
            setLoading(false);
          }
          if (Array.isArray(cat.qrCodes) && cat.qrCodes.length > 0) {
            setQrCodes(cat.qrCodes as StaticQRCode[]);
            writeCache(CACHE_KEYS.qrCodes, cat.qrCodes);
          }
          if (Array.isArray(cat.banners) && cat.banners.length > 0) {
            setBanners(cat.banners as PromotionalBanner[]);
            writeCache(CACHE_KEYS.banners, cat.banners);
          }
          if (Array.isArray(cat.announcements)) {
            setAnnouncements(cat.announcements as Announcement[]);
            writeCache(CACHE_KEYS.announcements, cat.announcements);
          }
          if (Array.isArray(cat.messages)) {
            setMessages(cat.messages as CustomerMessage[]);
            writeCache(CACHE_KEYS.messages, cat.messages);
          }
        }
      },
    });
    return () => {
      lanConnectedRef.current = false;
      unsub();
    };
  }, [lanConfig]);

  useEffect(() => {
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 2) setLoading(false);
    };
    const safeErr = () => setLoading(false);

    const unsubs = [
      subscribeAppSettings((d) => { setSettings(d); markLoaded(); }, safeErr),
      subscribeServices((d) => { setServices(d); markLoaded(); }, safeErr),
      subscribeCashOutSettings(setCashOutSettings, safeErr),
      subscribeQRCodes(setQrCodes, safeErr),
      subscribeBanners(setBanners, safeErr),
      subscribeAnnouncements(setAnnouncements, safeErr),
      subscribeCustomerMessages(setMessages, safeErr),
      subscribeActiveKioskStatus((s) => {
        // When live LAN Hub SSE is connected, prioritize instant LAN state over slower cloud state
        if (!lanConnectedRef.current) {
          setKioskStatus(s);
        }
      }, safeErr),
    ];

    return () => unsubs.forEach((u) => u());
  }, []);

  // Warm browser/WebView image cache for instant banner transitions and QR display
  useEffect(() => {
    const urls = new Set<string>();
    banners.forEach((b) => {
      if (b.active && b.imageUrl) urls.add(b.imageUrl);
    });
    qrCodes.forEach((q) => {
      if (q.active && q.qrImageUrl) urls.add(q.qrImageUrl);
    });
    services.forEach((s) => {
      if (s.active && s.logoUrl) urls.add(s.logoUrl);
    });
    urls.forEach((url) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    });
  }, [banners, qrCodes, services]);

  const enterFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser may disallow fullscreen
    }
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await enterFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may disallow fullscreen
    }
  };

  // Auto-hide Chrome address bar & unlock ambient audio on the very first customer interaction
  useEffect(() => {
    const onFirstGesture = () => {
      void enterFullscreen();
      unlockBgMusicAudio();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
    };
  }, [enterFullscreen]);

  const handleDismissTerminal = useCallback((txId: string) => {
    setDismissedTxId(txId);
    try {
      localStorage.setItem(DISMISSED_TX_KEY, txId);
    } catch {
      // ignore
    }
  }, []);

  const handleSubmitted = useCallback(() => {
    setSelectedService(null);
    setSelectedCashOut(null);
    setDismissedTxId('');
    try {
      localStorage.removeItem(DISMISSED_TX_KEY);
    } catch {
      // ignore
    }
  }, []);

  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const mfsServices = useMemo(
    () => activeServices.filter((s) => s.category === 'MFS'),
    [activeServices]
  );
  const rechargeServices = useMemo(
    () => activeServices.filter((s) => s.category === 'RECHARGE'),
    [activeServices]
  );
  const otherServices = useMemo(
    () => activeServices.filter((s) => s.category === 'OTHER'),
    [activeServices]
  );
  const enabledCashOut = useMemo(
    () => cashOutSettings.filter((c) => c.enabled),
    [cashOutSettings]
  );
  const activeAnnouncements = useMemo(
    () => announcements.filter((a) => a.active).map((a) => a.textBn),
    [announcements]
  );

  // Prevent old completed receipts from blocking the Full-Screen Ad on a newly opened kiosk browser
  const isStaleTerminal = useMemo(() => {
    if (!kioskStatus || kioskStatus.lockActive) return false;
    const isTerminal =
      kioskStatus.status === 'SUCCESS' ||
      kioskStatus.status === 'REJECTED' ||
      kioskStatus.status === 'FAILED' ||
      kioskStatus.status === 'CANCELLED';
    if (!isTerminal) return false;
    const updated = toDate(kioskStatus.updatedAt);
    if (!updated) return false;
    return Date.now() - updated.getTime() > 60 * 1000;
  }, [kioskStatus]);

  // Determine whether to show the dedicated Processing / Success / Rejected screen
  const showStatusScreen = Boolean(
    kioskStatus &&
    kioskStatus.status !== 'IDLE' &&
    kioskStatus.transactionId !== '' &&
    (kioskStatus.lockActive ||
      (!isStaleTerminal && kioskStatus.transactionId !== dismissedTxId))
  );

  // Admin ON/OFF toggle for Full-Screen Ad screensaver (default ON)
  const isFullScreenAdEnabled = settings?.fullScreenAdEnabled !== false;
  const shouldShowFullScreenAd = isFullScreenAdEnabled && showFullScreenAd;

  // Show subtle scroll hint only when more services exist below the current viewport
  useEffect(() => {
    if (loading || shouldShowFullScreenAd || showStatusScreen || selectedService || selectedCashOut) {
      setShowScrollHint(false);
      return;
    }

    const updateHint = () => {
      const hasOverflow = document.documentElement.scrollHeight > window.innerHeight + 80;
      const nearTop = window.scrollY < 90;
      setShowScrollHint(hasOverflow && nearTop);
    };

    const rafId = window.requestAnimationFrame(updateHint);
    const timerId = window.setTimeout(updateHint, 450);
    window.addEventListener('scroll', updateHint, { passive: true });
    window.addEventListener('resize', updateHint, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('scroll', updateHint);
      window.removeEventListener('resize', updateHint);
    };
  }, [loading, shouldShowFullScreenAd, showStatusScreen, selectedService, selectedCashOut, activeServices.length, enabledCashOut.length]);

  // Keep the compact top category bar synced with whichever section is in view
  useEffect(() => {
    if (loading || shouldShowFullScreenAd || showStatusScreen) return;
    const ids = ['section-mfs', 'section-recharge', 'section-cashout', 'section-other'];

    const onScroll = () => {
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 160) {
          current = id;
        }
      }
      setActiveSectionId((prev) => (prev === current ? prev : current));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [loading, shouldShowFullScreenAd, showStatusScreen, mfsServices.length, rechargeServices.length, enabledCashOut.length, otherServices.length]);

  // Automatic inactivity return to Full-Screen Ad (default: 5 minutes).
  // NEVER interrupts an active transaction/processing/success/rejected screen.
  const idleTimeoutMs = Math.max(1, Math.min(60, settings?.idleAdTimeoutMinutes ?? 5)) * 60 * 1000;

  useEffect(() => {
    if (!isFullScreenAdEnabled || shouldShowFullScreenAd || showStatusScreen) return;

    let lastX = -1;
    let lastY = -1;

    const triggerAd = () => {
      setSelectedService(null);
      setSelectedCashOut(null);
      setShowFullScreenAd(true);
    };

    let timer = window.setTimeout(triggerAd, idleTimeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(triggerAd, idleTimeoutMs);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (lastX < 0 || lastY < 0) {
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }
      if (Math.abs(e.clientX - lastX) > 10 || Math.abs(e.clientY - lastY) > 10) {
        lastX = e.clientX;
        lastY = e.clientY;
        resetTimer();
      }
    };

    const activeEvents = ['pointerdown', 'touchstart', 'keydown', 'input', 'wheel'] as const;
    activeEvents.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    window.addEventListener('scroll', resetTimer, { passive: true, capture: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    return () => {
      window.clearTimeout(timer);
      activeEvents.forEach((ev) => window.removeEventListener(ev, resetTimer));
      window.removeEventListener('scroll', resetTimer, { capture: true });
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [isFullScreenAdEnabled, shouldShowFullScreenAd, showStatusScreen, idleTimeoutMs]);

  // Sync Admin-selected Male/Female voice and master toggle into local kiosk cache
  useEffect(() => {
    if (!settings) return;
    if (
      settings.voiceGender &&
      settings.voiceGender !== lastAdminVoiceGenderRef.current
    ) {
      lastAdminVoiceGenderRef.current = settings.voiceGender;
      syncVoiceSettingsFromAdmin({ voiceGender: settings.voiceGender });
    }
    if (
      typeof settings.voiceEnabled === 'boolean' &&
      settings.voiceEnabled !== lastAdminVoiceEnabledRef.current
    ) {
      lastAdminVoiceEnabledRef.current = settings.voiceEnabled;
      syncVoiceSettingsFromAdmin({ voiceEnabled: settings.voiceEnabled });
    }
  }, [settings]);

  // Connect voice activity listener so background music ducks smoothly during speech
  useEffect(() => {
    setVoiceActivityListener((speaking) => {
      setBgMusicDucked(speaking);
    });
    return () => {
      setVoiceActivityListener(null);
      stopBgMusic();
    };
  }, []);

  // Sync Admin-controlled calm pharmacy background music (default OFF)
  const bgMusicEnabled = Boolean(settings?.bgMusicEnabled);
  const bgMusicTrack = settings?.bgMusicTrack || 'calm_chime';
  const bgMusicVolume = settings?.bgMusicVolume ?? 25;
  const bgMusicCustomUrl = settings?.bgMusicCustomUrl || '';

  useEffect(() => {
    if (!bgMusicEnabled) {
      stopBgMusic();
      return;
    }
    startBgMusic({
      track: bgMusicTrack,
      volumePercent: bgMusicVolume,
      customUrl: bgMusicCustomUrl,
    });
  }, [bgMusicEnabled, bgMusicTrack, bgMusicVolume, bgMusicCustomUrl]);

  // Announce kiosk transaction status transitions aloud once per status
  useEffect(() => {
    if (!showStatusScreen || !kioskStatus || !kioskStatus.transactionId) {
      lastAnnouncedStatusRef.current = '';
      return;
    }
    const key = `${kioskStatus.transactionId}:${kioskStatus.status}`;
    if (lastAnnouncedStatusRef.current === key) return;
    lastAnnouncedStatusRef.current = key;

    if (kioskStatus.status === 'PENDING') {
      speakBn('আপনার অনুরোধটি গ্রহণ করা হয়েছে। অনুগ্রহ করে অপেক্ষা করুন।');
    } else if (kioskStatus.status === 'CASH_RECEIVED') {
      speakBn(
        'নগদ টাকা গ্রহণ করা হয়েছে। আপনার লেনদেনটি প্রক্রিয়াধীন আছে, অনুগ্রহ করে একটু অপেক্ষা করুন।'
      );
    } else if (kioskStatus.status === 'PROCESSING') {
      speakBn('আপনার লেনদেনটি প্রক্রিয়াধীন আছে। অনুগ্রহ করে একটু অপেক্ষা করুন।');
    } else if (kioskStatus.status === 'SUCCESS') {
      speakBn(
        'অভিনন্দন! আপনার লেনদেনটি সফলভাবে সম্পন্ন হয়েছে। রুবাইয়া ফার্মেসির সাথে থাকার জন্য ধন্যবাদ।'
      );
    } else if (kioskStatus.status === 'REJECTED') {
      speakBn('দুঃখিত, আপনার লেনদেনটি বাতিল করা হয়েছে। অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন।');
    } else if (kioskStatus.status === 'FAILED') {
      speakBn('দুঃখিত, আপনার লেনদেনটি ব্যর্থ হয়েছে। অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন।');
    } else if (kioskStatus.status === 'CANCELLED') {
      speakBn('আপনার লেনদেনটি বাতিল করা হয়েছে।');
    }
  }, [showStatusScreen, kioskStatus]);

  // Automatically read the running Bengali ticker announcement aloud ONLY during Full-Screen Ad mode
  const adAnnouncementVoiceEnabled = settings?.adAnnouncementVoiceEnabled !== false;
  const adAnnouncementIntervalMs =
    Math.max(1, Math.min(60, Number(settings?.adAnnouncementIntervalMinutes) || 5)) * 60 * 1000;
  const joinedAnnouncementsKey = activeAnnouncements.join('||');

  useEffect(() => {
    if (
      loading ||
      !shouldShowFullScreenAd ||
      !adAnnouncementVoiceEnabled ||
      !voiceEnabled ||
      showStatusScreen ||
      showUnlockModal ||
      selectedService ||
      selectedCashOut
    ) {
      return;
    }

    const rawList =
      activeAnnouncements.length > 0
        ? activeAnnouncements
        : [
            'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম। বিকাশ, নগদ, রকেট, মোবাইল রিচার্জ ও ক্যাশ আউট সেবা নিতে স্ক্রিনে ট্যাপ করুন।',
          ];

    // Group announcements into sentence-safe chunks <= 320 chars so natural TTS reads everything cleanly
    const chunks: string[] = [];
    let current = '';
    for (const line of rawList) {
      const cleanLine = line.trim();
      if (!cleanLine) continue;
      const normalized = /[।!?]$/.test(cleanLine) ? cleanLine : `${cleanLine}।`;
      const candidate = current ? `${current} ${normalized}` : normalized;
      if (candidate.length <= 320) {
        current = candidate;
      } else {
        if (current) chunks.push(current);
        current = normalized.slice(0, 320);
      }
    }
    if (current) chunks.push(current);
    if (chunks.length === 0) return;

    const speakNextChunk = () => {
      const idx = announcementChunkIdxRef.current % chunks.length;
      announcementChunkIdxRef.current = (idx + 1) % chunks.length;
      speakBn(chunks[idx]);
    };

    // Wait briefly when Ad mode appears, then repeat every configured interval (5/10/15 min)
    const initialTimer = window.setTimeout(speakNextChunk, 5000);
    const repeatTimer = window.setInterval(speakNextChunk, adAnnouncementIntervalMs);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(repeatTimer);
    };
  }, [
    loading,
    shouldShowFullScreenAd,
    adAnnouncementVoiceEnabled,
    voiceEnabled,
    adAnnouncementIntervalMs,
    joinedAnnouncementsKey,
    showStatusScreen,
    showUnlockModal,
    selectedService,
    selectedCashOut,
  ]);

  if (showStatusScreen && kioskStatus) {
    return (
      <>
        <KioskStatusScreen
          status={kioskStatus}
          messages={messages}
          autoReturnSeconds={settings?.autoReturnSeconds || 8}
          onDismissTerminal={handleDismissTerminal}
        />
        <OfflineBanner />
      </>
    );
  }

  const businessName = settings?.businessName || DEFAULT_BUSINESS_NAME;
  const appName = settings?.appName || DEFAULT_APP_NAME;
  const tickerText =
    activeAnnouncements.length > 0
      ? activeAnnouncements.join('   •   ')
      : 'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম! লেনদেনের আগে মোবাইল নম্বরটি ভালোভাবে যাচাই করে নিন।';

  if (shouldShowFullScreenAd) {
    return (
      <>
        <FullScreenAdOverlay
          banners={banners}
          businessName={businessName}
          appName={appName}
          defaultDurationSec={settings?.bannerDefaultDurationSec || 5}
          announcements={activeAnnouncements}
          onStart={() => {
            void enterFullscreen();
            setShowFullScreenAd(false);
            speakBn('রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম। প্রয়োজনীয় সেবাটি নির্বাচন করুন।');
          }}
          onRequestUnlock={() => {
            stopVoice();
            setShowUnlockModal(true);
          }}
        />
        {showUnlockModal && (
          <KioskUnlockModal
            pinHash={settings?.kioskExitPinHash}
            onUnlocked={() => void handleUnlockedExit()}
            onCancel={() => setShowUnlockModal(false)}
          />
        )}
        <OfflineBanner />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f3f7f4] text-[#0f1f18] flex flex-col">
      {/* Strictly Customer-Only Header: Zero Admin links, Zero Admin buttons */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-emerald-900/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={BRAND_ASSETS.logo}
              alt={businessName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-emerald-950 truncate leading-tight">
                {appName}
              </h1>
              <p className="text-xs text-emerald-700 font-medium truncate leading-tight">
                {businessName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={voiceEnabled ? 'ভয়েস নির্দেশনা বন্ধ করুন' : 'ভয়েস নির্দেশনা চালু করুন'}
              title={voiceEnabled ? 'ভয়েস নির্দেশনা চালু (বন্ধ করতে ট্যাপ করুন)' : 'ভয়েস নির্দেশনা বন্ধ (চালু করতে ট্যাপ করুন)'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                voiceEnabled
                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            {isFullScreenAdEnabled && (
              <button
                type="button"
                onClick={() => {
                  void enterFullscreen();
                  setSelectedService(null);
                  setSelectedCashOut(null);
                  setShowFullScreenAd(true);
                }}
                aria-label="ফুল-স্ক্রিন অ্যাড দেখুন"
                title="ফুল-স্ক্রিন অ্যাড দেখুন"
                className="w-10 h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 flex items-center justify-center transition-colors shrink-0"
              >
                <MonitorPlay className="w-4 h-4" />
              </button>
            )}
            <PWAInstallButton variant="light" />
            {typeof document !== 'undefined' && document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন চালু করুন'}
                className="w-10 h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 flex items-center justify-center transition-colors shrink-0"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowUnlockModal(true)}
              aria-label="কাস্টমার মোড আনলক করুন"
              title="পাসওয়ার্ড দিয়ে বের হন"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact Quick-Jump Category Bar (keeps all sections intact & visible) */}
        {!loading && (mfsServices.length > 0 || rechargeServices.length > 0 || enabledCashOut.length > 0) && (
          <nav
            aria-label="দ্রুত সেবা নির্বাচন"
            className="border-t border-emerald-900/8 bg-white/95"
          >
            <div className="max-w-5xl mx-auto px-3 sm:px-6 py-1.5 flex items-center gap-1.5 overflow-x-auto">
              {[
                mfsServices.length > 0
                  ? { id: 'section-mfs', label: 'টাকা পাঠান', icon: Wallet }
                  : null,
                rechargeServices.length > 0
                  ? { id: 'section-recharge', label: 'মোবাইল রিচার্জ', icon: Smartphone }
                  : null,
                enabledCashOut.length > 0
                  ? { id: 'section-cashout', label: 'টাকা বের করুন', icon: Banknote }
                  : null,
                otherServices.length > 0
                  ? { id: 'section-other', label: 'অন্যান্য', icon: MonitorPlay }
                  : null,
              ]
                .filter(Boolean)
                .map((item) => {
                  if (!item) return null;
                  const Icon = item.icon;
                  const isActive = activeSectionId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveSectionId(item.id);
                        const el = document.getElementById(item.id);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
                        isActive
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-emerald-50/90 hover:bg-emerald-100 text-emerald-950 border border-emerald-900/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </nav>
        )}
      </header>

      {/* Main Kiosk Body */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-7 pb-16">
        {/* Promotional Banner Slider */}
        <BannerSlider
          banners={banners}
          defaultDurationSec={settings?.bannerDefaultDurationSec || 5}
        />

        {loading ? (
          <div className="rounded-3xl bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-8 sm:p-10 text-center shadow-lg space-y-3">
            <FunLoadingCartoon sceneId="scooter-express" size="md" />
            <h2 className="text-xl sm:text-2xl font-extrabold">
              আপনার সেবাসমূহ উড়ে আসছে...
            </h2>
            <p className="text-sm text-emerald-100/90">
              এক সেকেন্ড অপেক্ষা করুন, মেনু সাজিয়ে নিচ্ছি।
            </p>
          </div>
        ) : activeServices.length === 0 && enabledCashOut.length === 0 ? (
          <div className="rounded-3xl bg-white border border-emerald-900/10 p-10 text-center shadow-xs">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
              <Wallet className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-emerald-950">
              সেবাসমূহ প্রস্তুত করা হচ্ছে
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              এই মুহূর্তে কোনো সক্রিয় সেবা পাওয়া যায়নি। প্রাথমিক সেবাগুলো সক্রিয় হলে এখানে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
            </p>
          </div>
        ) : (
          <>
            {/* Section 1: MFS Services */}
            {mfsServices.length > 0 && (
              <section id="section-mfs" aria-labelledby="mfs-heading" className="space-y-3.5 scroll-mt-28">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 id="mfs-heading" className="text-lg sm:text-xl font-bold text-emerald-950">
                      এমএফএস সেবা
                    </h2>
                    <p className="text-xs text-slate-500">টাকা পাঠানো (বিকাশ, নগদ, রকেট)</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {mfsServices.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedService(svc)}
                      className="group bg-white hover:bg-emerald-50/40 rounded-3xl p-4 sm:p-5 border border-emerald-900/8 hover:border-emerald-400 shadow-xs hover:shadow-md transition-all text-left flex flex-col items-center justify-center gap-3 active:scale-[0.98] min-h-[144px]"
                    >
                      <ProviderLogo
                        logoKey={svc.logoKey || svc.id}
                        logoUrl={svc.logoUrl}
                        nameBn={svc.nameBn}
                        brandColor={svc.brandColor}
                        size="xl"
                        className="group-hover:scale-105 transition-transform"
                      />
                      <div className="text-center">
                        <h3 className="text-base sm:text-lg font-bold text-[#0f1f18]">
                          {svc.nameBn}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{svc.serviceTypeLabelBn}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Section 2: Mobile Recharge */}
            {rechargeServices.length > 0 && (
              <section id="section-recharge" aria-labelledby="recharge-heading" className="space-y-3.5 scroll-mt-28">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h2
                      id="recharge-heading"
                      className="text-lg sm:text-xl font-bold text-emerald-950"
                    >
                      মোবাইল রিচার্জ
                    </h2>
                    <p className="text-xs text-slate-500">সকল অপারেটরে তাৎক্ষণিক রিচার্জ</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {rechargeServices.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedService(svc)}
                      className="group bg-white hover:bg-emerald-50/40 rounded-3xl p-4 sm:p-5 border border-emerald-900/8 hover:border-emerald-400 shadow-xs hover:shadow-md transition-all text-left flex flex-col items-center justify-center gap-3 active:scale-[0.98] min-h-[144px]"
                    >
                      <ProviderLogo
                        logoKey={svc.logoKey || svc.id}
                        logoUrl={svc.logoUrl}
                        nameBn={svc.nameBn}
                        brandColor={svc.brandColor}
                        size="xl"
                        className="group-hover:scale-105 transition-transform"
                      />
                      <div className="text-center">
                        <h3 className="text-base sm:text-lg font-bold text-[#0f1f18]">
                          {svc.nameBn}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{svc.serviceTypeLabelBn}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Section 3: Independent Cash Out Module */}
            {enabledCashOut.length > 0 && (
              <section id="section-cashout" aria-labelledby="cashout-heading" className="space-y-3.5 scroll-mt-28">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-900 text-white flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </div>
                  <div>
                    <h2
                      id="cashout-heading"
                      className="text-lg sm:text-xl font-bold text-emerald-950"
                    >
                      ক্যাশ আউট (QR পেমেন্ট)
                    </h2>
                    <p className="text-xs text-slate-500">
                      QR স্ক্যান করে পেমেন্ট করুন ও নগদ টাকা গ্রহণ করুন
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {enabledCashOut.map((cs) => (
                    <button
                      key={cs.providerId}
                      type="button"
                      onClick={() => setSelectedCashOut(cs)}
                      className="group bg-gradient-to-b from-white to-emerald-50/50 hover:to-emerald-100/60 rounded-3xl p-4 sm:p-5 border border-emerald-200/80 hover:border-emerald-500 shadow-xs hover:shadow-md transition-all text-left flex flex-col items-center justify-center gap-3 active:scale-[0.98] min-h-[148px]"
                    >
                      <ProviderLogo
                        logoKey={cs.providerId}
                        nameBn={cs.providerNameBn}
                        brandColor={cs.brandColor}
                        size="xl"
                        className="group-hover:scale-105 transition-transform"
                      />
                      <div className="text-center">
                        <h3 className="text-base sm:text-lg font-bold text-[#0f1f18]">
                          {cs.providerNameBn} ক্যাশ আউট
                        </h3>
                        <p className="text-xs text-emerald-800 font-medium mt-0.5 tabular-nums">
                          {formatBdtBn(cs.minAmount)} – {formatBdtBn(cs.maxAmount)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Dynamic Future Custom Services */}
            {otherServices.length > 0 && (
              <section id="section-other" aria-labelledby="other-heading" className="space-y-3.5 scroll-mt-28">
                <h2 id="other-heading" className="text-lg sm:text-xl font-bold text-emerald-950">
                  অন্যান্য ডিজিটাল সেবা
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {otherServices.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedService(svc)}
                      className="group bg-white hover:bg-emerald-50/40 rounded-3xl p-4 sm:p-5 border border-emerald-900/8 hover:border-emerald-400 shadow-xs hover:shadow-md transition-all text-left flex flex-col items-center justify-center gap-3 active:scale-[0.98] min-h-[144px]"
                    >
                      <ProviderLogo
                        logoKey={svc.logoKey || svc.id}
                        logoUrl={svc.logoUrl}
                        nameBn={svc.nameBn}
                        brandColor={svc.brandColor}
                        size="xl"
                        className="group-hover:scale-105 transition-transform"
                      />
                      <div className="text-center">
                        <h3 className="text-base sm:text-lg font-bold text-[#0f1f18]">
                          {svc.nameBn}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{svc.serviceTypeLabelBn}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Friendly Scroll-Down Hint (auto-hides once customer scrolls or if all services fit) */}
      {showScrollHint && (
        <div className="fixed bottom-14 left-0 right-0 z-20 flex justify-center pointer-events-none px-4">
          <button
            type="button"
            onClick={() =>
              window.scrollBy({ top: Math.round(window.innerHeight * 0.65), behavior: 'smooth' })
            }
            className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-900/95 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold shadow-lg border border-emerald-400/30 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <span>আরো সেবা দেখতে নিচে স্ক্রল করুন</span>
            <ChevronDown className="w-4 h-4 text-amber-300 animate-bounce-soft shrink-0" />
          </button>
        </div>
      )}

      {/* Bottom Running Bengali Announcement Bar */}
      <footer className="fixed bottom-0 left-0 right-0 z-20 bg-emerald-950 text-emerald-50 border-t border-emerald-800/80 h-11 flex items-center overflow-hidden">
        <div className="bg-emerald-800 h-full px-3 sm:px-4 flex items-center gap-1.5 shrink-0 z-10 shadow-md">
          <Megaphone className="w-4 h-4 text-emerald-200" />
          <span className="text-xs font-bold text-white whitespace-nowrap">ঘোষণা</span>
        </div>
        <div className="flex-1 overflow-hidden">
          <div className="animate-marquee text-sm font-medium whitespace-nowrap">
            <span className="pr-16">{tickerText}</span>
            <span className="pr-16">{tickerText}</span>
          </div>
        </div>
      </footer>

      {/* Active Transaction Flow Modals */}
      {selectedService && (
        <ServiceFlowModal
          provider={selectedService}
          sessionToken={sessionToken}
          onClose={() => setSelectedService(null)}
          onSubmitted={handleSubmitted}
        />
      )}

      {selectedCashOut && (
        <CashOutFlowModal
          setting={selectedCashOut}
          qrCode={qrCodes.find((q) => q.providerId === selectedCashOut.providerId)}
          sessionToken={sessionToken}
          onClose={() => setSelectedCashOut(null)}
          onSubmitted={handleSubmitted}
        />
      )}

      {showUnlockModal && (
        <KioskUnlockModal
          pinHash={settings?.kioskExitPinHash}
          onUnlocked={() => void handleUnlockedExit()}
          onCancel={() => setShowUnlockModal(false)}
        />
      )}

      <OfflineBanner />
    </div>
  );
};
