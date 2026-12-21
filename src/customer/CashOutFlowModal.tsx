import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  QrCode,
  ShieldAlert,
  X,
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
import { getFriendlyBnError } from '../lib/firebase';
import type { CashOutSetting, StaticQRCode } from '../lib/types';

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
  const [paidCheck, setPaidCheck] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  const hasValidQr = Boolean(qrCode && qrCode.active && qrCode.qrImageUrl && !qrImgFailed);

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidBdMobile(cleanMobile)) {
      setError('যে নম্বর থেকে ক্যাশ আউট করবেন সেই ১১ ডিজিটের সঠিক মোবাইল নম্বর দিন।');
      return;
    }
    if (!numericAmount || numericAmount < setting.minAmount || numericAmount > setting.maxAmount) {
      setError(
        `ক্যাশ আউটের পরিমাণ ${formatWholeTaka(setting.minAmount)} টাকা থেকে ${formatWholeTaka(
          setting.maxAmount
        )} টাকার মধ্যে হতে হবে।`
      );
      return;
    }
    setPaidCheck(false);
    setStep('QR_CONFIRM');
  };

  const handleSubmit = async () => {
    if (!hasValidQr) {
      setError('এই সেবাদানকারীর QR কোড বর্তমানে প্রস্তুত নয়। অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন।');
      return;
    }
    if (!paidCheck) {
      setError('পেমেন্ট সম্পন্ন করার নিশ্চয়তা টিক চিহ্ন দিয়ে অনুরোধ জমা দিন।');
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
    <div className="fixed inset-0 z-50 bg-emerald-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[95vh] flex flex-col animate-fade-up">
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between text-white shrink-0"
          style={{
            background: `linear-gradient(135deg, #022c22 0%, ${setting.brandColor} 145%)`,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <ProviderLogo
              logoKey={setting.providerId}
              nameBn={setting.providerNameBn}
              brandColor={setting.brandColor}
              size="md"
              className="ring-2 ring-white/40"
            />
            <div className="min-w-0">
              <p className="text-xs text-white/85 font-medium truncate">
                ক্যাশ আউট (স্ট্যাটিক QR)
              </p>
              <h3 className="text-xl font-bold truncate">{setting.providerNameBn}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="বন্ধ করুন"
            className="w-11 h-11 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {step === 'INPUT' ? (
            <form onSubmit={handleNext} className="space-y-5">
              {setting.instructionsBn && (
                <p className="text-sm text-emerald-900 bg-emerald-50 rounded-2xl px-4 py-3 leading-relaxed">
                  {setting.instructionsBn}
                </p>
              )}

              <div>
                <label
                  htmlFor="cashout-mobile"
                  className="block text-sm font-bold text-[#0f1f18] mb-2"
                >
                  যে নম্বর থেকে ক্যাশ আউট করবেন
                </label>
                <input
                  id="cashout-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  placeholder="01XXXXXXXXX"
                  value={mobileInput}
                  onChange={(e) => {
                    setError('');
                    setMobileInput(normalizeMobile(e.target.value));
                  }}
                  className="w-full h-14 px-4 rounded-2xl border-2 border-slate-200 focus:border-emerald-600 focus:outline-none text-2xl font-bold tracking-wider text-[#0f1f18] tabular-nums bg-slate-50/60 focus:bg-white transition-colors"
                />
                {cleanMobile.length > 0 && (
                  <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                    মোবাইল নম্বর: <strong className="text-emerald-800">{formatMobileBn(cleanMobile)}</strong>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="cashout-amount"
                  className="block text-sm font-bold text-[#0f1f18] mb-2"
                >
                  কত টাকা ক্যাশ আউট করতে চান? (নগদ গ্রহণ)
                </label>
                <div className="relative">
                  <input
                    id="cashout-amount"
                    type="tel"
                    inputMode="numeric"
                    placeholder="যেমন: 5000"
                    value={amountInput}
                    onChange={(e) => {
                      setError('');
                      setAmountInput(toEnDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 6));
                    }}
                    className="w-full h-14 pl-4 pr-16 rounded-2xl border-2 border-slate-200 focus:border-emerald-600 focus:outline-none text-2xl font-bold text-[#0f1f18] tabular-nums bg-slate-50/60 focus:bg-white transition-colors"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-semibold text-slate-500">
                    টাকা
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  সর্বনিম্ন {formatBdtBn(setting.minAmount)} · সর্বোচ্চ {formatBdtBn(setting.maxAmount)}
                </p>

                {presets.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {presets.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setError('');
                          setAmountInput(String(val));
                        }}
                        className={`h-11 rounded-xl text-sm font-bold tabular-nums transition-colors ${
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
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
                  <p className="text-base font-bold text-emerald-950 tabular-nums leading-relaxed">
                    আপনার অ্যাকাউন্ট থেকে মোট {formatWholeTaka(calc.totalPayable)} টাকা কাটা হবে।
                  </p>
                  <p className="text-base font-bold text-emerald-800 tabular-nums leading-relaxed">
                    আপনি হাতে পাবেন {formatWholeTaka(calc.cashPayoutAmount)} টাকা।
                  </p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-base font-bold transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <QrCode className="w-5 h-5" />
                QR কোড ও চূড়ান্ত হিসাব দেখুন
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Prominent Whole-Taka Customer Summary */}
              <div className="rounded-2xl bg-emerald-900 text-white p-4 space-y-1.5 text-center">
                <p className="text-base sm:text-lg font-bold tabular-nums leading-snug">
                  আপনার অ্যাকাউন্ট থেকে মোট {formatWholeTaka(calc.totalPayable)} টাকা কাটা হবে।
                </p>
                <p className="text-sm sm:text-base font-semibold text-emerald-200 tabular-nums">
                  আপনি হাতে পাবেন {formatWholeTaka(calc.cashPayoutAmount)} টাকা।
                </p>
                <p className="text-xs text-emerald-100/80 pt-1 tabular-nums">
                  নম্বর: {formatMobileBn(cleanMobile)}
                </p>
              </div>

              {/* Static QR Code Display */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center">
                {hasValidQr && qrCode ? (
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-slate-600">
                      {qrCode.accountName}
                      {qrCode.accountNumber ? ` · ${formatMobileBn(qrCode.accountNumber)}` : ''}
                    </div>
                    <div className="mx-auto w-56 h-56 sm:w-64 sm:h-64 rounded-2xl bg-white border border-slate-200 p-3 flex items-center justify-center shadow-xs">
                      <img
                        src={qrCode.qrImageUrl}
                        alt={`${setting.providerNameBn} স্ট্যাটিক QR কোড`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                        onError={() => setQrImgFailed(true)}
                      />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                      {qrCode.instructionsBn ||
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
                      অনুগ্রহ করে দোকানদারকে অ্যাডমিন প্যানেল থেকে {setting.providerNameBn} স্ট্যাটিক QR কোড আপলোড করতে বলুন।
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
