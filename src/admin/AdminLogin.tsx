import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
import { auth, getFriendlyBnError, googleProvider } from '../lib/firebase';

interface AdminLoginProps {
  unauthorizedEmail?: string | null;
  onSignOut?: () => void;
  onBackToModeSelect?: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  unauthorizedEmail,
  onSignOut,
  onBackToModeSelect,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isNativeApk =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (isNativeApk) {
        setError(
          'Android APK-এর ভেতরে Google লগইন ব্লক হয়েছে। অ্যাডমিন প্যানেলটি আপনার ফোনের Chrome ব্রাউজার থেকে ওপেন করে লগইন করুন—কাস্টমার ডিসপ্লে APK-তে সরাসরি চলবে।'
        );
      } else {
        setError(getFriendlyBnError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f7f4] grid lg:grid-cols-2">
      {/* Left Brand Editorial Panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 text-white overflow-hidden bg-[#022c22]">
        <img
          src={BRAND_ASSETS.adminHero}
          alt={DEFAULT_BUSINESS_NAME}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#022c22] via-[#022c22]/65 to-[#022c22]/40"
        />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt={DEFAULT_BUSINESS_NAME}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl object-cover shadow-md"
          />
          <div>
            <p className="text-lg font-extrabold leading-tight">{DEFAULT_BUSINESS_NAME}</p>
            <p className="text-xs text-emerald-200">{DEFAULT_APP_NAME}</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-3">
          <h1 className="text-3xl font-bold leading-snug text-balance">
            নিরাপদ অ্যাডমিন ম্যানেজমেন্ট প্যানেল
          </h1>
          <p className="text-sm text-emerald-50/90 leading-relaxed">
            যেকোনো ডিভাইস থেকে রিয়েল-টাইম লেনদেন যাচাই, ক্যাশ আউট অনুমোদন, সার্ভিস ও QR কোড ব্যবস্থাপনা এবং বিস্তারিত রিপোর্ট দেখুন।
          </p>
        </div>

        <p className="relative z-10 text-xs text-emerald-200/80">
          এই প্যানেলটি শুধুমাত্র অনুমোদিত মালিক ও পরিচালকের জন্য সংরক্ষিত।
        </p>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-3xl border border-emerald-900/10 p-7 sm:p-9 shadow-sm space-y-6">
          <div className="flex items-center gap-3 lg:hidden pb-2 border-b border-slate-100">
            <img
              src={BRAND_ASSETS.logo}
              alt={DEFAULT_BUSINESS_NAME}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover"
            />
            <div>
              <p className="text-base font-extrabold text-emerald-950">{DEFAULT_APP_NAME}</p>
              <p className="text-xs text-emerald-700">{DEFAULT_BUSINESS_NAME}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>সংরক্ষিত প্রবেশাধিকার</span>
            </div>
            <h2 className="text-2xl font-extrabold text-[#0f1f18]">
              অ্যাডমিন লগইন
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              আপনার অনুমোদিত Google অ্যাকাউন্ট দিয়ে নিরাপদে প্রবেশ করুন।
            </p>
          </div>

          {unauthorizedEmail && (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 space-y-2"
            >
              <p className="font-bold">অননুমোদিত অ্যাকাউন্ট</p>
              <p className="text-xs leading-relaxed">
                <strong>{unauthorizedEmail}</strong> অ্যাকাউন্টটি অ্যাডমিন হিসেবে অনুমোদিত নয়। অনুগ্রহ করে মালিকের অনুমোদিত অ্যাকাউন্ট দিয়ে লগইন করুন।
              </p>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-bold underline text-amber-950"
                >
                  অন্য অ্যাকাউন্ট দিয়ে চেষ্টা করুন
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-base flex items-center justify-center gap-2.5 transition-colors shadow-sm"
          >
            {busy ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                লগইন হচ্ছে...
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5" />
                Google অ্যাকাউন্ট দিয়ে লগইন করুন
              </>
            )}
          </button>

          <p className="text-xs text-slate-500 text-center leading-relaxed">
            কাস্টমার ডিসপ্লে ও অ্যাডমিন প্যানেল সম্পূর্ণ আলাদাভাবে পরিচালিত হয়। নিরাপত্তার স্বার্থে কাজ শেষে অবশ্যই লগআউট করুন।
          </p>

          {onBackToModeSelect && (
            <button
              type="button"
              onClick={onBackToModeSelect}
              className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              মোড নির্বাচনে ফিরুন (কাস্টমার / অ্যাডমিন)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
