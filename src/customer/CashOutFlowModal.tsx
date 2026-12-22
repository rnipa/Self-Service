import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  Loader2,
  QrCode,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ProviderLogo } from '../components/ProviderLogo';
import {
  calculateCashOutCharge,
  formatBdtBn,
  formatMobileBn,
  formatWholeTaka,
  isValidBdMobile,
  normalizeMobile,
  toEnDigits,
} from '../lib/bn';
import { submitCustomerTransaction } from '../lib/db';
import {
  buildDynamicEmvQr,
  getDefaultQrPayload,
  isDynamicQrProvider,
  parseRocketStaticMeta,
  renderQrDataUrl,
  validateEmvQr,
} from '../lib/emvQr';
import { getFriendlyBnError } from '../lib/firebase';
import { speakBn, stopVoice, useVoiceEnabled } from '../lib/voiceGuide';
import type { CashOutSetting, StaticQRCode } from '../lib/types';
import { NumericKeypad } from './NumericKeypad';

interface CashOutFlowModalProps {
  setting: CashOutSetting;
  qrCode?: StaticQRCode;
  sessionToken: string;
  onClose: () => void;
  onSubmitted: (txId: string) => void;
}

const CASHOUT_PRESETS = [500, 1000, 2000, 3000, 5000, 10000];

export const CashOutFlowModal: React.FC<CashOutFlowModalProps> = ({
  setting,
  qrCode,
  sessionToken,
  onClose,
  onSubmitted,
}) => {
  const [step, setStep] = useState<'INPUT' | 'QR_CONFIRM'>('INPUT');
  const [mobileInput, setMobileInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [activeField, setActiveField] = useState<'MOBILE' | 'AMOUNT'>('MOBILE');
  const [useNativeKeyboard, setUseNativeKeyboard] = useState(false);
  const [paidCheck, setPaidCheck] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState('');
  const [dynamicQrError, setDynamicQrError] = useState('');
  const [dynamicQrLoading, setDynamicQrLoading] = useState(false);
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

  // Whole-taka calculation displayed to customer (NEVER show paisa/decimals to customers!)
  const calc = useMemo(
    () =>
      calculateCashOutCharge(
        numericAmount,
        setting.chargePerThousand,
        setting.roundingMethod
      ),
    [numericAmount, setting.chargePerThousand, setting.roundingMethod]
  );

  const presets = CASHOUT_PRESETS.filter(
    (v) => v >= setting.minAmount && v <= setting.maxAmount
  );

  // Dynamic EMVCo/BanglaQR enabled for bKash & Nagad by default; Rocket uses exact proprietary static QR
  const dynamicCapable = isDynamicQrProvider(setting.providerId);
  const isDynamicMode = dynamicCapable && qrCode?.useDynamicQr !== false;
  const defaultPayload = getDefaultQrPayload(setting.providerId);
  const dynamicBasePayload = isDynamicMode
    ? (qrCode?.dynamicQrPayload && qrCode.dynamicQrPayload.trim()) || defaultPayload
    : '';
  const staticRawPayload =
    !isDynamicMode && !qrCode?.qrImageUrl && setting.providerId === 'rocket'
      ? (qrCode?.dynamicQrPayload && qrCode.dynamicQrPayload.trim()) || defaultPayload
      : '';

  const dynamicMeta = useMemo(
    () => (dynamicBasePayload ? validateEmvQr(dynamicBasePayload) : null),
    [dynamicBasePayload]
  );
  const rocketMeta = useMemo(
    () => (staticRawPayload ? parseRocketStaticMeta(staticRawPayload) : null),
    [staticRawPayload]
  );

  useEffect(() => {
    if (step !== 'QR_CONFIRM') {
      setDynamicQrDataUrl('');
      setDynamicQrError('');
      setDynamicQrLoading(false);
      return;
    }

    // Dynamic QR path (bKash & Nagad)
    if (isDynamicMode) {
      if (calc.totalPayable <= 0) {
        setDynamicQrDataUrl('');
        setDynamicQrError('');
        setDynamicQrLoading(false);
        return;
      }
      let cancelled = false;
      setDynamicQrLoading(true);
      setDynamicQrError('');
      try {
        const { payload } = buildDynamicEmvQr(dynamicBasePayload, calc.totalPayable);
        void renderQrDataUrl(payload, 360)
          .then((url) => {
            if (!cancelled) {
              setDynamicQrDataUrl(url);
              setDynamicQrLoading(false);
            }
          })
          .catch(() => {
            if (!cancelled) {
              setDynamicQrDataUrl('');
              setDynamicQrError('ডায়নামিক QR ছবি তৈরি করা যায়নি।');
              setDynamicQrLoading(false);
            }
          });
      } catch (err) {
        setDynamicQrDataUrl('');
        setDynamicQrError(err instanceof Error ? err.message : 'অবৈধ ডায়নামিক QR কনফিগারেশন।');
        setDynamicQrLoading(false);
      }
      return () => {
        cancelled = true;
      };
    }

    // Static raw payload QR path (Rocket proprietary string — preserved byte-for-byte)
    if (staticRawPayload) {
      let cancelled = false;
      setDynamicQrLoading(true);
      setDynamicQrError('');
      void renderQrDataUrl(staticRawPayload, 360)
        .then((url) => {
          if (!cancelled) {
            setDynamicQrDataUrl(url);
            setDynamicQrLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDynamicQrDataUrl('');
            setDynamicQrError('স্ট্যাটিক QR ছবি তৈরি করা যায়নি।');
            setDynamicQrLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    setDynamicQrDataUrl('');
    setDynamicQrError('');
    setDynamicQrLoading(false);
  }, [isDynamicMode, staticRawPayload, step, dynamicBasePayload, calc.totalPayable]);

  const hasDynamicQr = Boolean(isDynamicMode && dynamicQrDataUrl && !dynamicQrError);
  const hasGeneratedStaticQr = Boolean(!isDynamicMode && staticRawPayload && dynamicQrDataUrl && !dynamicQrError);
  const hasUploadedStaticQr = Boolean(qrCode && qrCode.active && qrCode.qrImageUrl && !qrImgFailed);
  const hasValidQr = hasDynamicQr || hasGeneratedStaticQr || hasUploadedStaticQr;
  const activeQrSrc = hasDynamicQr || hasGeneratedStaticQr ? dynamicQrDataUrl : qrCode?.qrImageUrl || '';
  const displayAccountName = hasDynamicQr
    ? dynamicMeta?.storeName || dynamicMeta?.merchantName || qrCode?.accountName || ''
    : hasGeneratedStaticQr
    ? rocketMeta?.merchantName || qrCode?.accountName || 'NOJIR STORE'
    : qrCode?.accountName || '';
  const displayAccountNumber = hasDynamicQr
    ? qrCode?.accountNumber || dynamicMeta?.mobile || ''
    : hasGeneratedStaticQr
    ? qrCode?.accountNumber || rocketMeta?.mobile || ''
    : qrCode?.accountNumber || '';

  // Voice instruction when opening Cash Out flow or reaching QR payment screen
  useEffect(() => {
    if (step === 'INPUT') {
      speakBn(
        `${setting.providerNameBn} ক্যাশ আউট করতে, যে নম্বর থেকে টাকা পাঠাবেন সেই ১১ ডিজিটের মোবাইল নম্বর দিন।`
      );
    } else if (step === 'QR_CONFIRM') {
      if (isDynamicMode) {
        speakBn(
          `আপনার ফোনের ${setting.providerNameBn} অ্যাপ দিয়ে কিউআর কোডটি স্ক্যান করুন। মোট ${formatWholeTaka(
            calc.totalPayable
          )} টাকা অটোমেটিক বসে যাবে। পেমেন্ট সম্পন্ন করে টিক চিহ্ন দিয়ে জমা দিন।`
        );
      } else {
        speakBn(
          `আপনার ফোনের ${setting.providerNameBn} অ্যাপ দিয়ে কিউআর কোডটি স্ক্যান করে মোট ${formatWholeTaka(
            calc.totalPayable
          )} টাকা পেমেন্ট সম্পন্ন করুন। আপনি হাতে পাবেন ${formatWholeTaka(
            calc.cashPayoutAmount
          )} টাকা।`
        );
      }
    }
    return () => {
      stopVoice();
    };
  }, [step, setting.providerNameBn, isDynamicMode, calc.totalPayable, calc.cashPayoutAmount]);

  // Speak amount prompt once after 11-digit mobile number is entered
  useEffect(() => {
    if (step === 'INPUT' && cleanMobile.length === 11 && !amountInput && !spokenAmountPromptRef.current) {
      spokenAmountPromptRef.current = true;
      speakBn('নম্বর নেওয়া হয়েছে। এবার কত টাকা ক্যাশ আউট করতে চান তা লিখুন।');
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
    if (activeField === 'MOBILE') setMobileInput((prev) => prev.slice(0, -1));
    else setAmountInput((prev) => prev.slice(0, -1));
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
      const msg = 'যে নম্বর থেকে ক্যাশ আউট করবেন সেই ১১ ডিজিটের সঠিক মোবাইল নম্বর দিন।';
      setError(msg);
      speakBn(msg);
      mobileInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!numericAmount || numericAmount < setting.minAmount || numericAmount > setting.maxAmount) {
      setActiveField('AMOUNT');
      const msg = `ক্যাশ আউটের পরিমাণ ${formatWholeTaka(setting.minAmount)} টাকা থেকে ${formatWholeTaka(
        setting.maxAmount
      )} টাকার মধ্যে হতে হবে।`;
      setError(msg);
      speakBn(msg);
      amountInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setPaidCheck(false);
    setStep('QR_CONFIRM');
    scrollTopSmooth();
  };

  const handleSubmit = async () => {
    if (!hasValidQr) {
      const msg = 'এই সেবাদানকারীর QR কোড বর্তমানে প্রস্তুত নয়। অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন।';
      setError(msg);
      speakBn(msg);
      return;
    }
    if (!paidCheck) {
      const msg = 'পেমেন্ট সম্পন্ন করার নিশ্চয়তা টিক চিহ্ন দিয়ে অনুরোধ জমা দিন।';
      setError(msg);
      speakBn(msg);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const txId = await submitCustomerTransaction({
        kind: 'CASHOUT',
        setting,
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
          background: `linear-gradient(135deg, #022c22 0%, ${setting.brandColor} 145%)`,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={step === 'QR_CONFIRM' ? () => { setError(''); setStep('INPUT'); scrollTopSmooth(); } : onClose}
            disabled={submitting}
            aria-label="পিছনে যান"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <ProviderLogo
            logoKey={setting.providerId}
            nameBn={setting.providerNameBn}
            brandColor={setting.brandColor}
            size="sm"
            className="ring-2 ring-white/40 shrink-0"
          />
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold truncate leading-tight">
              {setting.providerNameBn}
            </h3>
            <p className="text-[11px] text-white/85 font-medium truncate leading-tight">
              {isDynamicMode ? 'ক্যাশ আউট (ডায়নামিক QR)' : 'ক্যাশ আউট (স্ট্যাটিক QR)'}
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
              {setting.instructionsBn && (
                <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200/70 rounded-xl px-3 py-2 leading-snug">
                  {setting.instructionsBn}
                </p>
              )}

              <div className="bg-white rounded-2xl border border-emerald-900/10 p-3 sm:p-4 space-y-2.5 shadow-xs">
                <div>
                  <label
                    htmlFor="cashout-mobile"
                    className="block text-xs font-bold text-[#0f1f18] mb-1"
                  >
                    যে নম্বর থেকে ক্যাশ আউট করবেন
                  </label>
                  <input
                    ref={mobileInputRef}
                    id="cashout-mobile"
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
                      মোবাইল নম্বর:{' '}
                      <strong className="text-emerald-800">{formatMobileBn(cleanMobile)}</strong> (
                      {formatWholeTaka(cleanMobile.length)} / ১১ ডিজিট)
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="cashout-amount"
                    className="block text-xs font-bold text-[#0f1f18] mb-1"
                  >
                    কত টাকা ক্যাশ আউট করতে চান? (নগদ গ্রহণ)
                  </label>
                  <div className="relative">
                    <input
                      ref={amountInputRef}
                      id="cashout-amount"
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
                      placeholder="যেমন: 5000"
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
                    সর্বনিম্ন {formatBdtBn(setting.minAmount)} · সর্বোচ্চ {formatBdtBn(setting.maxAmount)}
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

                {/* Whole-taka live summary preview (NO paisa/decimals!) */}
                {numericAmount >= setting.minAmount && numericAmount <= setting.maxAmount && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 space-y-0.5">
                    <p className="text-xs sm:text-sm font-bold text-emerald-950 tabular-nums leading-snug">
                      আপনার অ্যাকাউন্ট থেকে মোট {formatWholeTaka(calc.totalPayable)} টাকা কাটা হবে।
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-emerald-800 tabular-nums leading-snug">
                      আপনি হাতে পাবেন {formatWholeTaka(calc.cashPayoutAmount)} টাকা।
                    </p>
                  </div>
                )}
              </div>

              {/* Built-in always-numeric Kiosk Keypad */}
              {!useNativeKeyboard ? (
                <NumericKeypad
                  activeLabel={activeField === 'MOBILE' ? 'মোবাইল নম্বর' : 'ক্যাশ আউটের পরিমাণ'}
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
                className="w-full h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-sm sm:text-base font-bold transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <QrCode className="w-5 h-5" />
                QR কোড ও চূড়ান্ত হিসাব দেখুন
              </button>
            </form>
          ) : (
            <div className="bg-white rounded-2xl border border-emerald-900/10 p-4 sm:p-5 shadow-xs space-y-3.5">
              {/* Prominent Whole-Taka Customer Summary */}
              <div className="rounded-xl bg-emerald-900 text-white p-3.5 space-y-1 text-center">
                <p className="text-sm sm:text-base font-bold tabular-nums leading-snug">
                  আপনার অ্যাকাউন্ট থেকে মোট {formatWholeTaka(calc.totalPayable)} টাকা কাটা হবে।
                </p>
                <p className="text-xs sm:text-sm font-semibold text-emerald-200 tabular-nums">
                  আপনি হাতে পাবেন {formatWholeTaka(calc.cashPayoutAmount)} টাকা।
                </p>
                <p className="text-[11px] text-emerald-100/80 pt-0.5 tabular-nums">
                  নম্বর: {formatMobileBn(cleanMobile)}
                </p>
              </div>

              {/* Dynamic / Static QR Code Display */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-center">
                {dynamicQrLoading ? (
                  <div className="py-10 px-4 flex flex-col items-center gap-2 text-emerald-800">
                    <Loader2 className="w-7 h-7 animate-spin" />
                    <p className="text-xs font-bold">
                      {isDynamicMode
                        ? `${formatWholeTaka(calc.totalPayable)} টাকার ডায়নামিক QR তৈরি হচ্ছে...`
                        : `${setting.providerNameBn} স্ট্যাটিক QR তৈরি হচ্ছে...`}
                    </p>
                  </div>
                ) : hasValidQr ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-semibold text-slate-700">
                      <span>
                        {displayAccountName}
                        {displayAccountNumber ? ` · ${formatMobileBn(displayAccountNumber)}` : ''}
                      </span>
                      {hasDynamicQr && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                          <Sparkles className="w-3 h-3" />
                          অটো পরিমাণ: {formatWholeTaka(calc.totalPayable)} ৳
                        </span>
                      )}
                    </div>
                    <div className="mx-auto w-56 h-56 sm:w-64 sm:h-64 rounded-2xl bg-white border border-slate-200 p-2 flex items-center justify-center shadow-xs">
                      <img
                        src={activeQrSrc}
                        alt={
                          hasDynamicQr
                            ? `${setting.providerNameBn} ডায়নামিক BanglaQR কোড`
                            : `${setting.providerNameBn} স্ট্যাটিক QR কোড`
                        }
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                        onError={() => {
                          if (!hasDynamicQr) setQrImgFailed(true);
                        }}
                      />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                      {hasDynamicQr
                        ? `আপনার নিজের ফোনে ${setting.providerNameBn} অ্যাপ খুলে উপরের QR কোডটি স্ক্যান করলেই মোট ${formatWholeTaka(
                            calc.totalPayable
                          )} টাকা অটোমেটিক বসে যাবে। পেমেন্ট সম্পন্ন করুন।`
                        : qrCode?.instructionsBn ||
                          `আপনার নিজের ফোনে ${setting.providerNameBn} অ্যাপ খুলে উপরের QR কোডটি স্ক্যান করুন এবং মোট ${formatWholeTaka(
                            calc.totalPayable
                          )} টাকা পেমেন্ট সম্পন্ন করুন।`}
                    </p>
                  </div>
                ) : (
                  <div className="py-8 px-4 space-y-2">
                    <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                      <QrCode className="w-7 h-7" />
                    </div>
                    <p className="text-base font-bold text-slate-900">
                      {setting.providerNameBn} QR কোড বর্তমানে যুক্ত করা হয়নি
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {dynamicQrError
                        ? dynamicQrError
                        : `অনুগ্রহ করে দোকানদারকে অ্যাডমিন প্যানেল থেকে ${setting.providerNameBn} QR কোড আপলোড করতে বলুন।`}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900 leading-relaxed">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  পেমেন্ট স্বয়ংক্রিয়ভাবে যাচাই হয় না। আপনি পেমেন্ট সম্পন্ন করে অনুরোধ পাঠানোর পর দোকানদার যাচাই করে আপনাকে নগদ টাকা প্রদান করবেন।
                </span>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 cursor-pointer select-none min-h-[56px]">
                <input
                  type="checkbox"
                  checked={paidCheck}
                  disabled={!hasValidQr}
                  onChange={(e) => {
                    setError('');
                    setPaidCheck(e.target.checked);
                  }}
                  className="mt-1 w-5 h-5 accent-emerald-700 rounded shrink-0"
                />
                <span className="text-sm font-semibold text-emerald-950 leading-snug">
                  আমি QR কোড স্ক্যান করে মোট {formatWholeTaka(calc.totalPayable)} টাকা পেমেন্ট সম্পন্ন করেছি এবং ক্যাশ আউট অনুরোধ জমা দিচ্ছি।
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
                  disabled={submitting || !paidCheck || !hasValidQr}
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
                      ক্যাশ আউট অনুরোধ জমা দিন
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
