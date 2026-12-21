import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Loader2,
} from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import { copyToClipboard, formatBdtBn, formatDateTimeBn, formatWholeTaka, toDate } from '../../lib/bn';
import { STATUS_LABELS_BN, STATUS_STYLES, TERMINAL_STATUSES } from '../../lib/constants';
import { seedInitialCatalog } from '../../lib/seed';
import { getFriendlyBnError } from '../../lib/firebase';
import type { TransactionRecord } from '../../lib/types';

interface DashboardViewProps {
  transactions: TransactionRecord[];
  hasServices: boolean;
  adminUid: string;
  adminEmail: string;
  onSelectTx: (tx: TransactionRecord) => void;
  onNavigate: (path: string) => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  hasServices,
  adminUid,
  adminEmail,
  onSelectTx,
  onNavigate,
  onToast,
}) => {
  const [seeding, setSeeding] = useState(false);

  const stats = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    let todayTotal = 0;
    let pending = 0;
    let success = 0;
    let rejected = 0;
    let failed = 0;
    let mfsCount = 0;
    let mfsVolume = 0;
    let rechargeCount = 0;
    let rechargeVolume = 0;
    let cashOutCount = 0;
    let cashOutVolume = 0;
    let cashOutCharges = 0;

    const providerMap = new Map<string, { name: string; count: number; volume: number }>();

    for (const tx of transactions) {
      const dt = toDate(tx.createdAt);
      if (dt && dt >= startOfToday) {
        todayTotal += 1;
      }
      if (!(TERMINAL_STATUSES as readonly string[]).includes(tx.status)) {
        pending += 1;
      } else if (tx.status === 'SUCCESS') {
        success += 1;
      } else if (tx.status === 'REJECTED' || tx.status === 'CANCELLED') {
        rejected += 1;
      } else if (tx.status === 'FAILED') {
        failed += 1;
      }

      if (tx.serviceCategory === 'MFS') {
        mfsCount += 1;
        if (tx.status === 'SUCCESS') mfsVolume += tx.amount;
      } else if (tx.serviceCategory === 'RECHARGE') {
        rechargeCount += 1;
        if (tx.status === 'SUCCESS') rechargeVolume += tx.amount;
      } else if (tx.serviceCategory === 'CASHOUT') {
        cashOutCount += 1;
        if (tx.status === 'SUCCESS') {
          cashOutVolume += tx.cashPayoutAmount;
          cashOutCharges += tx.chargeRounded;
        }
      }

      const prev = providerMap.get(tx.providerId) || {
        name: tx.providerNameBn,
        count: 0,
        volume: 0,
      };
      prev.count += 1;
      if (tx.status === 'SUCCESS') {
        prev.volume += tx.serviceCategory === 'CASHOUT' ? tx.cashPayoutAmount : tx.amount;
      }
      providerMap.set(tx.providerId, prev);
    }

    return {
      todayTotal,
      pending,
      success,
      rejected,
      failed,
      mfsCount,
      mfsVolume,
      rechargeCount,
      rechargeVolume,
      cashOutCount,
      cashOutVolume,
      cashOutCharges,
      chartData: Array.from(providerMap.values()).sort((a, b) => b.volume - a.volume),
    };
  }, [transactions]);

  const activeQueue = useMemo(
    () => transactions.filter((t) => !(TERMINAL_STATUSES as readonly string[]).includes(t.status)),
    [transactions]
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const seeded = await seedInitialCatalog(adminUid, adminEmail);
      onToast(
        seeded
          ? 'প্রাথমিক ৭টি সেবা, ক্যাশ আউট সেটিংস, ব্যানার ও ৭টি ধন্যবাদ বার্তা সেটআপ হয়েছে!'
          : 'ডাটাবেজ ইতিমধ্যেই প্রস্তুত রয়েছে।'
      );
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* First-run initializer prompt if catalog is empty */}
      {!hasServices && (
        <div className="rounded-3xl bg-gradient-to-r from-emerald-900 to-emerald-700 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-200" />
              প্রাথমিক সেবা সেটআপ সম্পন্ন করুন
            </h2>
            <p className="text-sm text-emerald-50/90 max-w-xl leading-relaxed">
              এক ক্লিকে বিকাশ, নগদ, রকেট, গ্রামীণফোন, রবি, এয়ারটেল, বাংলালিংক, ক্যাশ আউট সেটিংস, ব্যানার ও ৭টি ধন্যবাদ বার্তা ডাটাবেজে যুক্ত করুন।
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeed()}
            className="h-12 px-5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {seeding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                সেটআপ হচ্ছে...
              </>
            ) : (
              'প্রাথমিক ডাটা সেটআপ করুন'
            )}
          </button>
        </div>
      )}

      {/* Real Database KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <KpiCard label="আজকের মোট লেনদেন" value={formatWholeTaka(stats.todayTotal)} sub="টি অনুরোধ" />
        <KpiCard
          label="অপেক্ষমাণ রিকোয়েস্ট"
          value={formatWholeTaka(stats.pending)}
          sub="যাচাই প্রয়োজন"
          highlight={stats.pending > 0 ? 'amber' : undefined}
        />
        <KpiCard label="সফল লেনদেন" value={formatWholeTaka(stats.success)} sub="মোট সম্পন্ন" highlight="emerald" />
        <KpiCard label="বাতিল লেনদেন" value={formatWholeTaka(stats.rejected)} sub="বাতিল/প্রত্যাখ্যাত" />
        <KpiCard label="ব্যর্থ লেনদেন" value={formatWholeTaka(stats.failed)} sub="মোট ব্যর্থ" />
      </div>

      {/* Category Totals */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">এমএফএস লেনদেন</p>
          <p className="text-xl font-extrabold text-[#0f1f18] tabular-nums mt-1">
            {formatWholeTaka(stats.mfsCount)} টি
          </p>
          <p className="text-xs text-emerald-700 font-medium tabular-nums mt-1">
            সফল ভলিউম: {formatBdtBn(stats.mfsVolume)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">মোবাইল রিচার্জ</p>
          <p className="text-xl font-extrabold text-[#0f1f18] tabular-nums mt-1">
            {formatWholeTaka(stats.rechargeCount)} টি
          </p>
          <p className="text-xs text-emerald-700 font-medium tabular-nums mt-1">
            সফল ভলিউম: {formatBdtBn(stats.rechargeVolume)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">ক্যাশ আউট লেনদেন</p>
          <p className="text-xl font-extrabold text-[#0f1f18] tabular-nums mt-1">
            {formatWholeTaka(stats.cashOutCount)} টি
          </p>
          <p className="text-xs text-emerald-700 font-medium tabular-nums mt-1">
            নগদ প্রদান: {formatBdtBn(stats.cashOutVolume)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 bg-emerald-50/40">
          <p className="text-xs font-medium text-emerald-800">মোট ক্যাশ আউট চার্জ</p>
          <p className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {formatBdtBn(stats.cashOutCharges)}
          </p>
          <p className="text-xs text-emerald-700 mt-1">সফল ক্যাশ আউট থেকে প্রাপ্ত</p>
        </div>
      </div>

      {/* Live Queue + Provider Volume Chart */}
      <div className="grid xl:grid-cols-12 gap-5 items-stretch">
        {/* Pending Queue */}
        <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0f1f18]">চলমান নতুন রিকোয়েস্ট</h2>
              <p className="text-xs text-slate-500">রিয়েল-টাইমে হালনাগাদ হচ্ছে</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admin/requests')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 whitespace-nowrap"
            >
              সব দেখুন
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {activeQueue.length === 0 ? (
              <div className="p-8 text-center text-slate-500 space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  কোনো অপেক্ষমাণ রিকোয়েস্ট নেই
                </p>
                <p className="text-xs">কাস্টমার ডিসপ্লে থেকে নতুন অনুরোধ এলে এখানে সাথে সাথে দেখা যাবে।</p>
              </div>
            ) : (
              activeQueue.slice(0, 6).map((tx) => (
                <div
                  key={tx.transactionId}
                  className="px-5 py-3.5 hover:bg-emerald-50/40 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProviderLogo
                      logoKey={tx.providerId}
                      nameBn={tx.providerNameBn}
                      brandColor={tx.providerColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0f1f18] truncate">
                        {tx.providerNameBn} · {tx.serviceTypeLabelBn}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums truncate">
                        {tx.mobileNumber} · {formatDateTimeBn(tx.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-extrabold text-emerald-900 tabular-nums">
                      {formatBdtBn(tx.serviceCategory === 'CASHOUT' ? tx.cashPayoutAmount : tx.amount)}
                    </span>
                    <button
                      type="button"
                      title="মোবাইল নম্বর কপি"
                      onClick={() =>
                        void copyToClipboard(tx.mobileNumber).then((ok) =>
                          onToast(ok ? 'মোবাইল নম্বর কপি হয়েছে।' : 'কপি হয়নি', ok ? 'success' : 'error')
                        )
                      }
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTx(tx)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
                    >
                      যাচাই
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Real Database Chart */}
        <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#0f1f18]">প্রোভাইডার ভিত্তিক সফল লেনদেন</h2>
            <p className="text-xs text-slate-500">আসল ডাটাবেজ রেকর্ড থেকে হিসাবকৃত (টাকা)</p>
          </div>
          {stats.chartData.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-slate-400 gap-2">
              <Clock className="w-8 h-8" />
              <p className="text-xs">লেনদেন সম্পন্ন হলে এখানে গ্রাফ প্রদর্শিত হবে।</p>
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatBdtBn(Number(val)), 'সফল ভলিউম']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #d1fae5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="volume" fill="#059669" radius={[8, 8, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0f1f18]">সাম্প্রতিক লেনদেনসমূহ</h2>
          <button
            type="button"
            onClick={() => onNavigate('/admin/transactions')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 whitespace-nowrap"
          >
            সকল লেনদেন
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">আইডি</th>
                <th className="px-4 py-3 whitespace-nowrap">সেবা</th>
                <th className="px-4 py-3 whitespace-nowrap">মোবাইল</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">পরিমাণ</th>
                <th className="px-4 py-3 whitespace-nowrap">অবস্থা</th>
                <th className="px-4 py-3 whitespace-nowrap">সময়</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    এখনও কোনো লেনদেন রেকর্ড হয়নি।
                  </td>
                </tr>
              ) : (
                transactions.slice(0, 8).map((tx) => (
                  <tr
                    key={tx.transactionId}
                    onClick={() => onSelectTx(tx)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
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
                      {formatBdtBn(tx.serviceCategory === 'CASHOUT' ? tx.cashPayoutAmount : tx.amount)}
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

function KpiCard({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: 'emerald' | 'amber';
}) {
  const tone =
    highlight === 'amber'
      ? 'border-amber-300 bg-amber-50/60'
      : highlight === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/50'
      : 'border-slate-200 bg-white';

  return (
    <div className={`rounded-2xl border p-4 ${tone}`}>
      <p className="text-xs font-medium text-slate-600 truncate">{label}</p>
      <p className="text-2xl font-extrabold text-[#0f1f18] tabular-nums mt-1">{value}</p>
      <p className="text-xs text-slate-500 mt-0.5">{sub}</p>
    </div>
  );
}
