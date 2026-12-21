import React, { useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import { formatBdtBn, generateSafeId } from '../../lib/bn';
import { CATEGORY_LABELS_BN } from '../../lib/constants';
import { deleteService, upsertService, upsertServiceType } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import { readImageAsSafeDataUrl } from '../../lib/imageUpload';
import type { ServiceCategory, ServiceProvider, ServiceType, ServiceTypeCategory } from '../../lib/types';

interface ServicesViewProps {
  services: ServiceProvider[];
  serviceTypes: ServiceType[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const ServicesView: React.FC<ServicesViewProps> = ({
  services,
  serviceTypes,
  adminUid,
  adminEmail,
  onToast,
}) => {
  const [editing, setEditing] = useState<Omit<ServiceProvider, 'updatedAt'> | null>(null);
  const [saving, setSaving] = useState(false);

  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeCategory, setNewTypeCategory] = useState<ServiceTypeCategory>('OTHER');

  const openNew = () => {
    setEditing({
      id: generateSafeId('svc'),
      nameBn: '',
      category: 'MFS',
      serviceTypeId: serviceTypes[0]?.id || 'send_money',
      serviceTypeLabelBn: serviceTypes[0]?.nameBn || 'টাকা পাঠানো',
      brandColor: '#059669',
      logoKey: '',
      logoUrl: '',
      minAmount: 10,
      maxAmount: 25000,
      displayOrder: services.length + 1,
      active: true,
      instructionsBn: '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.nameBn.trim()) {
      onToast('সার্ভিসের বাংলা নাম লিখুন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertService(editing, adminUid, adminEmail);
      onToast('সার্ভিস সফলভাবে সংরক্ষিত হয়েছে।');
      setEditing(null);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (svc: ServiceProvider) => {
    try {
      await upsertService({ ...svc, active: !svc.active }, adminUid, adminEmail);
      onToast(`${svc.nameBn} ${!svc.active ? 'সক্রিয়' : 'বন্ধ'} করা হয়েছে।`);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  const handleDelete = async (svc: ServiceProvider) => {
    if (!window.confirm(`আপনি কি "${svc.nameBn}" সার্ভিসটি মুছে ফেলতে চান?`)) return;
    try {
      await deleteService(svc.id, adminUid, adminEmail);
      onToast('সার্ভিস মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!editing) return;
    try {
      const dataUrl = await readImageAsSafeDataUrl(file, 256, 0.85);
      setEditing({ ...editing, logoUrl: dataUrl });
      onToast('লোগো লোড হয়েছে। সংরক্ষণ বাটনে ক্লিক করুন।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'লোগো আপলোড ব্যর্থ।', 'error');
    }
  };

  const handleAddType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    try {
      await upsertServiceType(
        {
          id: generateSafeId('type'),
          nameBn: newTypeName.trim(),
          category: newTypeCategory,
          descriptionBn: '',
          active: true,
          order: serviceTypes.length + 1,
        },
        adminUid,
        adminEmail
      );
      setNewTypeName('');
      onToast('নতুন সার্ভিস ধরন যুক্ত হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f1f18]">সার্ভিস ম্যানেজমেন্ট</h2>
          <p className="text-sm text-slate-500">
            নতুন প্রোভাইডার যুক্ত করুন, লোগো/রঙ/ক্রম/সীমা পরিবর্তন করুন। ক্যাশ আউট মডিউলটি আলাদা পেজ থেকে পরিচালিত হয়।
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          নতুন সার্ভিস যুক্ত করুন
        </button>
      </div>

      {/* Providers Grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {services.map((svc) => (
          <div
            key={svc.id}
            className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ProviderLogo
                  logoKey={svc.logoKey || svc.id}
                  logoUrl={svc.logoUrl}
                  nameBn={svc.nameBn}
                  brandColor={svc.brandColor}
                  size="lg"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#0f1f18] truncate">{svc.nameBn}</h3>
                  <p className="text-xs text-slate-500">
                    {CATEGORY_LABELS_BN[svc.category]} · {svc.serviceTypeLabelBn}
                  </p>
                  <p className="text-xs text-emerald-800 font-medium tabular-nums mt-0.5">
                    {formatBdtBn(svc.minAmount)} – {formatBdtBn(svc.maxAmount)}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                  svc.active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {svc.active ? 'চালু' : 'বন্ধ'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => void handleToggle(svc)}
                className="text-xs font-semibold text-slate-600 hover:text-emerald-800"
              >
                {svc.active ? 'বন্ধ করুন' : 'চালু করুন'}
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing({ ...svc })}
                  className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  title="সম্পাদনা"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(svc)}
                  className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                  title="মুছে ফেলুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Configurable Service Types */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#0f1f18]">সার্ভিসের ধরনসমূহ (Service Types)</h3>
          <p className="text-xs text-slate-500">ভবিষ্যতে নতুন ধরনের ডিজিটাল সেবা যুক্ত করতে এখানে নতুন ধরন তৈরি করুন।</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {serviceTypes.map((st) => (
            <div
              key={st.id}
              className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              {st.nameBn} <span className="text-slate-400">({CATEGORY_LABELS_BN[st.category]})</span>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddType} className="flex flex-wrap gap-2 pt-2">
          <input
            type="text"
            placeholder="নতুন ধরনের বাংলা নাম (যেমন: বিদ্যুৎ বিল)"
            value={newTypeName}
            onChange={(e) => setNewTypeName(e.target.value)}
            className="flex-1 min-w-[200px] h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
          />
          <select
            value={newTypeCategory}
            onChange={(e) => setNewTypeCategory(e.target.value as ServiceTypeCategory)}
            className="h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="MFS">এমএফএস সেবা</option>
            <option value="RECHARGE">মোবাইল রিচার্জ</option>
            <option value="OTHER">অন্যান্য সেবা</option>
          </select>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            যুক্ত করুন
          </button>
        </form>
      </div>

      {/* Edit/Create Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 bg-emerald-950 text-white flex items-center justify-between">
              <h3 className="text-lg font-bold">সার্ভিস তথ্য সম্পাদনা</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-xl hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">বাংলা নাম</label>
                  <input
                    required
                    type="text"
                    value={editing.nameBn}
                    onChange={(e) => setEditing({ ...editing, nameBn: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">বিভাগ</label>
                  <select
                    value={editing.category}
                    onChange={(e) =>
                      setEditing({ ...editing, category: e.target.value as ServiceCategory })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="MFS">এমএফএস সেবা</option>
                    <option value="RECHARGE">মোবাইল রিচার্জ</option>
                    <option value="OTHER">অন্যান্য সেবা</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    সেবার ধরন (লেবেল)
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.serviceTypeLabelBn}
                    onChange={(e) =>
                      setEditing({ ...editing, serviceTypeLabelBn: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">রঙ (Hex)</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={editing.brandColor}
                      onChange={(e) => setEditing({ ...editing, brandColor: e.target.value })}
                      className="w-11 h-10 rounded-lg border border-slate-200 p-0.5 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={editing.brandColor}
                      onChange={(e) => setEditing({ ...editing, brandColor: e.target.value })}
                      className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">সর্বনিম্ন (৳)</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.minAmount}
                    onChange={(e) =>
                      setEditing({ ...editing, minAmount: Number(e.target.value) || 1 })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">সর্বোচ্চ (৳)</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.maxAmount}
                    onChange={(e) =>
                      setEditing({ ...editing, maxAmount: Number(e.target.value) || 1000 })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ক্রম</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.displayOrder}
                    onChange={(e) =>
                      setEditing({ ...editing, displayOrder: Number(e.target.value) || 0 })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  কাস্টম লোগো আপলোড (ঐচ্ছিক)
                </label>
                <div className="flex items-center gap-3">
                  <ProviderLogo
                    logoKey={editing.logoKey || editing.id}
                    logoUrl={editing.logoUrl}
                    nameBn={editing.nameBn || 'সেবা'}
                    brandColor={editing.brandColor}
                    size="md"
                  />
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800">
                    <Upload className="w-3.5 h-3.5" />
                    ছবি নির্বাচন করুন
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleLogoUpload(file);
                      }}
                    />
                  </label>
                  {editing.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, logoUrl: '' })}
                      className="text-xs text-rose-600 font-semibold"
                    >
                      মুছুন
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  কাস্টমার নির্দেশনা (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={editing.instructionsBn || ''}
                  onChange={(e) => setEditing({ ...editing, instructionsBn: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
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
                className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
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
