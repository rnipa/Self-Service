import React, { useEffect, useState } from 'react';
import { History, Save, ShieldCheck, Smartphone, Unlock } from 'lucide-react';
import { formatDateTimeBn } from '../../lib/bn';
import { DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../../lib/constants';
import { forceUnlockKiosk, saveAppSettings } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import type { AppSettings, AuditLogEntry } from '../../lib/types';

interface SettingsViewProps {
  settings: AppSettings | null;
  auditLogs: AuditLogEntry[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  auditLogs,
  adminUid,
  adminEmail,
  onToast,
}) => {
  const [draft, setDraft] = useState<Omit<AppSettings, 'updatedAt'>>({
    businessName: settings?.businessName || DEFAULT_BUSINESS_NAME,
    appName: settings?.appName || DEFAULT_APP_NAME,
    tagline: settings?.tagline || '',
    contactPhone: settings?.contactPhone || '',
    address: settings?.address || '',
    autoReturnSeconds: settings?.autoReturnSeconds || 8,
    bannerDefaultDurationSec: settings?.bannerDefaultDurationSec || 5,
    soundEnabled: settings?.soundEnabled ?? true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDraft({
      businessName: settings.businessName || DEFAULT_BUSINESS_NAME,
      appName: settings.appName || DEFAULT_APP_NAME,
      tagline: settings.tagline || '',
      contactPhone: settings.contactPhone || '',
      address: settings.address || '',
      autoReturnSeconds: settings.autoReturnSeconds || 8,
      bannerDefaultDurationSec: settings.bannerDefaultDurationSec || 5,
      soundEnabled: settings.soundEnabled ?? true,
    });
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAppSettings(draft, adminUid, adminEmail);
      onToast('সিস্টেম সেটিংস সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleForceUnlock = async () => {
    if (
      !window.confirm(
        'আপনি কি নিশ্চিতভাবে কিয়স্ক ডিসপ্লে লক মুক্ত করতে চান? এটি কেবলমাত্র কোনো অনুরোধ আটকে গেলে ব্যবহার করুন।'
      )
    )
      return;
    try {
      await forceUnlockKiosk(adminUid, adminEmail);
      onToast('কিয়স্ক ডিসপ্লে লক সফলভাবে মুক্ত করা হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#0f1f18]">সিস্টেম সেটিংস ও কিয়স্ক গাইড</h2>
        <p className="text-sm text-slate-500">
          দোকানের নাম, স্ক্রিন রিটার্ন সময়, অডিও অ্যালার্ট এবং Android কিয়স্ক মোড সেটআপ নির্দেশিকা।
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-[#0f1f18]">সাধারণ কনফিগারেশন</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">প্রতিষ্ঠানের নাম</label>
            <input
              required
              type="text"
              value={draft.businessName}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">অ্যাপ্লিকেশনের নাম</label>
            <input
              required
              type="text"
              value={draft.appName}
              onChange={(e) => setDraft({ ...draft, appName: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              সফল/বাতিল স্ক্রিন থেকে হোমে ফেরার সময় (সেকেন্ড)
            </label>
            <input
              type="number"
              min={3}
              max={60}
              value={draft.autoReturnSeconds}
              onChange={(e) =>
                setDraft({ ...draft, autoReturnSeconds: Number(e.target.value) || 8 })
              }
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ব্যানারের ডিফল্ট সময় (সেকেন্ড)
            </label>
            <input
              type="number"
              min={2}
              max={30}
              value={draft.bannerDefaultDurationSec}
              onChange={(e) =>
                setDraft({ ...draft, bannerDefaultDurationSec: Number(e.target.value) || 5 })
              }
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 pt-1">
          <input
            type="checkbox"
            checked={draft.soundEnabled}
            onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
            className="w-4 h-4 accent-emerald-700"
          />
          নতুন রিকোয়েস্ট এলে শব্দ (Notification Sound) বাজান
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => void handleForceUnlock()}
            className="h-11 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5"
          >
            <Unlock className="w-4 h-4" />
            জরুরি কিয়স্ক লক মুক্ত করুন
          </button>

          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}
          </button>
        </div>
      </form>

      {/* Honest Android Kiosk Deployment Plan */}
      <div className="bg-white rounded-3xl border border-emerald-200 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-emerald-950">
            Android ডেডিকেটেড কিয়স্ক ডিপ্লয়মেন্ট পরিকল্পনা
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          একটি সাধারণ ব্রাউজার বা PWA এককভাবে Android-এর Home, Back, Recent Apps বা নোটিফিকেশন বার সম্পূর্ণভাবে ব্লক করার নিরাপত্তা নিশ্চয়তা দিতে পারে না। নিরাপদ কিয়স্ক অভিজ্ঞতার জন্য নিচের পদ্ধতি অনুসরণ করুন:
        </p>

        <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
            <p className="font-bold text-[#0f1f18]">১. Android Lock Task Mode (Device Owner — সুপারিশকৃত)</p>
            <p className="text-xs text-slate-600">
              একটি ফ্যাক্টরি-রিসেট করা Android ফোনে শুধু কাস্টমার ডিসপ্লে (<code className="font-mono">/customer</code>) চালানো ডেডিকেটেড কিয়স্ক র‍্যাপার অ্যাপ বা MDM (যেমন: Google Android Management API) সেটআপ করুন। শুধুমাত্র এই অ্যাপটিই allowlist-এ রাখুন।
            </p>
            <p className="text-xs font-mono bg-slate-900 text-emerald-200 rounded-xl px-3 py-2 overflow-x-auto">
              adb shell dpm set-device-owner com.rubaiyapharmacy.kiosk/.DeviceAdminReceiver
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
            <p className="font-bold text-[#0f1f18]">২. PWA ও ফুলস্ক্রিন সহায়ক ব্যবস্থা</p>
            <p className="text-xs text-slate-600">
              কাস্টমার ডিসপ্লেতে <strong>অ্যাপ ইনস্টল</strong> করে Standalone মোডে চালান। Screen Wake Lock API সাপোর্ট করলে স্ক্রিন স্বয়ংক্রিয়ভাবে জাগ্রত থাকবে এবং রিফ্রেশ বা নেটওয়ার্ক পুনরুদ্ধারের পরও চলমান অনুরোধ ফিরে আসবে।
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
            <p className="font-bold text-[#0f1f18] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              ৩. কিয়স্ক মোড থেকে বের হওয়ার সুরক্ষিত প্রক্রিয়া
            </p>
            <p className="text-xs text-slate-600">
              কাস্টমার ডিসপ্লেতে কোনো অ্যাডমিন বাটন বা এক্সিট লিংক রাখা হয়নি। মালিক শুধুমাত্র Device Owner র‍্যাপারের গোপন পিন/অ্যাডমিন কমান্ড ব্যবহার করে কিয়স্ক মোড থেকে বের হবেন। অ্যাডমিন প্যানেল সর্বদা মালিকের আলাদা ফোন বা কম্পিউটার থেকে <code className="font-mono">/admin/login</code> ঠিকানায় ব্যবহার করবেন।
            </p>
          </div>
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-[#0f1f18]">সাম্প্রতিক অডিট লগ (অপরিবর্তনীয়)</h3>
        </div>
        <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">কোনো অডিট লগ পাওয়া যায়নি।</p>
          ) : (
            auditLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-emerald-950">{log.action}</span>
                  {log.transactionId && (
                    <span className="ml-2 font-mono text-slate-500">[{log.transactionId}]</span>
                  )}
                  <p className="text-slate-600 mt-0.5">{log.note}</p>
                </div>
                <div className="text-right text-slate-400">
                  <p>{log.adminEmail}</p>
                  <p>{formatDateTimeBn(log.timestamp)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
