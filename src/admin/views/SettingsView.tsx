import React, { useEffect, useState } from 'react';
import { Bell, CloudUpload, Download, History, Lock, Music, RefreshCw, Save, Send, ShieldCheck, Smartphone, Square, Unlock, Volume2, Wifi, WifiOff } from 'lucide-react';
import {
  type AdminNotificationPermission,
  getAdminNotificationPermission,
  requestAdminNotificationPermission,
  sendTestAdminNotification,
} from '../../lib/adminNotifications';
import {
  BG_MUSIC_TRACKS,
  cacheAllBgMusicTracks,
  startBgMusic,
  stopBgMusic,
} from '../../lib/ambientMusic';
import { formatDateTimeBn, playNotificationChime, toBnDigits } from '../../lib/bn';
import { DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../../lib/constants';
import { forceUnlockKiosk, saveAppSettings } from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import { hashKioskPin, normalizeKioskPin } from '../../lib/kioskLock';
import {
  checkLanHealth,
  getLanConfig,
  saveLanConfig,
  type LanHealthResult,
} from '../../lib/lanSync';
import {
  getLocalVoiceCacheCount,
  previewVoice,
  stopVoice,
  syncCachedVoicePackFromServer,
  syncVoiceSettingsFromAdmin,
  type VoicePackSyncResult,
} from '../../lib/voiceGuide';
import type { AppSettings, AuditLogEntry, BgMusicTrack, VoiceGender } from '../../lib/types';

interface SettingsViewProps {
  settings: AppSettings | null;
  auditLogs: AuditLogEntry[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
  lanConnected?: boolean;
  lanLatencyMs?: number | null;
  lanPendingBackupCount?: number;
  onTriggerLanBackup?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  auditLogs,
  adminUid,
  adminEmail,
  onToast,
  lanConnected = false,
  lanLatencyMs = null,
  lanPendingBackupCount = 0,
  onTriggerLanBackup,
}) => {
  const [draft, setDraft] = useState<Omit<AppSettings, 'updatedAt'>>({
    businessName: settings?.businessName || DEFAULT_BUSINESS_NAME,
    appName: settings?.appName || DEFAULT_APP_NAME,
    tagline: settings?.tagline || '',
    contactPhone: settings?.contactPhone || '',
    address: settings?.address || '',
    autoReturnSeconds: settings?.autoReturnSeconds || 8,
    bannerDefaultDurationSec: settings?.bannerDefaultDurationSec || 5,
    idleAdTimeoutMinutes: settings?.idleAdTimeoutMinutes || 5,
    fullScreenAdEnabled: settings?.fullScreenAdEnabled !== false,
    kioskExitPinHash: settings?.kioskExitPinHash,
    soundEnabled: settings?.soundEnabled ?? true,
    voiceEnabled: settings?.voiceEnabled !== false,
    voiceGender: settings?.voiceGender === 'MALE' ? 'MALE' : 'FEMALE',
    adAnnouncementVoiceEnabled: settings?.adAnnouncementVoiceEnabled !== false,
    adAnnouncementIntervalMinutes: settings?.adAnnouncementIntervalMinutes ?? 5,
    bgMusicEnabled: Boolean(settings?.bgMusicEnabled),
    bgMusicTrack: settings?.bgMusicTrack || 'calm_chime',
    bgMusicVolume: settings?.bgMusicVolume ?? 25,
    bgMusicCustomUrl: settings?.bgMusicCustomUrl || '',
  });
  const [newKioskPin, setNewKioskPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingMusic, setSavingMusic] = useState(false);
  const [previewingMusic, setPreviewingMusic] = useState(false);
  const [syncingPack, setSyncingPack] = useState(false);
  const [musicCachedCount, setMusicCachedCount] = useState<number>(0);
  const [voiceCachedCount, setVoiceCachedCount] = useState<number>(0);
  const [packStatus, setPackStatus] = useState<VoicePackSyncResult | null>(null);
  const [notifPerm, setNotifPerm] = useState<AdminNotificationPermission>('prompt');
  const [testingNotif, setTestingNotif] = useState(false);
  const [lanDraft, setLanDraft] = useState(() => getLanConfig());
  const [lanTesting, setLanTesting] = useState(false);
  const [lanTestResult, setLanTestResult] = useState<LanHealthResult | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => {
    void getAdminNotificationPermission().then(setNotifPerm);
    void cacheAllBgMusicTracks().then((res) => setMusicCachedCount(res.cached));
    void getLocalVoiceCacheCount().then(setVoiceCachedCount);
    return () => {
      stopBgMusic();
    };
  }, []);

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
      idleAdTimeoutMinutes: settings.idleAdTimeoutMinutes || 5,
      fullScreenAdEnabled: settings.fullScreenAdEnabled !== false,
      kioskExitPinHash: settings.kioskExitPinHash,
      soundEnabled: settings.soundEnabled ?? true,
      voiceEnabled: settings.voiceEnabled !== false,
      voiceGender: settings.voiceGender === 'MALE' ? 'MALE' : 'FEMALE',
      adAnnouncementVoiceEnabled: settings.adAnnouncementVoiceEnabled !== false,
      adAnnouncementIntervalMinutes: settings.adAnnouncementIntervalMinutes ?? 5,
      bgMusicEnabled: Boolean(settings.bgMusicEnabled),
      bgMusicTrack: settings.bgMusicTrack || 'calm_chime',
      bgMusicVolume: settings.bgMusicVolume ?? 25,
      bgMusicCustomUrl: settings.bgMusicCustomUrl || '',
    });
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPin = normalizeKioskPin(newKioskPin);
    if (cleanedPin && cleanedPin.length < 4) {
      onToast('কাস্টমার মোড এক্সিট পাসওয়ার্ড কমপক্ষে ৪ অক্ষর বা সংখ্যার হতে হবে।', 'error');
      return;
    }
    const trimmedAudioUrl = (draft.bgMusicCustomUrl || '').trim();
    if (trimmedAudioUrl && !/^https:\/\/.+/i.test(trimmedAudioUrl)) {
      onToast('কাস্টম ব্যাকগ্রাউন্ড মিউজিকের লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।', 'error');
      return;
    }

    setSaving(true);
    try {
      let pinHash = draft.kioskExitPinHash;
      if (cleanedPin) {
        pinHash = await hashKioskPin(cleanedPin);
      }
      const nextSettings = { ...draft, kioskExitPinHash: pinHash };
      await saveAppSettings(nextSettings, adminUid, adminEmail);
      syncVoiceSettingsFromAdmin(nextSettings);
      setNewKioskPin('');
      onToast('সিস্টেম সেটিংস ও ভয়েস পছন্দ সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyMusicLive = async (
    overrides?: Partial<
      Pick<AppSettings, 'bgMusicEnabled' | 'bgMusicTrack' | 'bgMusicVolume' | 'bgMusicCustomUrl'>
    >
  ) => {
    const nextDraft = { ...draft, ...overrides };
    const trimmedAudioUrl = (nextDraft.bgMusicCustomUrl || '').trim();
    if (trimmedAudioUrl && !/^https:\/\/.+/i.test(trimmedAudioUrl)) {
      onToast('কাস্টম ব্যাকগ্রাউন্ড মিউজিকের লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।', 'error');
      return;
    }
    setDraft(nextDraft);
    setSavingMusic(true);
    try {
      await saveAppSettings(
        { ...nextDraft, bgMusicCustomUrl: trimmedAudioUrl },
        adminUid,
        adminEmail
      );
      onToast(
        nextDraft.bgMusicEnabled
          ? 'ব্যাকগ্রাউন্ড মিউজিক কাস্টমার ডিসপ্লেতে চালু করার নির্দেশ পাঠানো হয়েছে।'
          : 'ব্যাকগ্রাউন্ড মিউজিক কাস্টমার ডিসপ্লেতে বন্ধ করা হয়েছে।'
      );
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSavingMusic(false);
    }
  };

  const handleSyncOfflineAudioPack = async () => {
    setSyncingPack(true);
    try {
      const [musicRes, voiceRes] = await Promise.all([
        cacheAllBgMusicTracks(),
        syncCachedVoicePackFromServer(),
      ]);
      setMusicCachedCount(musicRes.cached);
      setVoiceCachedCount(voiceRes.localCachedCount);
      setPackStatus(voiceRes);

      if (voiceRes.rateLimited) {
        onToast(
          `মিউজিক ${toBnDigits(musicRes.cached)}/${toBnDigits(musicRes.total)}টি ফোনে সেভ হয়েছে। তবে আজকের AI ভয়েসের ফ্রি লিমিট শেষ থাকায় নতুন স্টুডিও ভয়েস ক্লিপ এখন নামেনি।`,
          'error'
        );
      } else if (voiceRes.newlyDownloaded > 0) {
        onToast(
          `মিউজিক ${toBnDigits(musicRes.cached)}/${toBnDigits(musicRes.total)}টি এবং নতুন ${toBnDigits(voiceRes.newlyDownloaded)}টি ভয়েস ক্লিপ ফোনে সেভ হয়েছে।`
        );
      } else {
        onToast(
          `মিউজিক ${toBnDigits(musicRes.cached)}/${toBnDigits(musicRes.total)}টি এবং ${toBnDigits(voiceRes.localCachedCount)}টি ভয়েস ক্লিপ এই ডিভাইসে প্রস্তুত আছে।`
        );
      }
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    } finally {
      setSyncingPack(false);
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              নিষ্ক্রিয় থাকলে ফুল-স্ক্রিন অ্যাডে ফেরার সময় (মিনিট)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.idleAdTimeoutMinutes ?? 5}
              onChange={(e) =>
                setDraft({ ...draft, idleAdTimeoutMinutes: Math.max(1, Number(e.target.value) || 5) })
              }
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.fullScreenAdEnabled !== false}
              onChange={(e) => setDraft({ ...draft, fullScreenAdEnabled: e.target.checked })}
              className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
            />
            <div>
              <span className="block text-sm font-bold text-emerald-950">
                ফুল-স্ক্রিন অ্যাড (স্ক্রিনসেভার) চালু রাখুন
              </span>
              <span className="block text-xs text-slate-600 mt-0.5">
                চালু থাকলে কাস্টমার ডিসপ্লেতে প্রথমে ফুল-স্ক্রিন ব্যানার অ্যাড দেখাবে এবং নির্ধারিত সময় নিষ্ক্রিয় থাকলে স্বয়ংক্রিয়ভাবে আবার অ্যাডে ফিরে যাবে। বন্ধ করলে সরাসরি সার্ভিস মেনু দেখাবে।
              </span>
            </div>
          </label>

          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 px-1">
            <input
              type="checkbox"
              checked={draft.soundEnabled}
              onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-700"
            />
            নতুন রিকোয়েস্ট এলে শব্দ (Notification Sound) বাজান
          </label>

          {/* Customer Kiosk Bengali Voice Guide Settings (Male / Female) */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                <Volume2 className="w-4 h-4 text-emerald-700" />
                <span>কাস্টমার বাংলা ভয়েস নির্দেশনা (Male / Female)</span>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.voiceEnabled !== false}
                  onChange={(e) => setDraft({ ...draft, voiceEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
                {draft.voiceEnabled !== false ? 'চালু আছে' : 'বন্ধ আছে'}
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    value: 'FEMALE' as VoiceGender,
                    title: 'নারী কণ্ঠ (Female)',
                    subtitle: 'স্পষ্ট, নম্র ও স্বাগতমপূর্ণ কণ্ঠ',
                  },
                  {
                    value: 'MALE' as VoiceGender,
                    title: 'পুরুষ কণ্ঠ (Male)',
                    subtitle: 'স্পষ্ট, শান্ত ও পেশাদার কণ্ঠ',
                  },
                ] as const
              ).map((option) => {
                const selected = (draft.voiceGender || 'FEMALE') === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, voiceGender: option.value })}
                    className={`text-left rounded-xl border-2 p-3 transition-all ${
                      selected
                        ? 'border-emerald-700 bg-white shadow-xs'
                        : 'border-slate-200 bg-white/70 hover:border-emerald-300'
                    }`}
                  >
                    <span className="block text-sm font-extrabold text-[#0f1f18]">
                      {option.title}
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">{option.subtitle}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void previewVoice(draft.voiceGender === 'MALE' ? 'MALE' : 'FEMALE').then(
                    (status) => {
                      if (status === 'rate_limited') {
                        onToast(
                          'আজকের AI ভয়েসের ফ্রি লিমিট শেষ — আপাতত ডিভাইসের বাংলা ভয়েস চলছে। বেশি কোটার জন্য Settings > Secrets থেকে পেইড কী ব্যবহার করুন।',
                          'error'
                        );
                      }
                    }
                  );
                }}
                className="h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                ভয়েস টেস্ট করে শুনুন
              </button>
              <button
                type="button"
                onClick={stopVoice}
                className="h-9 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              >
                থামান
              </button>
              <span className="text-[11px] text-slate-600">
                পছন্দ বদলে নিচের <strong>সেটিংস সংরক্ষণ করুন</strong> বাটনে ক্লিক করলে কাস্টমার ফোনেও অটোমেটিক বদলে যাবে।
              </span>
            </div>

            {/* Automatic Announcement Voice during Full-Screen Ad Mode */}
            <div className="pt-3 mt-1 border-t border-emerald-200/80 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.adAnnouncementVoiceEnabled !== false}
                  onChange={(e) =>
                    setDraft({ ...draft, adAnnouncementVoiceEnabled: e.target.checked })
                  }
                  className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
                />
                <div>
                  <span className="block text-xs font-bold text-emerald-950">
                    ফুল-স্ক্রিন অ্যাড চলাকালীন নিচের ঘোষণা অটোমেটিক পড়ে শোনাবে
                  </span>
                  <span className="block text-[11px] text-slate-600 mt-0.5">
                    শুধু অ্যাড স্ক্রিনসেভার চলাকালীন বাজবে—কাস্টমার লেনদেন করার সময় কখনোই বাধা দেবে না।
                  </span>
                </div>
              </label>

              {draft.adAnnouncementVoiceEnabled !== false && (
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <span className="text-xs font-semibold text-emerald-900">কত মিনিট পরপর:</span>
                  {[5, 10, 15].map((mins) => {
                    const active = (draft.adAnnouncementIntervalMinutes ?? 5) === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, adAnnouncementIntervalMinutes: mins })
                        }
                        className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors ${
                          active
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-200'
                        }`}
                      >
                        {toBnDigits(mins)} মিনিট
                      </button>
                    );
                  })}
                  <input
                    type="number"
                    min={1}
                    max={60}
                    aria-label="কাস্টম মিনিট"
                    value={draft.adAnnouncementIntervalMinutes ?? 5}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        adAnnouncementIntervalMinutes: Math.max(
                          1,
                          Math.min(60, Number(e.target.value) || 5)
                        ),
                      })
                    }
                    className="w-16 h-8 px-2 rounded-lg border border-emerald-200 bg-white text-xs font-bold text-center tabular-nums"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Calm Pharmacy Background Music Settings */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-teal-950">
                <Music className="w-4 h-4 text-teal-700" />
                <span>হালকা ব্যাকগ্রাউন্ড মিউজিক (ফার্মেসি অ্যাম্বিয়েন্ট)</span>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-teal-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draft.bgMusicEnabled)}
                  onChange={(e) => setDraft({ ...draft, bgMusicEnabled: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
                {draft.bgMusicEnabled ? 'চালু আছে' : 'বন্ধ আছে'}
              </label>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              ফার্মেসির শান্ত পরিবেশের জন্য এটি ডিফল্টভাবে বন্ধ থাকে—প্রয়োজন হলে চালু করুন। বাংলা ভয়েস নির্দেশনা বা ঘোষণা চললে মিউজিকের ভলিউম অটোমেটিক কমে যাবে।
            </p>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {BG_MUSIC_TRACKS.map((track) => {
                const selected = (draft.bgMusicTrack || 'calm_chime') === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      const nextTrack: BgMusicTrack = track.id;
                      setDraft({ ...draft, bgMusicTrack: nextTrack });
                      if (previewingMusic) {
                        startBgMusic({
                          track: nextTrack,
                          volumePercent: draft.bgMusicVolume ?? 25,
                          customUrl: '',
                        });
                      }
                    }}
                    className={`text-left rounded-xl border-2 p-3 transition-all ${
                      selected
                        ? 'border-teal-700 bg-white shadow-xs'
                        : 'border-slate-200 bg-white/75 hover:border-teal-300'
                    }`}
                  >
                    <span className="block text-xs font-extrabold text-[#0f1f18]">
                      {track.titleBn}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      {track.subtitleBn}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-teal-950 whitespace-nowrap">
                ভলিউম: <span className="tabular-nums">{toBnDigits(draft.bgMusicVolume ?? 25)}%</span>
              </label>
              <input
                type="range"
                min={5}
                max={80}
                step={5}
                value={draft.bgMusicVolume ?? 25}
                onChange={(e) => {
                  const vol = Number(e.target.value) || 25;
                  setDraft({ ...draft, bgMusicVolume: vol });
                  if (previewingMusic) {
                    startBgMusic({
                      track: draft.bgMusicTrack || 'calm_chime',
                      volumePercent: vol,
                      customUrl: draft.bgMusicCustomUrl || '',
                    });
                  }
                }}
                className="flex-1 min-w-[140px] accent-teal-700"
              />
              <button
                type="button"
                onClick={() => {
                  if (previewingMusic) {
                    stopBgMusic();
                    setPreviewingMusic(false);
                  } else {
                    startBgMusic({
                      track: draft.bgMusicTrack || 'calm_chime',
                      volumePercent: draft.bgMusicVolume ?? 25,
                      customUrl: draft.bgMusicCustomUrl || '',
                    });
                    setPreviewingMusic(true);
                  }
                }}
                className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                {previewingMusic ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    থামান
                  </>
                ) : (
                  <>
                    <Music className="w-3.5 h-3.5" />
                    শুনে দেখুন
                  </>
                )}
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-teal-950 mb-1">
                কাস্টম মিউজিক লিংক (ঐচ্ছিক — সরাসরি https:// MP3 লিংক)
              </label>
              <input
                type="url"
                placeholder="ফাঁকা রাখলে উপরের বিল্ট-ইন শান্ত মিউজিক বাজবে"
                value={draft.bgMusicCustomUrl || ''}
                onChange={(e) => setDraft({ ...draft, bgMusicCustomUrl: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-teal-200 bg-white text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-teal-200/80">
              <button
                type="button"
                disabled={savingMusic}
                onClick={() => void handleApplyMusicLive({ bgMusicEnabled: !draft.bgMusicEnabled })}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  draft.bgMusicEnabled
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                {savingMusic
                  ? 'পাঠানো হচ্ছে...'
                  : draft.bgMusicEnabled
                  ? 'এখনই কাস্টমার ফোনে বন্ধ করুন'
                  : 'এখনই কাস্টমার ফোনে চালু করুন'}
              </button>
              <button
                type="button"
                disabled={savingMusic}
                onClick={() => void handleApplyMusicLive()}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-teal-100 border border-teal-300 text-teal-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5 text-teal-700" />
                মিউজিক আপডেট পাঠান
              </button>
              <span className="text-[11px] text-teal-900/80">
                নিচে স্ক্রল না করেই কাস্টমার ডিসপ্লেতে সাথে সাথে চালু/বন্ধ হবে।
              </span>
            </div>
          </div>

          {/* Offline Local Audio Pack (Music + Cached AI Voice Clips) */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-sky-950">
                <Download className="w-4 h-4 text-sky-700" />
                <span>অফলাইন অডিও প্যাক (ফোনে সংরক্ষণ)</span>
              </div>
              <span className="text-xs font-bold text-sky-900 tabular-nums">
                মিউজিক {toBnDigits(musicCachedCount)}/{toBnDigits(BG_MUSIC_TRACKS.length)} · ভয়েস {toBnDigits(voiceCachedCount)}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              চারটি বিল্ট-ইন ফার্মেসি মিউজিক এবং সার্ভার থেকে প্রাপ্ত বাংলা ভয়েস ক্লিপ একবার ডাউনলোড করলে ফোনের লোকাল স্টোরেজে সংরক্ষিত থাকে—পরবর্তীতে ইন্টারনেট ছাড়াই সাথে সাথে বাজে।
            </p>
            {packStatus?.rateLimited && (
              <p className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                আজকের Gemini AI ভয়েসের ফ্রি লিমিট (দিনে ১০টি) শেষ হয়ে গেছে
                {packStatus.retryAfterSec > 0
                  ? ` — আনুমানিক ${toBnDigits(Math.max(1, Math.ceil(packStatus.retryAfterSec / 60)))} মিনিট পর আবার চালু হবে।`
                  : '।'}
                {' '}স্টুডিও-মানের নারী/পুরুষ বাংলা ভয়েস নিরবচ্ছিন্নভাবে পেতে Settings → Secrets থেকে পেইড API কী যুক্ত করুন।
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingPack}
                onClick={() => void handleSyncOfflineAudioPack()}
                className="h-9 px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className={`w-3.5 h-3.5 ${syncingPack ? 'animate-pulse' : ''}`} />
                {syncingPack ? 'ডাউনলোড হচ্ছে...' : 'ফোনে অডিও প্যাক ডাউনলোড/আপডেট করুন'}
              </button>
              <span className="text-[11px] text-slate-600">
                কাস্টমার ডিসপ্লে ওপেন হলেই এটি অটোমেটিক ফোনে সংরক্ষিত হয়।
              </span>
            </div>
          </div>

          {/* Admin-only Native / Browser Notification Control */}
          <div className="rounded-2xl border border-emerald-900/10 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0f1f18]">
                <Bell className="w-4 h-4 text-emerald-700" />
                <span>অ্যাডমিন নোটিফিকেশন (কাস্টমার ডিসপ্লেতে বন্ধ)</span>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                  notifPerm === 'granted'
                    ? 'bg-emerald-100 text-emerald-900'
                    : notifPerm === 'denied'
                    ? 'bg-rose-100 text-rose-900'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {notifPerm === 'granted'
                  ? 'চালু আছে'
                  : notifPerm === 'denied'
                  ? 'অনুমতি বন্ধ'
                  : notifPerm === 'unsupported'
                  ? 'অসমর্থিত'
                  : 'অনুমতি প্রয়োজন'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              কাস্টমার নতুন রিকোয়েস্ট পাঠালে অ্যাডমিন ফোনে শব্দ, ভাইব্রেশন ও নোটিফিকেশন ব্যানার দেখাবে। ট্যাপ করলে সরাসরি <strong>নতুন রিকোয়েস্ট</strong> পেজে নিয়ে যাবে। ব্যাকগ্রাউন্ডে নিরবচ্ছিন্ন অ্যালার্ট পেতে ফোনের Battery Optimization বন্ধ করে রাখুন।
            </p>
            <div className="flex flex-wrap gap-2">
              {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={async () => {
                    const next = await requestAdminNotificationPermission();
                    setNotifPerm(next);
                    if (next === 'granted') {
                      onToast('অ্যাডমিন নোটিফিকেশন চালু হয়েছে।');
                    } else if (next === 'denied') {
                      onToast(
                        'ফোনের Settings → Apps → রুবাইয়া সেবা → Notifications থেকে চালু করুন।',
                        'error'
                      );
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" />
                  নোটিফিকেশন চালু করুন
                </button>
              )}
              <button
                type="button"
                disabled={testingNotif}
                onClick={async () => {
                  setTestingNotif(true);
                  try {
                    if (notifPerm !== 'granted') {
                      const next = await requestAdminNotificationPermission();
                      setNotifPerm(next);
                    }
                    if (draft.soundEnabled) playNotificationChime();
                    const ok = await sendTestAdminNotification();
                    if (ok) {
                      onToast('টেস্ট নোটিফিকেশন পাঠানো হয়েছে।');
                    } else {
                      onToast('নোটিফিকেশন অনুমতি চালু করুন, তারপর আবার চেষ্টা করুন।', 'error');
                    }
                  } finally {
                    setTestingNotif(false);
                  }
                }}
                className="h-10 px-4 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5 text-emerald-700" />
                {testingNotif ? 'পাঠানো হচ্ছে...' : 'টেস্ট নোটিফিকেশন পাঠান'}
              </button>
            </div>
          </div>
        </div>

        {/* Kiosk Exit Password Setting */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="admin-kiosk-pin-input"
              className="text-sm font-bold text-[#0f1f18] flex items-center gap-1.5"
            >
              <Lock className="w-4 h-4 text-emerald-700" />
              কাস্টমার মোড লক/এক্সিট পাসওয়ার্ড পরিবর্তন
            </label>
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                settings?.kioskExitPinHash
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {settings?.kioskExitPinHash
                ? 'কাস্টম পাসওয়ার্ড চালু আছে'
                : 'ডিফল্ট পাসওয়ার্ড (১২৩৪) চালু আছে'}
            </span>
          </div>
          <input
            id="admin-kiosk-pin-input"
            type="password"
            autoComplete="new-password"
            placeholder="নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৪ সংখ্যা/অক্ষর, পরিবর্তন না করলে ফাঁকা রাখুন)"
            value={newKioskPin}
            onChange={(e) => setNewKioskPin(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
          />
          <p className="text-xs text-slate-600 leading-relaxed">
            কাস্টমার ডিসপ্লে চালু থাকলে বের হতে বা অ্যাডমিন প্যানেলে যেতে এই পাসওয়ার্ড লাগবে। ফোনের <strong>App Pinning</strong> চালু করে দিলে কাস্টমার অ্যাপের বাইরেও যেতে পারবে না।
          </p>
        </div>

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

      {/* Local Wi-Fi Router (LAN) & Automatic Cloud Backup Card */}
      <div className="bg-white rounded-3xl border border-emerald-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {lanConnected && lanDraft.enabled ? (
              <Wifi className="w-5 h-5 text-emerald-700" />
            ) : (
              <WifiOff className="w-5 h-5 text-slate-500" />
            )}
            <div>
              <h3 className="text-base font-bold text-emerald-950">
                লোকাল ওয়াইফাই (LAN) ও অটো ক্লাউড ব্যাকআপ
              </h3>
              <p className="text-xs text-slate-500">
                একই রাউটারে ইন্টারনেট ছাড়াই দ্রুত লেনদেন + নেট থাকলে অটো Firebase ব্যাকআপ।
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
              !lanDraft.enabled
                ? 'bg-slate-100 text-slate-600'
                : lanConnected
                ? 'bg-emerald-100 text-emerald-900'
                : 'bg-rose-100 text-rose-800'
            }`}
          >
            {!lanDraft.enabled
              ? 'বন্ধ আছে'
              : lanConnected
              ? lanLatencyMs
                ? `সংযুক্ত · ${toBnDigits(lanLatencyMs)} ms`
                : 'সংযুক্ত'
              : 'সংযোগ বিচ্ছিন্ন'}
          </span>
        </div>

        <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
          <input
            type="checkbox"
            checked={lanDraft.enabled}
            onChange={(e) => {
              const next = { ...lanDraft, enabled: e.target.checked };
              setLanDraft(next);
            }}
            className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
          />
          <div>
            <span className="block text-sm font-bold text-emerald-950">
              লোকাল রাউটার (LAN) মোড চালু করুন
            </span>
            <span className="block text-xs text-slate-600 mt-0.5">
              চালু থাকলে নতুন রিকোয়েস্ট ও অনুমোদন প্রথমে দোকানের লোকাল হাবের মাধ্যমে ১০ মিলিসেকেন্ডের কম সময়ে সম্পন্ন হবে। হাব বন্ধ থাকলে স্বয়ংক্রিয়ভাবে Firebase-এ চলবে।
            </span>
          </div>
        </label>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              হাব ঠিকানা (Hub URL)
            </label>
            <input
              type="text"
              placeholder="http://192.168.0.105:4040"
              value={lanDraft.hubUrl}
              onChange={(e) => setLanDraft({ ...lanDraft, hubUrl: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              পেয়ারিং কোড (Shop Key)
            </label>
            <input
              type="password"
              autoComplete="off"
              placeholder="হাব স্ক্রিনে দেখানো ৬ সংখ্যার কোড"
              value={lanDraft.pairingKey}
              onChange={(e) => setLanDraft({ ...lanDraft, pairingKey: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
        </div>

        {lanTestResult && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-semibold ${
              lanTestResult.ok
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {lanTestResult.ok
              ? `সংযুক্ত · গতির সময়: ${toBnDigits(lanTestResult.latencyMs)} ms · ব্যাকআপ বাকি: ${toBnDigits(
                  lanTestResult.pendingBackupCount || 0
                )}টি`
              : lanTestResult.error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={lanTesting}
              onClick={async () => {
                setLanTesting(true);
                setLanTestResult(null);
                try {
                  const res = await checkLanHealth(lanDraft);
                  setLanTestResult(res);
                  if (res.ok) {
                    onToast(`লোকাল হাব সংযুক্ত (${toBnDigits(res.latencyMs)} ms)।`);
                  } else {
                    onToast(res.error || 'লোকাল হাব পাওয়া যায়নি।', 'error');
                  }
                } finally {
                  setLanTesting(false);
                }
              }}
              className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${lanTesting ? 'animate-spin' : ''}`} />
              {lanTesting ? 'পরীক্ষা চলছে...' : 'কানেকশন পরীক্ষা করুন'}
            </button>

            {onTriggerLanBackup && lanDraft.enabled && (
              <button
                type="button"
                disabled={backingUp}
                onClick={async () => {
                  setBackingUp(true);
                  try {
                    await onTriggerLanBackup();
                  } finally {
                    setBackingUp(false);
                  }
                }}
                className="h-10 px-4 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-1.5"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {backingUp
                  ? 'ব্যাকআপ হচ্ছে...'
                  : `এখনই ক্লাউডে ব্যাকআপ দিন (${toBnDigits(lanPendingBackupCount)})`}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const saved = saveLanConfig(lanDraft);
              setLanDraft(saved);
              onToast(
                saved.enabled
                  ? 'লোকাল LAN সেটিংস সংরক্ষিত ও চালু করা হয়েছে।'
                  : 'লোকাল LAN মোড বন্ধ করা হয়েছে (Firebase চালু)।'
              );
            }}
            className="h-10 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            LAN সেটিংস সংরক্ষণ করুন
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
          দোকানের একই Wi-Fi রাউটারে থাকা একটি কম্পিউটারে <code className="font-mono font-semibold">lan-hub/start-windows.bat</code> (অথবা অন্য একটি Android ফোনের Termux-এ <code className="font-mono font-semibold">node lan-hub/server.mjs</code>) চালু রাখুন। সেখানে দেখানো ঠিকানা ও পেয়ারিং কোড এখানে দিন এবং কাস্টমার ফোনের মোড নির্বাচন স্ক্রিনের Wi-Fi আইকনে একই ঠিকানা বসান।
        </p>
      </div>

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
              একটি ফ্যাক্টরি-রিসেট করা Android ফোনে শুধু কাস্টমার ডিসপ্লে (<code className="font-mono">/#/customer</code>) চালানো ডেডিকেটেড কিয়স্ক র‍্যাপার অ্যাপ বা MDM (যেমন: Google Android Management API) সেটআপ করুন। শুধুমাত্র এই অ্যাপটিই allowlist-এ রাখুন।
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
              কাস্টমার ডিসপ্লেতে কোনো অ্যাডমিন বাটন বা এক্সিট লিংক রাখা হয়নি। মালিক শুধুমাত্র Device Owner র‍্যাপারের গোপন পিন/অ্যাডমিন কমান্ড ব্যবহার করে কিয়স্ক মোড থেকে বের হবেন। অ্যাডমিন প্যানেল সর্বদা মালিকের আলাদা ফোন বা কম্পিউটার থেকে <code className="font-mono">/#/admin/login</code> ঠিকানায় ব্যবহার করবেন।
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
