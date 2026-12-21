import React, { useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { generateSafeId } from '../../lib/bn';
import { BRAND_ASSETS } from '../../lib/constants';
import { deleteBanner, upsertBanner } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import { readImageAsSafeDataUrl } from '../../lib/imageUpload';
import type { PromotionalBanner } from '../../lib/types';

interface PromotionsViewProps {
  banners: PromotionalBanner[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const PRESET_BANNERS = [
  { label: 'এমএফএস ব্যানার', url: BRAND_ASSETS.bannerMfs },
  { label: 'রিচার্জ ব্যানার', url: BRAND_ASSETS.bannerRecharge },
  { label: 'ক্যাশ আউট ব্যানার', url: BRAND_ASSETS.bannerCashout },
];

export const PromotionsView: React.FC<PromotionsViewProps> = ({
  banners,
  adminUid,
  adminEmail,
  onToast,
}) => {
  const [editing, setEditing] = useState<Omit<PromotionalBanner, 'updatedAt'> | null>(null);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing({
      id: generateSafeId('banner'),
      titleBn: '',
      subtitleBn: '',
      imageUrl: BRAND_ASSETS.bannerMfs,
      durationSec: 5,
      order: banners.length + 1,
      active: true,
    });
  };

  const handleUpload = async (file: File) => {
    if (!editing) return;
    try {
      const url = await readImageAsSafeDataUrl(file, 960, 0.78);
      setEditing({ ...editing, imageUrl: url });
      onToast('ব্যানার ছবি লোড হয়েছে। সংরক্ষণ বাটনে ক্লিক করুন।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ।', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.titleBn.trim()) return;
    setSaving(true);
    try {
      await upsertBanner(editing, adminUid, adminEmail);
      onToast('ব্যানার সংরক্ষিত হয়েছে। কাস্টমার ডিসপ্লেতে সাথে সাথে আপডেট হবে।');
      setEditing(null);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('এই ব্যানারটি মুছে ফেলতে চান?')) return;
    try {
      await deleteBanner(id, adminUid, adminEmail);
      onToast('ব্যানার মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">অফার ও ব্যানার ব্যবস্থাপনা</h2>
          <p className="text-sm text-slate-500">
            কাস্টমার ডিসপ্লেতে স্বয়ংক্রিয়ভাবে পরিবর্তিত ব্যানার স্লাইডার ও প্রদর্শনের সময় নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          নতুন ব্যানার যুক্ত করুন
        </button>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {banners.map((b) => (
          <div
            key={b.id}
            className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col"
          >
            <div className="relative h-40 bg-emerald-950">
              {b.imageUrl && (
                <img
                  src={b.imageUrl}
                  alt={b.titleBn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex flex-col justify-end p-4">
                <h3 className="text-sm font-bold text-white leading-snug">{b.titleBn}</h3>
                <p className="text-xs text-white/80 line-clamp-1">{b.subtitleBn}</p>
              </div>
            </div>
            <div className="p-4 flex items-center justify-between gap-2 mt-auto">
              <div className="text-xs text-slate-500">
                ক্রম: {b.order} · সময়: {b.durationSec} সে. ·{' '}
                <strong className={b.active ? 'text-emerald-700' : 'text-slate-400'}>
                  {b.active ? 'চালু' : 'বন্ধ'}
                </strong>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing({ ...b })}
                  className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(b.id)}
                  className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 bg-emerald-950 text-white flex items-center justify-between">
              <h3 className="text-lg font-bold">ব্যানার সম্পাদনা</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-xl hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">শিরোনাম</label>
                <input
                  required
                  type="text"
                  value={editing.titleBn}
                  onChange={(e) => setEditing({ ...editing, titleBn: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">বিস্তারিত লেখা</label>
                <textarea
                  rows={2}
                  value={editing.subtitleBn}
                  onChange={(e) => setEditing({ ...editing, subtitleBn: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    প্রদর্শনের সময় (সেকেন্ড)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={editing.durationSec}
                    onChange={(e) =>
                      setEditing({ ...editing, durationSec: Number(e.target.value) || 5 })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ক্রম</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.order}
                    onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) || 0 })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">ব্যানার ছবি</label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_BANNERS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setEditing({ ...editing, imageUrl: p.url })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                        editing.imageUrl === p.url
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <label className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" />
                    আপলোড
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUpload(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
                কাস্টমার ডিসপ্লেতে চালু রাখুন
              </label>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-xs font-bold"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
