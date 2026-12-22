import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  Loader2,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ProviderLogo } from '../components/ProviderLogo';
import {
  formatBdtBn,
  formatMobileBn,
  formatWholeTaka,
  isValidBdMobile,
  normalizeMobile,
  toEnDigits,
} from '../lib/bn';
import { submitCustomerTransaction } from '../lib/db';
import { getFriendlyBnError } from '../lib/firebase';
import { speakBn, stopVoice, useVoiceEnabled } from '../lib/voiceGuide';
import type { ServiceProvider } from '../lib/types';
import { NumericKeypad } from './NumericKeypad';

interface ServiceFlowModalProps {
  provider: ServiceProvider;
  sessionToken: string;
  onClose: () => void;
  onSubmitted: (txId: string) => void;
}

const RECHARGE_PRESETS = [20, 50, 100, 200, 500, 1000];
const MFS_PRESETS = [500, 1000, 2000, 5000, 10000];

export const ServiceFlowModal: React.FC<ServiceFlowModalProps> = ({
  provider,
  sessionToken,
  onClose,
  onSubmitted,
}) => {
  const [step, setStep] = useState<'INPUT' | 'CONFIRM'>('INPUT');
  const [mobileInput, setMobileInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [activeField, setActiveField] = useState<'MOBILE' | 'AMOUNT'>('MOBILE');
  const [useNativeKeyboard, setUseNativeKeyboard] = useState(false);
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [voiceEnabled, toggleVoice] = useVoiceEnabled();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const spokenAmountPromptRef = useRef(false);

  const cleanMobile = normalizeMobile(mobileInput);
  const numericAmount = useMemo(() => {
    const cleaned = toEnDigits(amountInput).replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }, [amountInput]);

  const presets = (provider.category === 'RECHARGE' ? RECHARGE_PRESETS : MFS_PRESETS).filter(
    (v) => v >= provider.minAmount && v <= provider.maxAmount
  );

  // Voice instruction when opening the service flow or switching steps
  useEffect(() => {
    if (step === 'INPUT') {
      speakBn(`${provider.nameBn} ${provider.serviceTypeLabelBn} করতে আপনার ১১ ডিজিটের মোবাইল নম্বর দিন।`);
    } else if (step === 'CONFIRM') {
      speakBn(
        `মোট ${formatWholeTaka(
          numericAmount
        )} টাকা। দয়া করে নম্বর ও টাকার পরিমাণ ভালোভাবে মিলিয়ে নিয়ে টিক চিহ্ন দিয়ে নিশ্চিত করুন।`
      );
    }
    return () => {
      stopVoice();
    };
  }, [step, provider.nameBn, provider.serviceTypeLabelBn]);

  // Speak amount prompt once after 11-digit mobile number is entered
  useEffect(() => {
    if (step === 'INPUT' && cleanMobile.length === 11 && !amountInput && !spokenAmountPromptRef.current) {
      spokenAmountPromptRef.current = true;
      speakBn('নম্বর নেওয়া হয়েছে। এবার টাকার পরিমাণ লিখুন অথবা নিচের বাটন থেকে নির্বাচন করুন।');
    } else if (cleanMobile.length < 11) {
      spokenAmountPromptRef.current = false;
    }
  }, [step, cleanMobile.length, amountInput]);

  const scrollTopSmooth = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDigit = (digit: string) => {
    setError('');
    if (activeField === 'MOBILE') {
      setMobileInput((prev) => {
        const next = normalizeMobile(`${prev}${digit}`);
        if (next.length === 11 && !amountInput) {
          setActiveField('AMOUNT');
        }
        return next;
      });
    } else {
      setAmountInput((prev) => `${prev}${digit}`.slice(0, 6));
    }
  };

  const handleBackspace = () => {
    setError('');
    if (activeField === 'MOBILE') {
      setMobileInput((prev) => prev.slice(0, -1));
    } else {
      setAmountInput((prev) => prev.slice(0, -1));
    }
  };

  const handleClear = () => {
    setError('');
    if (activeField === 'MOBILE') setMobileInput('');
    else setAmountInput('');
  };

  const handleSwitchToNative = () => {
    setUseNativeKeyboard(true);
    window.setTimeout(() => {
      const target = activeField === 'MOBILE' ? mobileInputRef.current : amountInputRef.current;
      target?.focus();
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleSwitchToKeypad = () => {
    mobileInputRef.current?.blur();
    amountInputRef.current?.blur();
    setUseNativeKeyboard(false);
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidBdMobile(cleanMobile)) {
      setActiveField('MOBILE');
      const msg = 'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন।';
      setError('সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      speakBn(msg);
      mobileInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!numericAmount || numericAmount < provider.minAmount || numericAmount > provider.maxAmount) {
      setActiveField('AMOUNT');
      const msg = `টাকার পরিমাণ ${formatWholeTaka(provider.minAmount)} টাকা থেকে ${formatWholeTaka(
        provider.maxAmount
      )} টাকার মধ্যে হতে হবে।`;
      setError(msg);
      speakBn(msg);
      amountInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setConfirmedCheck(false);
    setStep('CONFIRM');
    scrollTopSmooth();
  };

  const handleSubmit = async () => {
    if (!confirmedCheck) {
      const msg = 'অনুরোধ পাঠানোর আগে তথ্য যাচাইয়ের নিশ্চয়তা টিক চিহ্ন দিন।';
      setError(msg);
      speakBn(msg);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const txId = await submitCustomerTransaction({
        kind: 'STANDARD',
        provider,
        mobileNumber: cleanMobile,
        amount: numericAmount,
        sessionToken,
      });
      onSubmitted(txId);
    } catch (err) {
      setError(getFriendlyBnError(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#f3f7f4] text-[#0f1f18] flex flex-col">
      {/* Full-Screen Sticky Header */}
      <header
        className="sticky top-0 z-10 px-3 sm:px-5 h-14 flex items-center justify-between text-white shadow-sm shrink-0"
        style={{
          background: `linear-gradient(135deg, #064e3b 0%, ${provider.brandColor} 145%)`,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={step === 'CONFIRM' ? () => { setError(''); setStep('INPUT'); scrollTopSmooth(); } : onClose}
            disabled={submitting}
            aria-label="পিছনে যান"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <ProviderLogo
            logoKey={provider.logoKey || provider.id}
            logoUrl={provider.logoUrl}
            nameBn={provider.nameBn}
            brandColor={provider.brandColor}
            size="sm"
            className="ring-2 ring-white/40 shrink-0"
          />
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold truncate leading-tight">
              {provider.nameBn}
            </h3>
            <p className="text-[11px] text-white/85 font-medium truncate leading-tight">
              {provider.serviceTypeLabelBn}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={voiceEnabled ? 'ভয়েস নির্দেশনা বন্ধ করুন' : 'ভয়েস নির্দেশনা চালু করুন'}
            title={voiceEnabled ? 'ভয়েস চালু' : 'ভয়েস বন্ধ'}
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-75" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-8 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
          >
            হোম
          </button>
        </div>
      </header>

      {/* Smooth Full-Screen Scrollable Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        <div
          className={`max-w-lg w-full mx-auto px-3 sm:px-5 py-2.5 sm:py-4 ${
            useNativeKeyboard ? 'pb-28' : 'pb-6'
          }`}
        >
          {step === 'INPUT' ? (
            <form onSubmit={handleNext} className="space-y-2.5">
              {provider.instructionsBn && (
                <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200/70 rounded-xl px-3 py-2 leading-snug">
                  {provider.instructionsBn}
                </p>
              )}

              <div className="bg-white rounded-2xl border border-emerald-900/10 p-3 sm:p-4 space-y-2.5 shadow-xs">
                <div>
                  <label
                    htmlFor="kiosk-mobile"
                    className="block text-xs font-bold text-[#0f1f18] mb-1"
                  >
                    মোবাইল নম্বর লিখুন (১১ ডিজিট)
                  </label>
                  <input
                    ref={mobileInputRef}
                    id="kiosk-mobile"
                    type="tel"
                    readOnly={!useNativeKeyboard}
                    tabIndex={useNativeKeyboard ? 0 : -1}
                    inputMode={useNativeKeyboard ? 'numeric' : 'none'}
                    pattern="[0-9]*"
                    lang="en"
                    enterKeyHint="next"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={11}
                    placeholder="01XXXXXXXXX"
                    value={mobileInput}
                    onFocus={(e) => {
                      setActiveField('MOBILE');
                      if (!useNativeKeyboard) {
                        e.currentTarget.blur();
                        return;
                      }
                      window.setTimeout(
                        () => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                        180
                      );
                    }}
                    onClick={() => setActiveField('MOBILE')}
                    onChange={(e) => {
                      setError('');
                      setMobileInput(normalizeMobile(e.target.value));
                    }}
                    className={`w-full h-11 px-3.5 rounded-xl border-2 focus:outline-none text-xl font-bold tracking-wider text-[#0f1f18] tabular-nums transition-colors ${
                      !useNativeKeyboard ? 'caret-transparent cursor-pointer' : ''
                    } ${
                      activeField === 'MOBILE'
                        ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/15'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  />
                  {cleanMobile.length > 0 && (
                    <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                      আপনি লিখেছেন:{' '}
                      <strong className="text-emerald-800">{formatMobileBn(cleanMobile)}</strong> (
                      {formatWholeTaka(cleanMobile.length)} / ১১ ডিজিট)
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="kiosk-amount"
                    className="block text-xs font-bold text-[#0f1f18] mb-1"
                  >
                    টাকার পরিমাণ (শুধুমাত্র পূর্ণ টাকা)
                  </label>
                  <div className="relative">
                    <input
                      ref={amountInputRef}
                      id="kiosk-amount"
                      type="tel"
                      readOnly={!useNativeKeyboard}
                      tabIndex={useNativeKeyboard ? 0 : -1}
                      inputMode={useNativeKeyboard ? 'numeric' : 'none'}
                      pattern="[0-9]*"
                      lang="en"
                      enterKeyHint="done"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={6}
                      placeholder="যেমন: 500"
                      value={amountInput}
                      onFocus={(e) => {
                        setActiveField('AMOUNT');
                        if (!useNativeKeyboard) {
                          e.currentTarget.blur();
                          return;
                        }
                        window.setTimeout(
                          () => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                          180
                        );
                      }}
                      onClick={() => setActiveField('AMOUNT')}
                      onChange={(e) => {
                        setError('');
                        setAmountInput(toEnDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 6));
                      }}
                      className={`w-full h-11 pl-3.5 pr-14 rounded-xl border-2 focus:outline-none text-xl font-bold text-[#0f1f18] tabular-nums transition-colors ${
                        !useNativeKeyboard ? 'caret-transparent cursor-pointer' : ''
                      } ${
                        activeField === 'AMOUNT'
                          ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/15'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                      টাকা
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    সর্বনিম্ন {formatBdtBn(provider.minAmount)} · সর্বোচ্চ {formatBdtBn(provider.maxAmount)}
                  </p>

                  {presets.length > 0 && (
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {presets.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            setError('');
                            setActiveField('AMOUNT');
                            setAmountInput(String(val));
                          }}
                          className={`h-9 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                            numericAmount === val
                              ? 'bg-emerald-700 text-white'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {formatWholeTaka(val)} ৳
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Built-in always-numeric Kiosk Keypad (guaranteed 0-9 on every phone) */}
              {!useNativeKeyboard ? (
                <NumericKeypad
                  activeLabel={activeField === 'MOBILE' ? 'মোবাইল নম্বর' : 'টাকার পরিমাণ'}
                  onDigit={handleDigit}
                  onBackspace={handleBackspace}
                  onClear={handleClear}
                  onSwitchToNativeKeyboard={handleSwitchToNative}
                />
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSwitchToKeypad}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl transition-colors"
                  >
                    <Keyboard className="w-4 h-4" />
                    বড় নম্বর কী-প্যাড দেখুন
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-sm sm:text-base font-bold transition-all shadow-sm"
              >
                পরবর্তী ধাপে যান
              </button>
            </form>
          ) : (
            <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 sm:p-5 shadow-xs space-y-3.5">
              <div className="text-center">
                <h4 className="text-base sm:text-lg font-bold text-[#0f1f18]">
                  অনুরোধ জমা দেওয়ার আগে তথ্য মিলিয়ে নিন
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  ভুল নম্বরে লেনদেন হলে তা ফেরত পাওয়া সম্ভব নয়।
                </p>
              </div>

              <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-sm text-slate-600">সেবাদানকারী</dt>
                  <dd className="text-base font-bold text-[#0f1f18] flex items-center gap-2">
                    <span>{provider.nameBn}</span>
                    <span className="text-xs font-medium text-slate-500">
                      ({provider.serviceTypeLabelBn})
                    </span>
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-sm text-slate-600">মোবাইল নম্বর</dt>
                  <dd className="text-xl font-bold text-emerald-900 tabular-nums tracking-wide">
                    {formatMobileBn(cleanMobile)}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-sm text-slate-600">টাকার পরিমাণ</dt>
                  <dd className="text-xl font-bold text-[#0f1f18] tabular-nums">
                    {formatBdtBn(numericAmount)}
                  </dd>
                </div>
              </dl>

              <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 leading-relaxed">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  সতর্কতা: অনুগ্রহ করে মোবাইল নম্বরটি আরও একবার ভালোভাবে যাচাই করুন। নিশ্চিত হয়ে জমা দিন।
                </span>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 cursor-pointer select-none min-h-[56px]">
                <input
                  type="checkbox"
                  checked={confirmedCheck}
                  onChange={(e) => {
                    setError('');
                    setConfirmedCheck(e.target.checked);
                  }}
                  className="mt-1 w-5 h-5 accent-emerald-700 rounded shrink-0"
                />
                <span className="text-sm font-semibold text-emerald-950 leading-snug">
                  আমি নিশ্চিত করছি যে উপরের মোবাইল নম্বর এবং টাকার পরিমাণ সম্পূর্ণ সঠিক।
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setError('');
                    setStep('INPUT');
                    scrollTopSmooth();
                  }}
                  className="h-14 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  পরিবর্তন
                </button>
                <button
                  type="button"
                  disabled={submitting || !confirmedCheck}
                  onClick={() => void handleSubmit()}
                  className="flex-1 h-14 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-base flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      জমা হচ্ছে...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      নিশ্চিত ও জমা দিন
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
