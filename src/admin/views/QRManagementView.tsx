import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, QrCode, Save, ShieldAlert, Sparkles, Upload } from 'lucide-react';
import { ProviderLogo } from '../../components/ProviderLogo';
import { upsertQRCode } from '../../lib/db';
import {
  buildDynamicEmvQr,
  getDefaultQrPayload,
  isDynamicQrProvider,
  parseRocketStaticMeta,
  renderQrDataUrl,
  validateEmvQr,
} from '../../lib/emvQr';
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
        <h2 className="text-xl font-extrabold text-[#0f1f18]">QR কোড ব্যবস্থাপনা</h2>
        <p className="text-sm text-slate-500">
          বিকাশ ও নগদে ডায়নামিক QR চালু রয়েছে (কাস্টমারের মোট টাকা অটোমেটিক বসে যাবে)। রকেটের QR নিজস্ব ফরম্যাটে হওয়ায় অক্ষত স্ট্যাটিক QR হিসেবে কাজ করবে।
        </p>
      </div>

      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          গুরুত্বপূর্ণ: পেমেন্ট স্বয়ংক্রিয়ভাবে যাচাই হয় না। ডায়নামিক বা স্ট্যাটিক QR—উভয় ক্ষেত্রেই কাস্টমারকে নগদ টাকা দেওয়ার আগে নিজ ফোনে/অ্যাপে টাকা জমা হয়েছে কি না নিশ্চিত হয়ে নিন।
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
  const supportsDynamic = isDynamicQrProvider(qr.providerId);
  const isRocket = qr.providerId === 'rocket';
  const defaultPayload = getDefaultQrPayload(qr.providerId);

  const [draft, setDraft] = useState<Omit<StaticQRCode, 'updatedAt'>>({
    ...qr,
    useDynamicQr: supportsDynamic ? qr.useDynamicQr !== false : false,
    dynamicQrPayload:
      qr.dynamicQrPayload && qr.dynamicQrPayload.trim()
        ? qr.dynamicQrPayload
        : defaultPayload,
  });
  const [testAmount, setTestAmount] = useState('1020');
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const dynamicValidation = useMemo(() => {
    if (!supportsDynamic || !draft.useDynamicQr) return null;
    return validateEmvQr(draft.dynamicQrPayload || '');
  }, [supportsDynamic, draft.useDynamicQr, draft.dynamicQrPayload]);

  const rocketMeta = useMemo(() => {
    if (!isRocket) return null;
    return parseRocketStaticMeta(draft.dynamicQrPayload || '');
  }, [isRocket, draft.dynamicQrPayload]);

  useEffect(() => {
    let cancelled = false;

    if (supportsDynamic && draft.useDynamicQr) {
      if (!dynamicValidation?.valid) {
        setPreviewDataUrl('');
        return;
      }
      const amt = Math.max(1, Number(testAmount) || 1020);
      try {
        const { payload } = buildDynamicEmvQr(draft.dynamicQrPayload || '', amt);
        void renderQrDataUrl(payload, 280).then((url) => {
          if (!cancelled) setPreviewDataUrl(url);
        });
      } catch {
        setPreviewDataUrl('');
      }
      return () => {
        cancelled = true;
      };
    }

    if (isRocket && !draft.qrImageUrl && draft.dynamicQrPayload?.trim()) {
      void renderQrDataUrl(draft.dynamicQrPayload.trim(), 280)
        .then((url) => {
          if (!cancelled) setPreviewDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) setPreviewDataUrl('');
        });
      return () => {
        cancelled = true;
      };
    }

    setPreviewDataUrl('');
    return () => {
      cancelled = true;
    };
  }, [
    supportsDynamic,
    isRocket,
    draft.useDynamicQr,
    draft.dynamicQrPayload,
    draft.qrImageUrl,
    dynamicValidation?.valid,
    testAmount,
  ]);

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
    if (supportsDynamic && draft.useDynamicQr && dynamicValidation && !dynamicValidation.valid) {
      onToast(dynamicValidation.reason || 'সঠিক EMV/BanglaQR স্ট্রিং দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertQRCode(draft, adminUid, adminEmail);
      onToast(
        `${draft.providerNameBn} ${draft.useDynamicQr ? 'ডায়নামিক' : 'স্ট্যাটিক'} QR সংরক্ষিত হয়েছে।`
      );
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

  const showingDynamicPreview = Boolean(supportsDynamic && draft.useDynamicQr && previewDataUrl);
  const showingRocketStaticPreview = Boolean(isRocket && !draft.qrImageUrl && previewDataUrl);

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
              <p className="text-xs text-slate-500">
                {supportsDynamic && draft.useDynamicQr
                  ? 'ডায়নামিক EMVCo / বাংলাQR'
                  : 'স্ট্যাটিক QR কোড'}
              </p>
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

        {/* Dynamic EMVCo/BanglaQR toggle & payload editor (bKash & Nagad) */}
        {supportsDynamic && (
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                ডায়নামিক QR চালু (মোট টাকা অটো)
              </span>
              <input
                type="checkbox"
                checked={Boolean(draft.useDynamicQr)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    useDynamicQr: e.target.checked,
                    active: e.target.checked ? true : draft.active,
                  })
                }
                className="w-4 h-4 accent-emerald-700"
              />
            </label>

            {draft.useDynamicQr && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    বেস BanglaQR / EMVCo স্ট্রিং
                  </label>
                  <textarea
                    rows={3}
                    value={draft.dynamicQrPayload || ''}
                    onChange={(e) => setDraft({ ...draft, dynamicQrPayload: e.target.value })}
                    className="w-full p-2 rounded-xl border border-emerald-200 bg-white text-[11px] font-mono break-all leading-snug"
                    placeholder="000201..."
                  />
                  {dynamicValidation?.valid ? (
                    <p className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        সঠিক: {dynamicValidation.storeName || dynamicValidation.merchantName || 'মার্চেন্ট'}
                        {dynamicValidation.merchantCity ? ` (${dynamicValidation.merchantCity})` : ''}
                        {dynamicValidation.terminalLabel ? ` · ${dynamicValidation.terminalLabel}` : ''}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] font-semibold text-rose-700">
                      {dynamicValidation?.reason}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-emerald-900">
                    টেস্ট অ্যামাউন্ট (৳):
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    value={testAmount}
                    onChange={(e) => setTestAmount(e.target.value)}
                    className="w-24 h-8 px-2 rounded-lg border border-emerald-200 bg-white text-xs font-bold text-right tabular-nums"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* Rocket proprietary static QR payload box */}
        {isRocket && (
          <div className="rounded-2xl bg-purple-50/70 border border-purple-200 p-3 space-y-2">
            <p className="text-[11px] font-bold text-purple-950">
              স্ট্যাটিক রকেট QR স্ট্রিং (ডায়নামিক নয়)
            </p>
            <textarea
              rows={2}
              value={draft.dynamicQrPayload || ''}
              onChange={(e) => setDraft({ ...draft, dynamicQrPayload: e.target.value })}
              className="w-full p-2 rounded-xl border border-purple-200 bg-white text-[11px] font-mono break-all leading-snug"
              placeholder="0003101..."
            />
            <p className="text-[11px] text-purple-900 leading-snug">
              {rocketMeta?.merchantName
                ? `${rocketMeta.merchantName}${rocketMeta.mobile ? ` · ${rocketMeta.mobile}` : ''} — `
                : ''}
              রকেটের এই কোডটি নিজস্ব ফরম্যাটের (কারেন্সি ও CRC নেই), তাই স্ক্যানিং ঠিক রাখতে এটি অক্ষত স্ট্যাটিক QR হিসেবে দেখানো হচ্ছে।
            </p>
          </div>
        )}

        {/* Preview Box */}
        <div className="aspect-square w-full max-w-[230px] mx-auto rounded-2xl border-2 border-dashed border-slate-200 bg-white flex flex-col items-center justify-center p-2.5 overflow-hidden">
          {showingDynamicPreview || showingRocketStaticPreview ? (
            <img
              src={previewDataUrl}
              alt={
                showingDynamicPreview
                  ? `${draft.providerNameBn} ডায়নামিক QR প্রিভিউ`
                  : `${draft.providerNameBn} স্ট্যাটিক QR প্রিভিউ`
              }
              className="w-full h-full object-contain"
            />
          ) : draft.qrImageUrl ? (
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
        {showingDynamicPreview && (
          <p className="text-center text-[11px] font-semibold text-emerald-800 -mt-2">
            প্রিভিউ: {Number(testAmount) || 1020} টাকার ডায়নামিক QR (স্ক্যান করে পরীক্ষা করুন)
          </p>
        )}
        {showingRocketStaticPreview && (
          <p className="text-center text-[11px] font-semibold text-purple-800 -mt-2">
            প্রিভিউ: অরিজিনাল স্ট্যাটিক রকেট QR
          </p>
        )}

        <label className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
          <Upload className="w-4 h-4" />
          {draft.qrImageUrl ? 'নতুন স্ট্যাটিক QR প্রতিস্থাপন করুন' : 'বিকল্প স্ট্যাটিক QR আপলোড করুন'}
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
