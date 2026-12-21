import React, { useState } from 'react';
import { Calculator, Save } from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import { calculateCashOutCharge, formatBdtBn, formatExactAmountBn, formatWholeTaka } from '../../lib/bn';
import { ROUNDING_LABELS_BN } from '../../lib/constants';
import { upsertCashOutSetting } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import type { CashOutSetting, RoundingMethod } from '../../lib/types';

interface CashOutSettingsViewProps {
  settings: CashOutSetting[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const CashOutSettingsView: React.FC<CashOutSettingsViewProps> = ({
  settings,
  adminUid,
  adminEmail,
  onToast,
}) => {
  const [sampleAmount, setSampleAmount] = useState(5000);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">ক্যাশ আউট সেটিংস ও চার্জ কনফিগারেশন</h2>
          <p className="text-sm text-slate-500">
            প্রতিটি এমএফএস প্রোভাইডারের জন্য আলাদা প্রতি হাজারে চার্জ, রাউন্ডিং নিয়ম ও সীমা নির্ধারণ করুন। পরিবর্তন করলে আগের লেনদেনে কোনো প্রভাব পড়বে না।
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <Calculator className="w-4 h-4 text-emerald-700" />
          <span className="text-xs text-slate-600 whitespace-nowrap">পরীক্ষার পরিমাণ:</span>
          <input
            type="number"
            min={50}
            value={sampleAmount}
            onChange={(e) => setSampleAmount(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 text-sm font-bold text-emerald-950 border-b border-emerald-300 focus:outline-none text-right tabular-nums"
          />
          <span className="text-xs text-slate-500">৳</span>
        </div>
      </div>

      <div className="grid gap-5">
        {settings.map((item) => (
          <CashOutProviderCard
            key={item.providerId}
            item={item}
            sampleAmount={sampleAmount}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={onToast}
          />
        ))}
      </div>
    </div>
  );
};

function CashOutProviderCard({
  item,
  sampleAmount,
  adminUid,
  adminEmail,
  onToast,
}: {
  item: CashOutSetting;
  sampleAmount: number;
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}) {
  const [draft, setDraft] = useState<Omit<CashOutSetting, 'updatedAt'>>({ ...item });
  const [saving, setSaving] = useState(false);

  const preview = calculateCashOutCharge(
    sampleAmount,
    Number(draft.chargePerThousand) || 0,
    draft.roundingMethod
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertCashOutSetting(draft, adminUid, adminEmail);
      onToast(`${draft.providerNameBn} ক্যাশ আউট সেটিংস সংরক্ষিত হয়েছে।`);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <ProviderLogo
            logoKey={item.providerId}
            nameBn={item.providerNameBn}
            brandColor={item.brandColor}
            size="lg"
          />
          <div>
            <h3 className="text-lg font-extrabold text-[#0f1f18]">{item.providerNameBn} ক্যাশ আউট</h3>
            <p className="text-xs text-slate-500">আলাদা চার্জ ও রাউন্ডিং কনফিগারেশন</p>
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-800">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            className="w-4 h-4 accent-emerald-700"
          />
          <span>{draft.enabled ? 'চালু আছে' : 'বন্ধ আছে'}</span>
        </label>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            প্রতি ১,০০০ টাকায় চার্জ (৳)
          </label>
          <input
            type="number"
            step="0.01"
            min={0}
            max={200}
            value={draft.chargePerThousand}
            onChange={(e) =>
              setDraft({ ...draft, chargePerThousand: Number(e.target.value) || 0 })
            }
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-base font-bold tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            রাউন্ডিং পদ্ধতি
          </label>
          <select
            value={draft.roundingMethod}
            onChange={(e) =>
              setDraft({ ...draft, roundingMethod: e.target.value as RoundingMethod })
            }
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {(['ROUND', 'CEIL', 'FLOOR'] as RoundingMethod[]).map((m) => (
              <option key={m} value={m}>
                {ROUNDING_LABELS_BN[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">সর্বনিম্ন পরিমাণ (৳)</label>
          <input
            type="number"
            min={1}
            value={draft.minAmount}
            onChange={(e) => setDraft({ ...draft, minAmount: Number(e.target.value) || 1 })}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-bold tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">সর্বোচ্চ পরিমাণ (৳)</label>
          <input
            type="number"
            min={1}
            value={draft.maxAmount}
            onChange={(e) => setDraft({ ...draft, maxAmount: Number(e.target.value) || 1000 })}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-bold tabular-nums"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          কাস্টমারের জন্য নির্দেশনা
        </label>
        <textarea
          rows={2}
          value={draft.instructionsBn || ''}
          onChange={(e) => setDraft({ ...draft, instructionsBn: e.target.value })}
          className="w-full p-3 rounded-xl border border-slate-200 text-sm"
        />
      </div>

      {/* Live Preview comparing Admin exact charge vs Customer whole-taka text */}
      <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 grid md:grid-cols-2 gap-4 text-xs sm:text-sm">
        <div className="space-y-1">
          <p className="font-bold text-emerald-950">অ্যাডমিন হিসাব ({formatBdtBn(sampleAmount)}):</p>
          <p className="text-slate-700 tabular-nums">
            মূল চার্জ (দশমিকসহ): <strong>{formatExactAmountBn(preview.chargeOriginal, 4)} টাকা</strong>
          </p>
          <p className="text-slate-700 tabular-nums">
            প্রযোজ্য পূর্ণ চার্জ: <strong>{formatBdtBn(preview.chargeRounded)}</strong>
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-bold text-emerald-950">কাস্টমার ডিসপ্লেতে যা দেখা যাবে:</p>
          <p className="text-emerald-900 font-semibold tabular-nums">
            "আপনার অ্যাকাউন্ট থেকে মোট {formatWholeTaka(preview.totalPayable)} টাকা কাটা হবে।"
          </p>
          <p className="text-emerald-800 font-semibold tabular-nums">
            "আপনি হাতে পাবেন {formatWholeTaka(preview.cashPayoutAmount)} টাকা।"
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center gap-2 transition-colors"
        >
          <Save className="w-4 h-4" />
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
        </button>
      </div>
    </form>
  );
}
