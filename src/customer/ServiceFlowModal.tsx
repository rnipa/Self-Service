import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, ShieldAlert, X } from 'lucide-react';
import { ProviderLogo } from '../components/ProviderLogo';
import {
  formatBdtBn,
  formatMobileBn,
  formatWholeTaka,
  isValidBdMobile,
  normalizeMobile,
  toEnDigits,
} from '../lib/bn';
import { getFriendlyBnError } from '../lib/firebase';
import { submitCustomerTransaction } from '../lib/db';
import type { ServiceProvider } from '../lib/types';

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
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cleanMobile = normalizeMobile(mobileInput);
  const numericAmount = useMemo(() => {
    const cleaned = toEnDigits(amountInput).replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }, [amountInput]);

  const presets = (provider.category === 'RECHARGE' ? RECHARGE_PRESETS : MFS_PRESETS).filter(
    (v) => v >= provider.minAmount && v <= provider.maxAmount
  );

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidBdMobile(cleanMobile)) {
      setError('সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      return;
    }
    if (!numericAmount || numericAmount < provider.minAmount || numericAmount > provider.maxAmount) {
      setError(
        `টাকার পরিমাণ ${formatWholeTaka(provider.minAmount)} টাকা থেকে ${formatWholeTaka(
          provider.maxAmount
        )} টাকার মধ্যে হতে হবে।`
      );
      return;
    }
    setConfirmedCheck(false);
    setStep('CONFIRM');
  };

  const handleSubmit = async () => {
    if (!confirmedCheck) {
      setError('অনুরোধ পাঠানোর আগে তথ্য যাচাইয়ের নিশ্চয়তা টিক চিহ্ন দিন।');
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
    <div className="fixed inset-0 z-50 bg-emerald-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94vh] flex flex-col animate-fade-up">
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between text-white shrink-0"
          style={{
            background: `linear-gradient(135deg, #064e3b 0%, ${provider.brandColor} 145%)`,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <ProviderLogo
              logoKey={provider.logoKey || provider.id}
              logoUrl={provider.logoUrl}
              nameBn={provider.nameBn}
              brandColor={provider.brandColor}
              size="md"
              className="ring-2 ring-white/40"
            />
            <div className="min-w-0">
              <p className="text-xs text-white/85 font-medium truncate">
                {provider.serviceTypeLabelBn}
              </p>
              <h3 className="text-xl font-bold truncate">{provider.nameBn}</h3>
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
              {provider.instructionsBn && (
                <p className="text-sm text-emerald-900 bg-emerald-50 rounded-2xl px-4 py-3 leading-relaxed">
                  {provider.instructionsBn}
                </p>
              )}

              <div>
                <label
                  htmlFor="kiosk-mobile"
                  className="block text-sm font-bold text-[#0f1f18] mb-2"
                >
                  মোবাইল নম্বর লিখুন (১১ ডিজিট)
                </label>
                <input
                  id="kiosk-mobile"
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
                    আপনি লিখেছেন: <strong className="text-emerald-800">{formatMobileBn(cleanMobile)}</strong>{' '}
                    ({formatWholeTaka(cleanMobile.length)} / ১১ ডিজিট)
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="kiosk-amount"
                  className="block text-sm font-bold text-[#0f1f18] mb-2"
                >
                  টাকার পরিমাণ (শুধুমাত্র পূর্ণ টাকা)
                </label>
                <div className="relative">
                  <input
                    id="kiosk-amount"
                    type="tel"
                    inputMode="numeric"
                    placeholder="যেমন: 500"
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
                  সর্বনিম্ন {formatBdtBn(provider.minAmount)} · সর্বোচ্চ {formatBdtBn(provider.maxAmount)}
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
                className="w-full h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-base font-bold transition-all shadow-sm"
              >
                পরবর্তী ধাপে যান
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="text-center">
                <h4 className="text-lg font-bold text-[#0f1f18]">
                  অনুরোধ জমা দেওয়ার আগে তথ্য মিলিয়ে নিন
                </h4>
                <p className="text-sm text-slate-500 mt-1">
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
