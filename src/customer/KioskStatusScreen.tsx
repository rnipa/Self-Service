import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, Home, XCircle } from 'lucide-react';
import { ProviderLogo } from '../components/ProviderLogo';
import { formatBdtBn, formatWholeTaka } from '../lib/bn';
import { STATUS_LABELS_BN } from '../lib/constants';
import type { ActiveKioskStatus, CustomerMessage } from '../lib/types';
import { FUN_LOADING_SCENES, FunLoadingCartoon } from './FunLoadingCartoon';

interface KioskStatusScreenProps {
  status: ActiveKioskStatus;
  messages: CustomerMessage[];
  autoReturnSeconds: number;
  onDismissTerminal: (txId: string) => void;
}

const DEFAULT_PROCESSING_MESSAGES = [
  'আপনার অনুরোধটি গ্রহণ করা হয়েছে।',
  'আপনার তথ্য যাচাই করা হচ্ছে।',
  'অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।',
  'আপনার লেনদেনটি প্রক্রিয়াধীন রয়েছে।',
];

const DEFAULT_THANK_YOU = [
  'রুবাইয়া ফার্মেসিতে আসার জন্য আপনাকে ধন্যবাদ। আবার আসবেন।',
  'আপনার সন্তুষ্টিই আমাদের সবচেয়ে বড় অর্জন।',
  'পরবর্তী মোবাইল রিচার্জ বা এমএফএস সেবার জন্য আবার আসবেন।',
  'আপনার প্রতিদিনের ডিজিটাল সেবায় আমরা আছি আপনার পাশে।',
  'রুবাইয়া ফার্মেসির সঙ্গে থাকার জন্য আন্তরিক ধন্যবাদ।',
  'আপনার দিনটি সুন্দর ও আনন্দময় হোক।',
  'আবার দেখা হবে, রুবাইয়া ফার্মেসিতে।',
];

export const KioskStatusScreen: React.FC<KioskStatusScreenProps> = ({
  status,
  messages,
  autoReturnSeconds,
  onDismissTerminal,
}) => {
  const isSuccess = status.status === 'SUCCESS';
  const isFailure =
    status.status === 'REJECTED' ||
    status.status === 'FAILED' ||
    status.status === 'CANCELLED';
  const isTerminal = isSuccess || isFailure;

  const processingList = messages
    .filter((m) => m.type === 'PROCESSING' && m.active)
    .map((m) => m.textBn);
  const effectiveProcessing =
    processingList.length > 0 ? processingList : DEFAULT_PROCESSING_MESSAGES;

  const successTitle =
    messages.find((m) => m.type === 'SUCCESS' && m.active)?.textBn ||
    'আপনার লেনদেনটি সফলভাবে সম্পন্ন হয়েছে!';

  const thankYouList = messages
    .filter((m) => m.type === 'THANK_YOU' && m.active)
    .map((m) => m.textBn);
  const effectiveThankYou =
    thankYouList.length > 0 ? thankYouList : DEFAULT_THANK_YOU;

  const [sceneIndex, setSceneIndex] = useState(() => {
    const hash = Array.from(status.transactionId || '0').reduce(
      (acc, ch) => acc + ch.charCodeAt(0),
      0
    );
    return hash % FUN_LOADING_SCENES.length;
  });
  const [msgIndex, setMsgIndex] = useState(0);
  const [countdown, setCountdown] = useState(autoReturnSeconds);
  const [thankYouText] = useState(() => {
    // Rotate deterministically across transactions using transactionId hash
    const hash = Array.from(status.transactionId || '0').reduce(
      (acc, ch) => acc + ch.charCodeAt(0),
      0
    );
    return effectiveThankYou[hash % effectiveThankYou.length];
  });

  // Rotate playful cartoon scenes & processing copy (no fake percentage!)
  useEffect(() => {
    if (isTerminal) return;
    const interval = window.setInterval(() => {
      setSceneIndex((prev) => (prev + 1) % FUN_LOADING_SCENES.length);
      setMsgIndex((prev) => (prev + 1) % effectiveProcessing.length);
    }, 4500);
    return () => window.clearInterval(interval);
  }, [isTerminal, effectiveProcessing.length]);

  const currentScene = FUN_LOADING_SCENES[sceneIndex % FUN_LOADING_SCENES.length];
  const hasCustomProcessing = processingList.length > 0;
  const sublineText = hasCustomProcessing
    ? effectiveProcessing[msgIndex % effectiveProcessing.length]
    : currentScene.sublineBn;

  const handleNextCartoon = () => {
    setSceneIndex((prev) => (prev + 1) % FUN_LOADING_SCENES.length);
    setMsgIndex((prev) => (prev + 1) % effectiveProcessing.length);
  };

  // Tasteful green confetti strictly on SUCCESS
  useEffect(() => {
    if (!isSuccess) return;
    const fire = (originX: number) =>
      confetti({
        particleCount: 55,
        spread: 68,
        origin: { x: originX, y: 0.55 },
        colors: ['#10b981', '#059669', '#34d399', '#fbbf24', '#ffffff'],
        disableForReducedMotion: true,
      });
    fire(0.28);
    const t = window.setTimeout(() => fire(0.72), 260);
    return () => window.clearTimeout(t);
  }, [isSuccess, status.transactionId]);

  // Auto-return countdown on terminal states only
  useEffect(() => {
    if (!isTerminal) {
      setCountdown(autoReturnSeconds);
      return;
    }
    setCountdown(autoReturnSeconds);
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onDismissTerminal(status.transactionId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isTerminal, autoReturnSeconds, status.transactionId, onDismissTerminal]);

  const isCashOut = status.serviceCategory === 'CASHOUT';

  // ---------------- SUCCESS SCREEN ----------------
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#022c22] via-[#065f46] to-[#059669] text-white flex items-center justify-center p-5 relative overflow-hidden">
        {/* Soft floating glow */}
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-300/20 blur-3xl animate-float-soft"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-teal-300/20 blur-3xl animate-float-soft"
        />

        <div className="relative z-10 w-full max-w-lg bg-white text-[#0f1f18] rounded-[2rem] shadow-2xl p-7 sm:p-9 text-center animate-fade-up">
          <div className="relative mx-auto w-24 h-24 mb-5 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-emerald-200/70 animate-pulse-ring" />
            <div className="relative w-20 h-20 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg">
              <CheckCircle2 className="w-11 h-11" />
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-emerald-900 leading-snug text-balance">
            {successTitle}
          </h1>

          <div className="mt-6 rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 space-y-2.5 text-left">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-200/70">
              <div className="flex items-center gap-2.5">
                <ProviderLogo
                  logoKey={status.providerId}
                  nameBn={status.providerNameBn}
                  brandColor={status.providerColor}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-bold text-emerald-950">{status.providerNameBn}</p>
                  <p className="text-xs text-emerald-700">{status.serviceTypeLabelBn}</p>
                </div>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-900 tabular-nums">
                {status.transactionId}
              </span>
            </div>

            {isCashOut ? (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">নগদ প্রদানকৃত পরিমাণ</span>
                  <span className="text-xl font-extrabold text-emerald-800 tabular-nums">
                    {formatBdtBn(status.cashPayoutAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>অ্যাকাউন্ট থেকে মোট কাটা</span>
                  <span className="font-semibold tabular-nums">
                    {formatBdtBn(status.totalPayable)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">লেনদেনের পরিমাণ</span>
                <span className="text-xl font-extrabold text-emerald-800 tabular-nums">
                  {formatBdtBn(status.amount)}
                </span>
              </div>
            )}
          </div>

          <p className="mt-6 text-base font-semibold text-emerald-900 leading-relaxed">
            {thankYouText}
          </p>

          <button
            type="button"
            onClick={() => onDismissTerminal(status.transactionId)}
            className="mt-6 w-full h-13 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            হোম স্ক্রিনে ফিরে যান ({formatWholeTaka(countdown)} সেকেন্ড)
          </button>
        </div>
      </div>
    );
  }

  // ---------------- REJECTED / FAILED / CANCELLED SCREEN ----------------
  if (isFailure) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-rose-950 to-slate-900 text-white flex items-center justify-center p-5">
        <div className="w-full max-w-lg bg-white text-[#0f1f18] rounded-[2rem] shadow-2xl p-7 sm:p-9 text-center animate-fade-up">
          <div className="mx-auto w-20 h-20 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-5">
            <XCircle className="w-11 h-11" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-rose-900">
            {status.status === 'FAILED'
              ? 'দুঃখিত, লেনদেনটি ব্যর্থ হয়েছে'
              : 'দুঃখিত, আপনার অনুরোধটি বাতিল হয়েছে'}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            {status.rejectReason ||
              'যেকোনো সহায়তার জন্য অনুগ্রহ করে রুবাইয়া ফার্মেসি কাউন্টারে যোগাযোগ করুন।'}
          </p>

          <div className="mt-5 rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between text-sm">
            <span className="text-slate-600">ট্রানজেকশন আইডি</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {status.transactionId}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onDismissTerminal(status.transactionId)}
            className="mt-6 w-full h-13 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            হোম স্ক্রিনে ফিরে যান ({formatWholeTaka(countdown)} সেকেন্ড)
          </button>
        </div>
      </div>
    );
  }

  // ---------------- PROCESSING SCREEN (NO FAKE PERCENTAGE) ----------------
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white flex items-center justify-center p-5 relative overflow-hidden">
      {/* Lightweight floating particles */}
      <div
        aria-hidden="true"
        className="absolute top-[14%] left-[12%] w-28 h-28 rounded-full bg-emerald-400/20 blur-2xl animate-float-soft"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[18%] right-[14%] w-40 h-40 rounded-full bg-teal-300/20 blur-3xl animate-float-soft"
        style={{ animationDelay: '1.8s' }}
      />
      <div
        aria-hidden="true"
        className="absolute top-[55%] left-[72%] w-24 h-24 rounded-full bg-emerald-200/15 blur-2xl animate-float-soft"
        style={{ animationDelay: '0.9s' }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-[2rem] bg-white/10 border border-white/20 backdrop-blur-md p-6 sm:p-8 text-center shadow-2xl">
        {/* Interactive playful cartoon stage (tap to see next cartoon!) */}
        <button
          type="button"
          onClick={handleNextCartoon}
          aria-label="পরবর্তী কার্টুন দেখুন"
          className="w-full rounded-3xl bg-white/10 hover:bg-white/15 active:scale-[0.98] transition-all py-3 px-2 mb-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 cursor-pointer"
        >
          <FunLoadingCartoon sceneId={currentScene.id} />
          <span className="mt-1 block text-xs font-medium text-emerald-100/80">
            অন্য কার্টুন দেখতে ট্যাপ করুন ({formatWholeTaka(sceneIndex + 1)}/{formatWholeTaka(FUN_LOADING_SCENES.length)})
          </span>
        </button>

        <p className="text-xs font-semibold text-emerald-200 tracking-wide mb-1.5">
          {STATUS_LABELS_BN[status.status] || 'প্রক্রিয়াধীন'}
        </p>

        <h1
          key={currentScene.id}
          className="text-xl sm:text-2xl font-extrabold text-white leading-snug min-h-[3.75rem] flex items-center justify-center animate-fade-up text-balance"
        >
          {currentScene.headlineBn}
        </h1>

        <p
          key={`${currentScene.id}-${msgIndex}`}
          className="mt-1.5 text-sm font-medium text-emerald-100/90 animate-fade-up"
        >
          {sublineText}
        </p>

        {/* Indeterminate animated bar (honest — no fake %) */}
        <div className="mt-5 h-2 w-full rounded-full bg-white/15 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-emerald-200 via-amber-200 to-emerald-200 animate-indeterminate" />
        </div>

        {/* Summary card */}
        <div className="mt-7 rounded-2xl bg-black/25 border border-white/15 p-4 text-left space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <ProviderLogo
                logoKey={status.providerId}
                nameBn={status.providerNameBn}
                brandColor={status.providerColor}
                size="sm"
              />
              <div>
                <p className="text-sm font-bold text-white">{status.providerNameBn}</p>
                <p className="text-xs text-emerald-100/80">{status.serviceTypeLabelBn}</p>
              </div>
            </div>
            <span className="text-xs font-mono text-emerald-100 tabular-nums">
              {status.transactionId}
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-emerald-100/80">মোবাইল নম্বর</span>
            <span className="font-semibold text-white tabular-nums">
              {status.maskedMobile}
            </span>
          </div>

          {isCashOut ? (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-emerald-100/80">আপনি হাতে পাবেন</span>
                <span className="font-bold text-emerald-200 tabular-nums">
                  {formatBdtBn(status.cashPayoutAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-emerald-100/80">মোট পেমেন্ট</span>
                <span className="font-bold text-white tabular-nums">
                  {formatBdtBn(status.totalPayable)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-sm">
              <span className="text-emerald-100/80">টাকার পরিমাণ</span>
              <span className="font-bold text-white tabular-nums">
                {formatBdtBn(status.amount)}
              </span>
            </div>
          )}
        </div>

        <p className="mt-5 text-xs text-emerald-100/80 leading-relaxed">
          অনুগ্রহ করে স্ক্রিনটি বন্ধ করবেন না। কাউন্টার থেকে অ্যাডমিন যাচাই করে নিশ্চিত করলেই এখানে ফলাফল প্রদর্শিত হবে।
        </p>
      </div>
    </div>
  );
};
