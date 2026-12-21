import React, { useMemo } from 'react';
import { Bell, CheckCircle2, Copy, Volume2 } from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import {
  copyToClipboard,
  formatBdtBn,
  formatDateTimeBn,
  formatMobileBn,
  playNotificationChime,
} from '../../lib/bn';
import { STATUS_LABELS_BN, STATUS_STYLES, TERMINAL_STATUSES } from '../../lib/constants';
import type { TransactionRecord } from '../../lib/types';

interface RequestsViewProps {
  transactions: TransactionRecord[];
  onSelectTx: (tx: TransactionRecord) => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const RequestsView: React.FC<RequestsViewProps> = ({
  transactions,
  onSelectTx,
  onToast,
}) => {
  const activeRequests = useMemo(
    () =>
      transactions.filter(
        (t) => !(TERMINAL_STATUSES as readonly string[]).includes(t.status)
      ),
    [transactions]
  );

  const handleCopy = async (text: string, feedback: string) => {
    const ok = await copyToClipboard(text);
    onToast(ok ? feedback : 'কপি করা যায়নি।', ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">নতুন রিকোয়েস্ট কিউ</h2>
          <p className="text-sm text-slate-500">
            কাস্টমার ডিসপ্লে থেকে আসা চলমান অনুরোধগুলো রিয়েল-টাইমে এখানে প্রদর্শিত হয়।
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            playNotificationChime();
            onToast('নোটিফিকেশন সাউন্ড চালু আছে।');
          }}
          className="h-10 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
        >
          <Volume2 className="w-4 h-4 text-emerald-700" />
          সাউন্ড টেস্ট করুন
        </button>
      </div>

      {activeRequests.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-3">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-[#0f1f18]">কোনো অপেক্ষমাণ রিকোয়েস্ট নেই</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            নতুন কোনো লেনদেন বা ক্যাশ আউট অনুরোধ জমা পড়ার সাথে সাথে এখানে শব্দ ও নোটিফিকেশনসহ প্রদর্শিত হবে।
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {activeRequests.map((tx) => {
            const isCashOut = tx.serviceCategory === 'CASHOUT';
            const fullDetails = `আইডি: ${tx.transactionId}\nসেবা: ${tx.serviceTypeLabelBn} (${tx.providerNameBn})\nনম্বর: ${tx.mobileNumber}\n${
              isCashOut
                ? `নগদ প্রদান: ${tx.cashPayoutAmount} টাকা | চার্জ: ${tx.chargeRounded} টাকা | মোট পেমেন্ট: ${tx.totalPayable} টাকা`
                : `পরিমাণ: ${tx.amount} টাকা`
            }`;

            return (
              <div
                key={tx.transactionId}
                className="rounded-3xl bg-white border-2 border-emerald-400/70 p-5 sm:p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProviderLogo
                      logoKey={tx.providerId}
                      nameBn={tx.providerNameBn}
                      brandColor={tx.providerColor}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-emerald-800 font-semibold">
                        <Bell className="w-3.5 h-3.5" />
                        <span>{tx.serviceTypeLabelBn}</span>
                        <span>·</span>
                        <span className="font-mono">{tx.transactionId}</span>
                      </div>
                      <h3 className="text-xl font-extrabold text-[#0f1f18]">
                        {tx.providerNameBn}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        সময়: {formatDateTimeBn(tx.createdAt)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      STATUS_STYLES[tx.status] || 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {STATUS_LABELS_BN[tx.status] || tx.status}
                  </span>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">মোবাইল নম্বর</p>
                    <p className="text-lg font-extrabold text-[#0f1f18] tabular-nums">
                      {formatMobileBn(tx.mobileNumber)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">
                      {isCashOut ? 'কাস্টমার নগদ পাবেন' : 'টাকার পরিমাণ'}
                    </p>
                    <p className="text-lg font-extrabold text-emerald-800 tabular-nums">
                      {formatBdtBn(isCashOut ? tx.cashPayoutAmount : tx.amount)}
                    </p>
                  </div>
                  {isCashOut && (
                    <div>
                      <p className="text-xs text-slate-500">চার্জ ও মোট পেমেন্ট</p>
                      <p className="text-sm font-bold text-[#0f1f18] tabular-nums">
                        {formatBdtBn(tx.totalPayable)}{' '}
                        <span className="text-xs text-slate-500 font-medium">
                          (চার্জ {formatBdtBn(tx.chargeRounded)})
                        </span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(tx.mobileNumber, 'মোবাইল নম্বর কপি হয়েছে।')}
                      className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center gap-1.5"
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
                      className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      টাকার পরিমাণ কপি
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(fullDetails, 'লেনদেনের তথ্য কপি হয়েছে।')}
                      className="h-10 px-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-900 flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      সম্পূর্ণ তথ্য কপি
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTx(tx)}
                    className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors whitespace-nowrap"
                  >
                    যাচাই ও অনুমোদন করুন
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
