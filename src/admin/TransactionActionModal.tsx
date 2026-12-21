import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ProviderLogo } from '../components/ProviderLogo';
import {
  copyToClipboard,
  formatBdtBn,
  formatDateTimeBn,
  formatExactAmountBn,
  formatMobileBn,
} from '../lib/bn';
import {
  ROUNDING_LABELS_BN,
  STATUS_LABELS_BN,
  STATUS_STYLES,
  TERMINAL_STATUSES,
} from '../lib/constants';
import { deleteTransaction, transitionTransactionStatus } from '../lib/db';
import { getFriendlyBnError } from '../lib/firebase';
import type { TransactionRecord, TransactionStatus } from '../lib/types';

interface TransactionActionModalProps {
  tx: TransactionRecord;
  adminUid: string;
  adminEmail: string;
  onClose: () => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const TransactionActionModal: React.FC<TransactionActionModalProps> = ({
  tx,
  adminUid,
  adminEmail,
  onClose,
  onToast,
}) => {
  const isCashOut = tx.serviceCategory === 'CASHOUT';
  const isTerminal = (TERMINAL_STATUSES as readonly string[]).includes(tx.status);

  const [paymentVerified, setPaymentVerified] = useState(tx.paymentVerifiedManually || false);
  const [cashDelivered, setCashDelivered] = useState(tx.cashDeliveryConfirmed || false);
  const [externalRef, setExternalRef] = useState(tx.externalRef || '');
  const [rejectReason, setRejectReason] = useState(tx.rejectReason || '');
  const [busyStatus, setBusyStatus] = useState<TransactionStatus | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setError('');
    setDeleting(true);
    try {
      await deleteTransaction(tx.transactionId, adminUid, adminEmail);
      onToast(`লেনদেন (${tx.transactionId}) স্থায়ীভাবে ডিলিট করা হয়েছে এবং মোট হিসাব আপডেট হয়েছে।`);
      onClose();
    } catch (err) {
      setError(getFriendlyBnError(err));
      setDeleting(false);
    }
  };

  const handleCopy = async (text: string, msg: string) => {
    const ok = await copyToClipboard(text);
    onToast(ok ? msg : 'কপি করা সম্ভব হয়নি।', ok ? 'success' : 'error');
  };

  const fullDetails = [
    `ট্রানজেকশন আইডি: ${tx.transactionId}`,
    `সেবা: ${tx.serviceTypeLabelBn} (${tx.providerNameBn})`,
    `মোবাইল নম্বর: ${tx.mobileNumber}`,
    isCashOut
      ? `নগদ প্রদান: ${tx.cashPayoutAmount} টাকা | চার্জ: ${tx.chargeRounded} টাকা | মোট পেমেন্ট: ${tx.totalPayable} টাকা`
      : `টাকার পরিমাণ: ${tx.amount} টাকা`,
    `অবস্থা: ${STATUS_LABELS_BN[tx.status] || tx.status}`,
  ].join('\n');

  const runTransition = async (newStatus: TransactionStatus) => {
    setError('');
    if (newStatus === 'SUCCESS' && isCashOut && (!paymentVerified || !cashDelivered)) {
      setError('পেমেন্ট যাচাই ও নগদ টাকা প্রদানের নিশ্চয়তা টিক চিহ্ন দেওয়া বাধ্যতামূলক।');
      return;
    }
    setBusyStatus(newStatus);
    try {
      await transitionTransactionStatus({
        transactionId: tx.transactionId,
        newStatus,
        adminUid,
        adminEmail,
        externalRef,
        rejectReason:
          newStatus === 'REJECTED' || newStatus === 'FAILED' || newStatus === 'CANCELLED'
            ? rejectReason
            : undefined,
        paymentVerifiedManually: isCashOut ? paymentVerified : tx.paymentVerifiedManually,
        cashDeliveryConfirmed: isCashOut ? cashDelivered : tx.cashDeliveryConfirmed,
        note: `${tx.providerNameBn} (${tx.serviceTypeLabelBn}) → ${STATUS_LABELS_BN[newStatus]}`,
      });
      onToast(`লেনদেনটি "${STATUS_LABELS_BN[newStatus]}" হিসেবে সংরক্ষিত হয়েছে।`);
      onClose();
    } catch (err) {
      setError(getFriendlyBnError(err));
      setBusyStatus(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-fade-up">
        {/* Header */}
        <div className="px-6 py-4 bg-emerald-950 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ProviderLogo
              logoKey={tx.providerId}
              nameBn={tx.providerNameBn}
              brandColor={tx.providerColor}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-xs text-emerald-200 truncate">{tx.serviceTypeLabelBn}</p>
              <h3 className="text-lg font-bold truncate">
                {tx.providerNameBn} — <span className="font-mono">{tx.transactionId}</span>
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Status & Timestamp */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>অনুরোধের সময়: {formatDateTimeBn(tx.createdAt)}</span>
            </div>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                STATUS_STYLES[tx.status] || 'bg-slate-100 text-slate-700'
              }`}
            >
              {STATUS_LABELS_BN[tx.status] || tx.status}
            </span>
          </div>

          {/* Core Details Grid */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-xs text-slate-500">কাস্টমার মোবাইল নম্বর</p>
              <p className="text-xl font-extrabold text-[#0f1f18] tabular-nums mt-1">
                {formatMobileBn(tx.mobileNumber)}
              </p>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{tx.mobileNumber}</p>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
              <p className="text-xs text-emerald-800">
                {isCashOut ? 'কাস্টমারকে নগদ প্রদান' : 'লেনদেনের পরিমাণ'}
              </p>
              <p className="text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {formatBdtBn(isCashOut ? tx.cashPayoutAmount : tx.amount)}
              </p>
            </div>
          </div>

          {/* Admin-Only Exact Cash Out Breakdown */}
          {isCashOut && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2 text-sm">
              <div className="flex items-center gap-2 font-bold text-emerald-950 pb-2 border-b border-emerald-200/60">
                <Banknote className="w-4 h-4 text-emerald-700" />
                <span>ক্যাশ আউট চার্জের বিস্তারিত হিসাব (অ্যাডমিন ভিউ)</span>
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs sm:text-sm">
                <span className="text-slate-600">প্রতি হাজারে চার্জ হার (স্ন্যাপশট):</span>
                <span className="text-right font-semibold tabular-nums">
                  {formatExactAmountBn(tx.chargePerThousandSnapshot, 2)} টাকা
                </span>
                <span className="text-slate-600">রাউন্ডিং পদ্ধতি:</span>
                <span className="text-right font-medium">
                  {ROUNDING_LABELS_BN[tx.roundingMethodSnapshot] || tx.roundingMethodSnapshot}
                </span>
                <span className="text-slate-600">মূল হিসাবকৃত চার্জ (দশমিকসহ):</span>
                <span className="text-right font-semibold tabular-nums">
                  {formatExactAmountBn(tx.chargeOriginal, 4)} টাকা
                </span>
                <span className="text-slate-600">প্রযোজ্য পূর্ণ চার্জ:</span>
                <span className="text-right font-bold text-emerald-900 tabular-nums">
                  {formatBdtBn(tx.chargeRounded)}
                </span>
                <span className="text-slate-800 font-bold pt-1 border-t border-emerald-200">
                  মোট প্রাপ্ত পেমেন্ট (অ্যাকাউন্ট থেকে কাটা):
                </span>
                <span className="text-right font-extrabold text-emerald-950 tabular-nums pt-1 border-t border-emerald-200">
                  {formatBdtBn(tx.totalPayable)}
                </span>
              </div>
            </div>
          )}

          {/* Copy Controls */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy(tx.mobileNumber, 'মোবাইল নম্বর কপি হয়েছে।')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              মোবাইল নম্বর কপি
            </button>
            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  String(isCashOut ? tx.cashPayoutAmount : tx.amount),
                  'টাকার পরিমাণ কপি হয়েছে।'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              টাকার পরিমাণ কপি
            </button>
            <button
              type="button"
              onClick={() => void handleCopy(fullDetails, 'লেনদেনের তথ্য কপি হয়েছে।')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              সম্পূর্ণ তথ্য কপি
            </button>
          </div>

          {!isTerminal ? (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    এক্সটারনাল TrxID / রেফারেন্স (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: BKA1234XYZ"
                    value={externalRef}
                    onChange={(e) => setExternalRef(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    বাতিল বা ব্যর্থতার কারণ (প্রয়োজনে)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: নম্বর ভুল / পেমেন্ট পাওয়া যায়নি"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none text-sm"
                  />
                </div>
              </div>

              {/* Mandatory Manual Cash Out Verification Checkboxes */}
              {isCashOut ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>ক্যাশ আউট অনুমোদনের বাধ্যতামূলক ধাপ</span>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer text-sm text-amber-950">
                    <input
                      type="checkbox"
                      checked={paymentVerified && cashDelivered}
                      onChange={(e) => {
                        setPaymentVerified(e.target.checked);
                        setCashDelivered(e.target.checked);
                        setError('');
                      }}
                      className="mt-1 w-4 h-4 accent-emerald-700 shrink-0"
                    />
                    <span className="font-semibold leading-snug">
                      পেমেন্ট যাচাই করেছি এবং কাস্টমারকে নগদ টাকা প্রদান করেছি।
                    </span>
                  </label>
                </div>
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed">
                  সতর্কতা: শুধুমাত্র নগদ গ্রহণ মানেই লেনদেন সম্পন্ন নয়। এজেন্ট/প্রোভাইডার অ্যাপ থেকে লেনদেনটি সম্পূর্ণ করে নিশ্চিত হওয়ার পরই <strong>সফল ও অনুমোদন</strong> বাটনে ক্লিক করুন।
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Primary Workflow Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                {!isCashOut && tx.status === 'PENDING' && (
                  <button
                    type="button"
                    disabled={Boolean(busyStatus)}
                    onClick={() => void runTransition('CASH_RECEIVED')}
                    className="h-11 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    নগদ গ্রহণ হয়েছে
                  </button>
                )}
                {tx.status !== 'PROCESSING' && (
                  <button
                    type="button"
                    disabled={Boolean(busyStatus)}
                    onClick={() => void runTransition('PROCESSING')}
                    className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    প্রক্রিয়াধীন দেখান
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(busyStatus)}
                  onClick={() => void runTransition('REJECTED')}
                  className="h-11 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  বাতিল করুন
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyStatus)}
                  onClick={() => void runTransition('FAILED')}
                  className="h-11 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  ব্যর্থ চিহ্নিত করুন
                </button>
              </div>

              <button
                type="button"
                disabled={
                  Boolean(busyStatus) || (isCashOut && (!paymentVerified || !cashDelivered))
                }
                onClick={() => void runTransition('SUCCESS')}
                className="w-full h-13 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-base flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {busyStatus === 'SUCCESS' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    অনুমোদন হচ্ছে...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    {isCashOut ? 'অনুমোদন ও সম্পন্ন করুন (Approve & Complete)' : 'সফল ও সম্পন্ন করুন'}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-600 space-y-1">
              <p className="font-bold text-slate-900">এই লেনদেনটি চূড়ান্তভাবে সম্পন্ন/বন্ধ হয়েছে।</p>
              {tx.adminEmail && <p className="text-xs">সম্পাদনকারী অ্যাডমিন: {tx.adminEmail}</p>}
              {tx.externalRef && <p className="text-xs font-mono">রেফারেন্স: {tx.externalRef}</p>}
              {tx.rejectReason && <p className="text-xs text-rose-700">কারণ: {tx.rejectReason}</p>}
              {tx.completedAt && (
                <p className="text-xs">সমাপ্তির সময়: {formatDateTimeBn(tx.completedAt)}</p>
              )}
            </div>
          )}

          {/* Delete Erroneous Transaction Section */}
          <div className="pt-3 border-t border-slate-100">
            {!confirmDelete ? (
              <button
                type="button"
                disabled={Boolean(busyStatus) || deleting}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                ভুল লেনদেন ডিলিট করুন
              </button>
            ) : (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-semibold text-rose-900">
                  নিশ্চিত? ডিলিট করলে মোট লেনদেন ও রিপোর্ট থেকেও বাদ যাবে।
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="h-9 px-3 rounded-lg bg-white border border-rose-200 text-slate-700 text-xs font-bold"
                  >
                    না
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="h-9 px-3 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {deleting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ডিলিট হচ্ছে...
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        হ্যাঁ, ডিলিট করুন
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
