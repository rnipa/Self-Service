import React, { useState } from 'react';
import { signOut } from 'firebase/auth';
import { ArrowRight, Lock, RefreshCw, ShieldCheck, Smartphone, Store, Wifi, X } from 'lucide-react';
import { toBnDigits } from '../lib/bn';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
import { clearAdminCache } from '../lib/cache';
import { auth } from '../lib/firebase';
import { setDeviceMode, setKioskModeLocked } from '../lib/kioskLock';
import {
  checkLanHealth,
  getLanConfig,
  saveLanConfig,
  type LanHealthResult,
} from '../lib/lanSync';
import { nativeGoogleSignOut } from '../lib/nativeAuth';
import { OfflineBanner } from './OfflineBanner';
import { PWAInstallButton } from './PWAInstallButton';

interface ModeSelectorProps {
  onSelectCustomer: () => void;
  onSelectAdmin: () => void;
}

export const ModeSelector: React.FC<ModeSelectorProps> = ({
  onSelectCustomer,
  onSelectAdmin,
}) => {
  const [enteringCustomer, setEnteringCustomer] = useState(false);
  const [showLanModal, setShowLanModal] = useState(false);
  const [lanConfig, setLanConfig] = useState(() => getLanConfig());
  const [lanTesting, setLanTesting] = useState(false);
  const [lanResult, setLanResult] = useState<LanHealthResult | null>(null);

  const handleOpenCustomer = async () => {
    setEnteringCustomer(true);
    try {
      // Lock this device into Customer Kiosk mode before entering
      setKioskModeLocked(true);
      // Clear cached owner transactions so customers cannot inspect any owner data
      clearAdminCache();
      // Clear any active Admin Google session on this phone so customers cannot access owner data
      await nativeGoogleSignOut();
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
    } finally {
      setEnteringCustomer(false);
      onSelectCustomer();
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f7f4] text-[#0f1f18] flex flex-col">
      <header className="bg-white/95 backdrop-blur-md border-b border-emerald-900/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={BRAND_ASSETS.logo}
              alt={DEFAULT_BUSINESS_NAME}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-emerald-950 truncate leading-tight">
                {DEFAULT_APP_NAME}
              </h1>
              <p className="text-xs text-emerald-700 font-medium truncate leading-tight">
                {DEFAULT_BUSINESS_NAME}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLanConfig(getLanConfig());
                setLanResult(null);
                setShowLanModal(true);
              }}
              aria-label="লোকাল ওয়াইফাই (LAN) সেটআপ"
              title="লোকাল ওয়াইফাই (LAN) হাব সংযোগ"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                lanConfig.enabled && lanConfig.hubUrl
                  ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Wifi className="w-4 h-4" />
            </button>
            <PWAInstallButton variant="light" />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center space-y-6">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-emerald-950 text-balance">
            অ্যাপ ব্যবহারের মোড নির্বাচন করুন
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            কাস্টমারদের জন্য সেলফ-সার্ভিস কিয়স্ক অথবা দোকানের হিসাব ও রিকোয়েস্ট নিয়ন্ত্রণের জন্য অ্যাডমিন প্যানেল খুলুন।
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
          {/* Customer Kiosk Card */}
          <button
            type="button"
            disabled={enteringCustomer}
            onClick={() => void handleOpenCustomer()}
            className="group text-left bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white rounded-3xl p-6 sm:p-7 shadow-lg hover:shadow-xl transition-all flex flex-col justify-between gap-6 active:scale-[0.99]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                  <Store className="w-6 h-6 text-emerald-200" />
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-white/15 text-emerald-100">
                  <Lock className="w-3.5 h-3.5" />
                  পাসওয়ার্ড সুরক্ষিত
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-extrabold">
                  কাস্টমার ডিসপ্লে
                </h3>
                <p className="text-sm text-emerald-100/90 leading-relaxed">
                  বিকাশ, নগদ, রকেট, মোবাইল রিচার্জ ও ক্যাশ আউট সেলফ-সার্ভিস স্ক্রিন চালু করুন।
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/15 text-sm font-bold text-emerald-200">
              <span>{enteringCustomer ? 'চালু হচ্ছে...' : 'কাস্টমার মোড চালু করুন'}</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          {/* Admin Panel Card */}
          <button
            type="button"
            onClick={() => {
              setDeviceMode('ADMIN');
              onSelectAdmin();
            }}
            className="group text-left bg-white hover:bg-emerald-50/40 rounded-3xl p-6 sm:p-7 border border-emerald-900/12 hover:border-emerald-500 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-6 active:scale-[0.99]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-xl bg-slate-100 text-slate-700">
                  নিরাপদ লগইন
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#0f1f18]">
                  অ্যাডমিন প্যানেল
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  নতুন রিকোয়েস্ট অনুমোদন, লেনদেন, চার্জ সেটিংস, QR কোড, ব্যানার ও রিপোর্ট পরিচালনা করুন।
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-sm font-bold text-emerald-800">
              <span>অ্যাডমিন প্যানেলে প্রবেশ করুন</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>

        {/* Honest Phone Protection Notice */}
        <div className="rounded-3xl bg-white border border-emerald-900/10 p-5 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="space-y-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <p className="font-bold text-[#0f1f18]">
              নিজের ফোনে কাস্টমারকে দিলে সম্পূর্ণ সুরক্ষার জন্য:
            </p>
            <p>
              ১. কাস্টমার ডিসপ্লে চালু করলে এটি পাসওয়ার্ড ছাড়া বন্ধ বা অ্যাডমিন প্যানেলে যাওয়া যাবে না (ডিফল্ট পাসওয়ার্ড: <strong className="text-emerald-900">১২৩৪</strong>, অ্যাডমিন সেটিংস থেকে পরিবর্তন করুন)।
            </p>
            <p>
              ২. কাস্টমার যেন ফোনের Home বাটন চেপে আপনার ব্যক্তিগত অ্যাপ বা ডাটা খুলতে না পারে, সেজন্য ফোনের <strong>Settings → Security → App Pinning</strong> চালু করে অ্যাপটি পিন করে দিন।
            </p>
          </div>
        </div>
      </main>

      {showLanModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-emerald-900/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-5 h-5 text-emerald-700" />
                <h3 className="text-base font-extrabold text-emerald-950">
                  লোকাল ওয়াইফাই (LAN) হাব সংযোগ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLanModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              ইন্টারনেট স্লো বা বন্ধ থাকলেও একই রাউটারে দ্রুত কাস্টমার সার্ভিস দেওয়ার জন্য হাব ঠিকানা (যেমন <code className="font-mono">http://192.168.0.105:4040</code>) সেট করুন।
            </p>

            <label className="flex items-center gap-2.5 text-sm font-bold text-[#0f1f18] cursor-pointer">
              <input
                type="checkbox"
                checked={lanConfig.enabled}
                onChange={(e) => setLanConfig({ ...lanConfig, enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-700"
              />
              লোকাল ওয়াইফাই মোড চালু রাখুন
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                হাব ঠিকানা (URL)
              </label>
              <input
                type="text"
                placeholder="http://192.168.0.105:4040"
                value={lanConfig.hubUrl}
                onChange={(e) => setLanConfig({ ...lanConfig, hubUrl: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>

            {lanResult && (
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
                  lanResult.ok
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {lanResult.ok
                  ? `সংযুক্ত · গতি: ${toBnDigits(lanResult.latencyMs)} ms`
                  : lanResult.error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={lanTesting}
                onClick={async () => {
                  setLanTesting(true);
                  setLanResult(null);
                  try {
                    const res = await checkLanHealth(lanConfig);
                    setLanResult(res);
                  } finally {
                    setLanTesting(false);
                  }
                }}
                className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${lanTesting ? 'animate-spin' : ''}`} />
                পরীক্ষা করুন
              </button>

              <button
                type="button"
                onClick={() => {
                  const saved = saveLanConfig(lanConfig);
                  setLanConfig(saved);
                  setShowLanModal(false);
                }}
                className="h-10 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineBanner />
    </div>
  );
};
