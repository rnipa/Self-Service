import React, { useState } from 'react';
import { QrCode, Save, ShieldAlert, Upload } from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import { upsertQRCode } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import { readImageAsSafeDataUrl } from '../../lib/imageUpload';
import type { StaticQRCode } from '../../lib/types';

interface QRManagementViewProps {
  qrCodes: StaticQRCode[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const QRManagementView: React.FC<QRManagementViewProps> = ({
  qrCodes,
  adminUid,
  adminEmail,
  onToast,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#0f1f18]">স্ট্যাটিক QR কোড ব্যবস্থাপনা</h2>
        <p className="text-sm text-slate-500">
          প্রতিটি প্রোভাইডারের জন্য নিজস্ব স্ট্যাটিক QR কোড আপলোড ও পরিবর্তন করুন। সিস্টেম কোনো ডায়নামিক QR তৈরি করে না এবং পেমেন্ট স্বয়ংক্রিয়ভাবে যাচাই করে না।
        </p>
      </div>

      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          গুরুত্বপূর্ণ: প্রতিটি প্রোভাইডারের (বিকাশ, নগদ, রকেট) অনুমোদিত নিজস্ব স্ট্যাটিক QR কোড আলাদাভাবে আপলোড করুন। যদি কোনো প্রোভাইডারের নিয়ম অনুযায়ী নির্দিষ্ট ধরনের QR সমর্থিত না হয়, তবে সেটি চালু করবেন না।
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {qrCodes.map((qr) => (
          <QRCard
            key={qr.providerId}
            qr={qr}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onToast={onToast}
          />
        ))}
      </div>
    </div>
  );
};

function QRCard({
  qr,
  adminUid,
  adminEmail,
  onToast,
}: {
  qr: StaticQRCode;
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}) {
  const [draft, setDraft] = useState<Omit<StaticQRCode, 'updatedAt'>>({ ...qr });
  const [saving, setSaving] = useState(false);

  const handleUpload = async (file: File) => {
    try {
      const dataUrl = await readImageAsSafeDataUrl(file, 520, 0.9);
      setDraft({ ...draft, qrImageUrl: dataUrl });
      onToast('QR কোড ছবি লোড হয়েছে। সংরক্ষণ বাটনে ক্লিক করুন।');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ।', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertQRCode(draft, adminUid, adminEmail);
      onToast(`${draft.providerNameBn} স্ট্যাটিক QR সংরক্ষিত হয়েছে।`);
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const colorMap: Record<string, string> = {
    bkash: '#E2136E',
    nagad: '#F26522',
    rocket: '#8C3494',
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 flex flex-col justify-between"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ProviderLogo
              logoKey={qr.providerId}
              nameBn={qr.providerNameBn}
              brandColor={colorMap[qr.providerId] || '#059669'}
              size="md"
            />
            <div>
              <h3 className="text-base font-extrabold text-[#0f1f18]">{qr.providerNameBn} QR</h3>
              <p className="text-xs text-slate-500">স্ট্যাটিক QR কোড</p>
            </div>
          </div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
              className="w-4 h-4 accent-emerald-700"
            />
            সক্রিয়
          </label>
        </div>

        {/* Preview Box */}
        <div className="aspect-square w-full max-w-[230px] mx-auto rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-3 overflow-hidden">
          {draft.qrImageUrl ? (
            <img
              src={draft.qrImageUrl}
              alt={`${draft.providerNameBn} QR`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-center text-slate-400 space-y-1.5">
              <QrCode className="w-10 h-10 mx-auto" />
              <p className="text-xs">QR ছবি আপলোড করা হয়নি</p>
            </div>
          )}
        </div>

        <label className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
          <Upload className="w-4 h-4" />
          {draft.qrImageUrl ? 'নতুন QR কোড প্রতিস্থাপন করুন' : 'QR কোড আপলোড করুন'}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUpload(file);
            }}
          />
        </label>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">অ্যাকাউন্টের নাম</label>
          <input
            required
            type="text"
            value={draft.accountName}
            onChange={(e) => setDraft({ ...draft, accountName: e.target.value })}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">অ্যাকাউন্ট নম্বর (ঐচ্ছিক)</label>
          <input
            type="text"
            value={draft.accountNumber || ''}
            onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value })}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">পেমেন্ট নির্দেশনা</label>
          <textarea
            rows={2}
            value={draft.instructionsBn || ''}
            onChange={(e) => setDraft({ ...draft, instructionsBn: e.target.value })}
            className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            সীমাবদ্ধতা / সামঞ্জস্য নোট
          </label>
          <input
            type="text"
            value={draft.compatibilityNoteBn || ''}
            onChange={(e) => setDraft({ ...draft, compatibilityNoteBn: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-1.5"
      >
        <Save className="w-4 h-4" />
        {saving ? 'সংরক্ষণ হচ্ছে...' : 'QR সংরক্ষণ করুন'}
      </button>
    </form>
  );
}
