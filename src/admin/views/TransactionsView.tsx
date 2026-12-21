import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, Loader2, Search, Trash2, X } from 'lucide-react';
import {
  csvEscape,
  formatBdtBn,
  formatDateTimeBn,
  formatExactAmountBn,
  formatWholeTaka,
  toDate,
} from '../../lib/bn';
import {
  CATEGORY_LABELS_BN,
  STATUS_LABELS_BN,
  STATUS_STYLES,
} from '../../lib/constants';
import { deleteTransaction } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import type { ServiceProvider, TransactionRecord } from '../../lib/types';

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  services: ServiceProvider[];
  adminUid: string;
  adminEmail: string;
  onSelectTx: (tx: TransactionRecord) => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  services,
  adminUid,
  adminEmail,
  onSelectTx,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [providerFilter, setProviderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDateVal, setToDateVal] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TransactionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTransaction(deleteTarget.transactionId, adminUid, adminEmail);
      onToast(`লেনদেন (${deleteTarget.transactionId}) স্থায়ীভাবে ডিলিট করা হয়েছে এবং মোট হিসাব আপডেট হয়েছে।`);
      setDeleteTarget(null);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const providerOptions = useMemo(() => {
    const map = new Map<string, string>();
    services.forEach((s) => map.set(s.id, s.nameBn));
    transactions.forEach((t) => map.set(t.providerId, t.providerNameBn));
    return Array.from(map.entries());
  }, [services, transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const start = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const end = toDateVal ? new Date(`${toDateVal}T23:59:59`) : null;

    return transactions.filter((tx) => {
      if (categoryFilter !== 'ALL' && tx.serviceCategory !== categoryFilter) return false;
      if (providerFilter !== 'ALL' && tx.providerId !== providerFilter) return false;
      if (statusFilter !== 'ALL' && tx.status !== statusFilter) return false;
      if (q) {
        const hay = `${tx.transactionId} ${tx.mobileNumber} ${tx.providerNameBn} ${tx.externalRef || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const dt = toDate(tx.createdAt);
      if (start && (!dt || dt < start)) return false;
      if (end && (!dt || dt > end)) return false;
      return true;
    });
  }, [transactions, search, categoryFilter, providerFilter, statusFilter, fromDate, toDateVal]);

  const exportCsv = () => {
    const headers = [
      'Transaction ID',
      'Category',
      'Service Type',
      'Provider',
      'Mobile Number',
      'Amount (BDT)',
      'Original Charge',
      'Applied Charge (BDT)',
      'Total Payable (BDT)',
      'Cash Payout (BDT)',
      'Status',
      'External Ref',
      'Admin Email',
      'Created At',
      'Completed At',
    ];
    const rows = filtered.map((tx) => [
      tx.transactionId,
      tx.serviceCategory,
      tx.serviceTypeLabelBn,
      tx.providerNameBn,
      tx.mobileNumber,
      tx.amount,
      tx.chargeOriginal,
      tx.chargeRounded,
      tx.totalPayable,
      tx.cashPayoutAmount,
      STATUS_LABELS_BN[tx.status] || tx.status,
      tx.externalRef || '',
      tx.adminEmail || '',
      toDate(tx.createdAt)?.toISOString() || '',
      toDate(tx.completedAt)?.toISOString() || '',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rubaiya-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('CSV ফাইল ডাউনলোড হয়েছে।');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">সকল লেনদেন</h2>
          <p className="text-sm text-slate-500">
            মোট {formatWholeTaka(filtered.length)}টি রেকর্ড পাওয়া গেছে (কোনো ভুল লেনদেন ডিলিট করলে মোট হিসাব ও রিপোর্ট থেকেও বাদ যাবে)।
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          CSV ডাউনলোড
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="আইডি, মোবাইল নম্বর বা রেফারেন্স খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="ALL">সকল বিভাগ</option>
          {Object.entries(CATEGORY_LABELS_BN).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="ALL">সকল প্রোভাইডার</option>
          {providerOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="ALL">সকল অবস্থা</option>
          {Object.entries(STATUS_LABELS_BN)
            .filter(([k]) => k !== 'IDLE')
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="শুরুর তারিখ"
            className="w-1/2 h-10 px-2 rounded-xl border border-slate-200 text-xs bg-white"
          />
          <input
            type="date"
            value={toDateVal}
            onChange={(e) => setToDateVal(e.target.value)}
            title="শেষ তারিখ"
            className="w-1/2 h-10 px-2 rounded-xl border border-slate-200 text-xs bg-white"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">আইডি</th>
                <th className="px-4 py-3 whitespace-nowrap">প্রোভাইডার / সেবা</th>
                <th className="px-4 py-3 whitespace-nowrap">মোবাইল নম্বর</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">পরিমাণ</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">চার্জ</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">নগদ প্রদান</th>
                <th className="px-4 py-3 whitespace-nowrap">অবস্থা</th>
                <th className="px-4 py-3 whitespace-nowrap">অনুরোধের সময়</th>
                <th className="px-4 py-3 whitespace-nowrap">অ্যাডমিন</th>
                <th className="px-4 py-3 text-center whitespace-nowrap">ডিলিট</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
                    কোনো লেনদেন পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr
                    key={tx.transactionId}
                    onClick={() => onSelectTx(tx)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {tx.transactionId}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-[#0f1f18]">{tx.providerNameBn}</span>
                      <span className="text-xs text-slate-500"> · {tx.serviceTypeLabelBn}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                      {tx.mobileNumber}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatBdtBn(tx.amount)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums whitespace-nowrap text-slate-600">
                      {tx.serviceCategory === 'CASHOUT' ? (
                        <span title={`মূল: ${tx.chargeOriginal}`}>
                          {formatExactAmountBn(tx.chargeRounded, 0)} ৳
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums whitespace-nowrap text-emerald-800">
                      {tx.serviceCategory === 'CASHOUT' ? formatBdtBn(tx.cashPayoutAmount) : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          STATUS_STYLES[tx.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {STATUS_LABELS_BN[tx.status] || tx.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTimeBn(tx.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {tx.adminEmail || '—'}
                    </td>
                    <td
                      className="px-4 py-3 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        aria-label="লেনদেন ডিলিট করুন"
                        title="ভুল লেনদেন ডিলিট করুন"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-fade-up">
            <div className="px-5 py-4 bg-rose-950 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" />
                <h3 className="text-base font-bold">লেনদেন ডিলিট নিশ্চিত করুন</h3>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                আপনি কি নিশ্চিতভাবে নিচের লেনদেনটি স্থায়ীভাবে ডিলিট করতে চান? ডিলিট করলে এটি <strong>সকল লেনদেন, মোট লেনদেন, ড্যাশবোর্ড ও রিপোর্ট</strong> থেকে সম্পূর্ণভাবে বাদ যাবে।
              </p>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
                  <span className="font-mono font-bold text-slate-900">{deleteTarget.transactionId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">সেবা:</span>
                  <span className="font-bold text-slate-900">
                    {deleteTarget.providerNameBn} · {deleteTarget.serviceTypeLabelBn}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">মোবাইল নম্বর:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {deleteTarget.mobileNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200">
                  <span className="text-slate-600 font-semibold">পরিমাণ:</span>
                  <span className="font-extrabold text-rose-800 tabular-nums">
                    {formatBdtBn(
                      deleteTarget.serviceCategory === 'CASHOUT'
                        ? deleteTarget.cashPayoutAmount
                        : deleteTarget.amount
                    )}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="h-10 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      ডিলিট হচ্ছে...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      স্থায়ীভাবে ডিলিট করুন
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
