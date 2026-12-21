import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
import { auth, getFriendlyBnError, googleProvider } from '../lib/firebase';
import {
  hasNativeGoogleLogin,
  isNativeCapacitorApk,
  nativeGoogleSignInForIdToken,
} from '../lib/nativeAuth';

interface AdminLoginProps {
  unauthorizedEmail?: string | null;
  unverifiedEmail?: string | null;
  onResendVerification?: () => Promise<void>;
  onRefreshVerification?: () => Promise<void>;
  onSignOut?: () => void;
  onBackToModeSelect?: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  unauthorizedEmail,
  unverifiedEmail,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onBackToModeSelect,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const isNativeApk = isNativeCapacitorApk();
  const hasNativeGoogle = hasNativeGoogleLogin();

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (password.length < 6) {
      setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    setBusy(true);
    try {
      if (authMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await sendEmailVerification(cred.user).catch(() => {});
        setInfo(
          'অ্যাকাউন্ট তৈরি হয়েছে! আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে তারপর নিচের বাটনে ট্যাপ করুন।'
        );
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(getFriendlyBnError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('পাসওয়ার্ড সেট বা রিসেট করতে উপরে আপনার ইমেইল ঠিকানাটি লিখুন।');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo(
        `${cleanEmail} ঠিকানায় পাসওয়ার্ড সেট/রিসেট করার লিংক পাঠানো হয়েছে। ইনবক্স (বা Spam) চেক করে পাসওয়ার্ড সেট করুন এবং এখানে লগইন করুন।`
      );
    } catch (err) {
      setError(getFriendlyBnError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setGoogleBusy(true);
    try {
      if (isNativeApk && hasNativeGoogle) {
        const idToken = await nativeGoogleSignInForIdToken();
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
        return;
      }
      if (isNativeApk && !hasNativeGoogle) {
        setError(
          'এই পুরোনো APK-তে নেটিভ Google লগইন প্লাগইন নেই। নতুন APK বিল্ড করে ইনস্টল করুন অথবা নিচের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
        );
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isNativeApk) {
        if (/cancel/i.test(msg)) {
          setError('Google লগইন বাতিল করা হয়েছে।');
        } else if (/10:|DEVELOPER_ERROR|NoCredential|reauth failed|mismatch/i.test(msg)) {
          setError(
            'Android অ্যাপের SHA-1 ফিঙ্গারপ্রিন্ট Firebase Console-এ এখনো যুক্ত করা হয়নি। GitHub Actions-এর Summary পেজ থেকে SHA-1 কপি করে Firebase Console → Project Settings → Android App-এ যুক্ত করুন (প্যাকেজ: com.rubaiyapharmacy.selfservice)।'
          );
        } else {
          setError(getFriendlyBnError(err));
        }
      } else {
        setError(getFriendlyBnError(err));
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleResend = async () => {
    if (!onResendVerification) return;
    setError('');
    setInfo('');
    setVerifyBusy(true);
    try {
      await onResendVerification();
      setInfo('ভেরিফিকেশন ইমেইল আবার পাঠানো হয়েছে। ইনবক্স বা Spam ফোল্ডার চেক করুন।');
    } catch (err) {
      setError(getFriendlyBnError(err));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshVerification) return;
    setError('');
    setInfo('');
    setVerifyBusy(true);
    try {
      await onRefreshVerification();
      setError('ইমেইলটি এখনো যাচাই (Verify) হয়নি। ইমেইলের লিংকে ক্লিক করে আবার চেষ্টা করুন।');
    } catch (err) {
      setError(getFriendlyBnError(err));
    } finally {
      setVerifyBusy(false);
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
      <div className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-3xl border border-emerald-900/10 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3 lg:hidden pb-3 border-b border-slate-100">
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

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>সংরক্ষিত প্রবেশাধিকার</span>
            </div>
            <h2 className="text-2xl font-extrabold text-[#0f1f18]">
              {unverifiedEmail ? 'ইমেইল যাচাই করুন' : authMode === 'signup' ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি' : 'অ্যাডমিন লগইন'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {unverifiedEmail
                ? `${unverifiedEmail} ঠিকানায় পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে অ্যাডমিন অ্যাক্সেস সক্রিয় করুন।`
                : 'Google অ্যাকাউন্ট অথবা ইমেইল ও পাসওয়ার্ড দিয়ে সরাসরি নিরাপদে প্রবেশ করুন।'}
            </p>
          </div>

          {unauthorizedEmail && !unverifiedEmail && (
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

          {info && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{info}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {unverifiedEmail ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 leading-relaxed flex items-start gap-2.5">
                <MailCheck className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
                <span>
                  নিরাপত্তার জন্য প্রথমবার ইমেইলটি ভেরিফাই করতে হবে। Gmail ইনবক্স (বা Spam ফোল্ডার) খুলে ভেরিফিকেশন লিংকে ক্লিক করুন।
                </span>
              </div>

              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleRefresh()}
                className="w-full h-12 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {verifyBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                যাচাই করেছি, প্রবেশ করুন
              </button>

              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResend()}
                className="w-full h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                ভেরিফিকেশন ইমেইল আবার পাঠান
              </button>

              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full text-xs font-bold text-slate-600 hover:text-slate-900 underline py-1"
                >
                  অন্য অ্যাকাউন্ট দিয়ে লগইন করুন
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Native Google Sign-In (Android Credential Manager in APK, Popup on Web) */}
              <button
                type="button"
                disabled={googleBusy || busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full h-13 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-colors shadow-sm"
              >
                {googleBusy ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Google লগইন হচ্ছে...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    Google অ্যাকাউন্ট দিয়ে লগইন করুন
                  </>
                )}
              </button>

              <div className="flex items-center gap-3">
                <div className="h-px bg-slate-200 flex-1" />
                <span className="text-xs font-semibold text-slate-400">অথবা ইমেইল দিয়ে</span>
                <div className="h-px bg-slate-200 flex-1" />
              </div>

              {/* Email + Password Form */}
              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-xs font-bold text-slate-700">
                    ইমেইল ঠিকানা
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rasidulhasanifty@gmail.com"
                    className="w-full h-12 rounded-2xl border border-slate-300 px-4 text-sm text-[#0f1f18] focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700">
                    পাসওয়ার্ড
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="কমপক্ষে ৬ অক্ষর"
                      className="w-full h-12 rounded-2xl border border-slate-300 pl-4 pr-12 text-sm text-[#0f1f18] focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="w-full h-12 rounded-2xl bg-white hover:bg-emerald-50 border border-emerald-700 text-emerald-900 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      অপেক্ষা করুন...
                    </>
                  ) : authMode === 'signup' ? (
                    <>
                      <UserPlus className="w-4 h-4" />
                      নতুন পাসওয়ার্ড অ্যাকাউন্ট তৈরি করুন
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      ইমেইল ও পাসওয়ার্ড দিয়ে লগইন
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePasswordReset()}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    পাসওয়ার্ড সেট / ভুলে গেছেন?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                      setError('');
                      setInfo('');
                    }}
                    className="font-semibold text-slate-600 hover:text-emerald-900 hover:underline"
                  >
                    {authMode === 'signin' ? 'নতুন অ্যাকাউন্ট' : 'লগইন ফর্ম'}
                  </button>
                </div>
              </form>

              {isNativeApk && (
                <p className="text-[11px] text-slate-500 text-center leading-relaxed bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
                  APK অ্যাপে একবার লগইন করলেই সেশন ও ক্যাশ ডাটা লোকালি সেভ থাকবে—সুপার ফাস্ট লোড হবে।
                </p>
              )}
            </>
          )}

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
