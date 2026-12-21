import React, { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Unlock, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { normalizeKioskPin, verifyKioskPin } from '../lib/kioskLock';
import type { AppSettings } from '../lib/types';

interface KioskUnlockModalProps {
  pinHash?: string;
  onUnlocked: () => void;
  onCancel?: () => void;
  title?: string;
  subtitle?: string;
  cancelLabel?: string;
}

export const KioskUnlockModal: React.FC<KioskUnlockModalProps> = ({
  pinHash,
  onUnlocked,
  onCancel,
  title = 'কাস্টমার মোড লক করা আছে',
  subtitle = 'কাস্টমার ভিউ থেকে বের হতে অথবা অ্যাডমিন প্যানেলে যেতে নির্ধারিত পাসওয়ার্ড দিন।',
  cancelLabel = 'ফিরে যান',
}) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalized = normalizeKioskPin(pin);
    if (!normalized) {
      setError('অনুগ্রহ করে পাসওয়ার্ড লিখুন।');
      return;
    }

    setChecking(true);
    try {
      let targetHash = pinHash;
      if (!targetHash) {
        try {
          const snap = await getDoc(doc(db, 'settings', 'app_config'));
          if (snap.exists()) {
            targetHash = (snap.data() as AppSettings).kioskExitPinHash;
          }
        } catch {
          // Offline or unavailable: fall back to local hash/default
        }
      }

      const ok = await verifyKioskPin(normalized, targetHash);
      if (ok) {
        onUnlocked();
      } else {
        setError('ভুল পাসওয়ার্ড! অনুগ্রহ করে সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-sm bg-white text-[#0f1f18] rounded-3xl shadow-2xl overflow-hidden animate-fade-up">
        <div className="px-5 py-4 bg-emerald-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-emerald-300 shrink-0" />
            <h3 className="text-base font-bold">{title}</h3>
          </div>
          {onCancel && (
            <button
              type="button"
              disabled={checking}
              onClick={onCancel}
              aria-label="বন্ধ করুন"
              className="p-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{subtitle}</p>

          <div>
            <label
              htmlFor="kiosk-exit-pin"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              এক্সিট পাসওয়ার্ড
            </label>
            <div className="relative">
              <input
                id="kiosk-exit-pin"
                type={showPin ? 'text' : 'password'}
                autoFocus
                autoComplete="off"
                placeholder="পাসওয়ার্ড লিখুন..."
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError('');
                }}
                className="w-full h-12 pl-4 pr-11 rounded-2xl border border-slate-300 focus:border-emerald-700 focus:outline-none text-base font-bold tracking-wider"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl text-slate-500 hover:bg-slate-100"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {onCancel && (
              <button
                type="button"
                disabled={checking}
                onClick={onCancel}
                className="flex-1 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
              >
                {cancelLabel}
              </button>
            )}
            <button
              type="submit"
              disabled={checking}
              className="flex-1 h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              {checking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  যাচাই হচ্ছে...
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  আনলক করুন
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
