import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { csvEscape, formatBdtBn, formatDateOnlyBn, formatWholeTaka, toDate } from '../../lib/bn';
import { STATUS_LABELS_BN } from '../../lib/constants';
import type { TransactionRecord } from '../../lib/types';

interface ReportsViewProps {
  transactions: TransactionRecord[];
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

type Period = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'ALL';

const PIE_COLORS = ['#059669', '#0284c7', '#d97706', '#64748b'];

export const ReportsView: React.FC<ReportsViewProps> = ({ transactions, onToast }) => {
  const [period, setPeriod] = useState<Period>('MONTHLY');

  const scoped = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    if (period === 'DAILY') {
      start.setHours(0, 0, 0, 0);
    } else if (period === 'WEEKLY') {
      start.setDate(now.getDate() - 7);
      start.setHours(0, 0, 0, 0);
    } else if (period === 'MONTHLY') {
      start.setDate(now.getDate() - 30);
      start.setHours(0, 0, 0, 0);
    } else {
      return transactions;
    }
    return transactions.filter((tx) => {
      const dt = toDate(tx.createdAt);
      return dt && dt >= start;
    });
  }, [transactions, period]);

  const summary = useMemo(() => {
    let successCount = 0;
    let rejectedCount = 0;
    let failedCount = 0;
    let mfsVolume = 0;
    let rechargeVolume = 0;
    let cashOutVolume = 0;
    let cashOutCharges = 0;
    let cashOutCount = 0;

    const providerStats = new Map<
      string,
      { name: string; totalCount: number; successCount: number; volume: number; charges: number }
    >();

    for (const tx of scoped) {
      if (tx.status === 'SUCCESS') successCount += 1;
      if (tx.status === 'REJECTED' || tx.status === 'CANCELLED') rejectedCount += 1;
      if (tx.status === 'FAILED') failedCount += 1;

      const entry = providerStats.get(tx.providerId) || {
        name: tx.providerNameBn,
        totalCount: 0,
        successCount: 0,
        volume: 0,
        charges: 0,
      };
      entry.totalCount += 1;

      if (tx.status === 'SUCCESS') {
        entry.successCount += 1;
        if (tx.serviceCategory === 'MFS') {
          mfsVolume += tx.amount;
          entry.volume += tx.amount;
        } else if (tx.serviceCategory === 'RECHARGE') {
          rechargeVolume += tx.amount;
          entry.volume += tx.amount;
        } else if (tx.serviceCategory === 'CASHOUT') {
          cashOutCount += 1;
          cashOutVolume += tx.cashPayoutAmount;
          cashOutCharges += tx.chargeRounded;
          entry.volume += tx.cashPayoutAmount;
          entry.charges += tx.chargeRounded;
        }
      }
      providerStats.set(tx.providerId, entry);
    }

    const categoryPie = [
      { name: 'এমএফএস সেবা', value: mfsVolume },
      { name: 'মোবাইল রিচার্জ', value: rechargeVolume },
      { name: 'ক্যাশ আউট', value: cashOutVolume },
    ].filter((c) => c.value > 0);

    return {
      totalCount: scoped.length,
      successCount,
      rejectedCount,
      failedCount,
      mfsVolume,
      rechargeVolume,
      cashOutCount,
      cashOutVolume,
      cashOutCharges,
      providerRows: Array.from(providerStats.values()).sort((a, b) => b.volume - a.volume),
      categoryPie,
    };
  }, [scoped]);

  const exportReportCsv = () => {
    const headers = [
      'Transaction ID',
      'Date',
      'Category',
      'Provider',
      'Mobile',
      'Amount',
      'Original Charge',
      'Applied Charge',
      'Cash Payout',
      'Status',
    ];
    const rows = scoped.map((tx) => [
      tx.transactionId,
      toDate(tx.createdAt)?.toISOString() || '',
      tx.serviceCategory,
      tx.providerNameBn,
      tx.mobileNumber,
      tx.amount,
      tx.chargeOriginal,
      tx.chargeRounded,
      tx.cashPayoutAmount,
      STATUS_LABELS_BN[tx.status] || tx.status,
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rubaiya-report-${period.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('রিপোর্ট CSV ডাউনলোড হয়েছে।');
  };

  return (
    <div className="space-y-6 print-container">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">লেনদেন ও আয় রিপোর্ট</h2>
          <p className="text-sm text-slate-500">
            দৈনিক, সাপ্তাহিক, মাসিক ও প্রোভাইডার-ভিত্তিক আসল ডাটাবেজ বিশ্লেষণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                ['DAILY', 'আজ'],
                ['WEEKLY', '৭ দিন'],
                ['MONTHLY', '৩০ দিন'],
                ['ALL', 'সব'],
              ] as [Period, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  period === key
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportReportCsv}
            className="h-10 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            CSV এক্সপোর্ট
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            প্রিন্ট / PDF
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b pb-3 mb-4">
        <h1 className="text-2xl font-bold">রুবাইয়া ফার্মেসি — রুবাইয়া সেলফ-সার্ভিস রিপোর্ট</h1>
        <p className="text-sm text-slate-600">তারিখ: {formatDateOnlyBn(new Date())}</p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">মোট অনুরোধ / সফল</p>
          <p className="text-xl font-extrabold tabular-nums mt-1">
            {formatWholeTaka(summary.totalCount)} / {formatWholeTaka(summary.successCount)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">এমএফএস বনাম রিচার্জ</p>
          <p className="text-sm font-bold text-emerald-900 tabular-nums mt-1">
            MFS: {formatBdtBn(summary.mfsVolume)}
          </p>
          <p className="text-xs text-sky-800 font-semibold tabular-nums">
            রিচার্জ: {formatBdtBn(summary.rechargeVolume)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">ক্যাশ আউট (সফল)</p>
          <p className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {formatBdtBn(summary.cashOutVolume)}
          </p>
          <p className="text-xs text-emerald-700 font-semibold tabular-nums">
            মোট চার্জ: {formatBdtBn(summary.cashOutCharges)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">বাতিল / ব্যর্থ</p>
          <p className="text-xl font-extrabold text-rose-700 tabular-nums mt-1">
            {formatWholeTaka(summary.rejectedCount)} / {formatWholeTaka(summary.failedCount)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-5">
          <h3 className="text-base font-bold text-[#0f1f18] mb-3">প্রোভাইডার-ভিত্তিক ভলিউম</h3>
          {summary.providerRows.length === 0 ? (
            <p className="text-xs text-slate-400 py-16 text-center">কোনো ডাটা নেই</p>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.providerRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: unknown) => [formatBdtBn(Number(val)), 'ভলিউম']} />
                  <Bar dataKey="volume" fill="#047857" radius={[8, 8, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-5">
          <h3 className="text-base font-bold text-[#0f1f18] mb-3">বিভাগ অনুযায়ী লেনদেন</h3>
          {summary.categoryPie.length === 0 ? (
            <p className="text-xs text-slate-400 py-16 text-center">কোনো সফল লেনদেন নেই</p>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary.categoryPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={82}
                    label={({ name }) => name}
                  >
                    {summary.categoryPie.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatBdtBn(Number(val))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Provider Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-[#0f1f18]">প্রোভাইডার ভিত্তিক বিস্তারিত সারসংক্ষেপ</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3">প্রোভাইডার</th>
                <th className="px-4 py-3 text-right">মোট অনুরোধ</th>
                <th className="px-4 py-3 text-right">সফল</th>
                <th className="px-4 py-3 text-right">সফল ভলিউম</th>
                <th className="px-4 py-3 text-right">ক্যাশ আউট চার্জ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.providerRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    এই সময়সীমায় কোনো লেনদেন নেই।
                  </td>
                </tr>
              ) : (
                summary.providerRows.map((row) => (
                  <tr key={row.name}>
                    <td className="px-4 py-3 font-bold text-[#0f1f18]">{row.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatWholeTaka(row.totalCount)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-semibold">
                      {formatWholeTaka(row.successCount)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold">
                      {formatBdtBn(row.volume)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      {row.charges > 0 ? formatBdtBn(row.charges) : '—'}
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
