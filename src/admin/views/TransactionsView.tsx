import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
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
import type { ServiceProvider, TransactionRecord } from '../../lib/types';

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  services: ServiceProvider[];
  onSelectTx: (tx: TransactionRecord) => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  services,
  onSelectTx,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [providerFilter, setProviderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDateVal, setToDateVal] = useState('');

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
            মোট {formatWholeTaka(filtered.length)}টি রেকর্ড পাওয়া গেছে (আর্থিক ইতিহাস স্থায়ীভাবে সংরক্ষিত থাকে)।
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
