import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Maximize2, Minimize2, Megaphone, Smartphone, Wallet } from 'lucide-react';
import { OfflineBanner } from '../components/OfflineBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useWakeLock } from '../hooks/useWakeLock';
import { formatBdtBn } from '../lib/bn';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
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

export const CustomerKioskApp: React.FC = () => {
  // Keep dedicated counter Android phone awake whenever supported
  useWakeLock(true);

  const [sessionToken] = useState<string>(() => getOrCreateSessionToken());
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [services, setServices] = useState<ServiceProvider[]>([]);
  const [cashOutSettings, setCashOutSettings] = useState<CashOutSetting[]>([]);
  const [qrCodes, setQrCodes] = useState<StaticQRCode[]>([]);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [messages, setMessages] = useState<CustomerMessage[]>([]);
  const [kioskStatus, setKioskStatus] = useState<ActiveKioskStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [selectedService, setSelectedService] = useState<ServiceProvider | null>(null);
  const [selectedCashOut, setSelectedCashOut] = useState<CashOutSetting | null>(null);
  const [dismissedTxId, setDismissedTxId] = useState<string>(() => {
    try {
      return localStorage.getItem(DISMISSED_TX_KEY) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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
      subscribeActiveKioskStatus(setKioskStatus, safeErr),
    ];

    return () => unsubs.forEach((u) => u());
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may disallow fullscreen
    }
  };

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

  // Determine whether to show the dedicated Processing / Success / Rejected screen
  const showStatusScreen =
    kioskStatus &&
    kioskStatus.status !== 'IDLE' &&
    kioskStatus.transactionId !== '' &&
    (kioskStatus.lockActive || kioskStatus.transactionId !== dismissedTxId);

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

          <div className="flex items-center gap-2 shrink-0">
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
          </div>
        </div>
      </header>

      {/* Main Kiosk Body */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-7 pb-16">
        {/* Promotional Banner Slider */}
        <BannerSlider
          banners={banners}
          defaultDurationSec={settings?.bannerDefaultDurationSec || 5}
        />

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-32 rounded-3xl bg-white border border-emerald-900/5 animate-pulse"
              />
            ))}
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
              <section aria-labelledby="mfs-heading" className="space-y-3.5">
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
              <section aria-labelledby="recharge-heading" className="space-y-3.5">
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
              <section aria-labelledby="cashout-heading" className="space-y-3.5">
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
                      স্ট্যাটিক QR স্ক্যান করে পেমেন্ট করুন ও নগদ টাকা গ্রহণ করুন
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
              <section aria-labelledby="other-heading" className="space-y-3.5">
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

      <OfflineBanner />
    </div>
  );
};
