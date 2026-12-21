import React, { useState } from 'react';
import { Check, Copy, Download, MonitorSmartphone, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { copyToClipboard } from '../lib/bn';

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'dark' }> = ({
  variant = 'light',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const btnClass =
    variant === 'light'
      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200'
      : 'bg-white/15 hover:bg-white/25 text-white border border-white/25';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setCopied(false);
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(window.location.href);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${btnClass}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        অ্যাপ ইনস্টল
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl text-[#0f1f18] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MonitorSmartphone className="w-5 h-5 text-emerald-700" />
                <h3 className="text-lg font-bold">
                  {isIOS ? 'iPhone / iPad-এ ইনস্টল করুন' : 'Chrome অ্যাপ ইনস্টল করুন'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-700 space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>
                  সাফারি ব্রাউজারের নিচের <Share className="inline w-4 h-4 text-emerald-700 mx-0.5" /> <strong>Share</strong> বাটনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                </li>
                <li>
                  উপরের ডানদিকে <strong>Add</strong> চাপুন।
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>
                    নিচের বাটন থেকে লিংক কপি করে সরাসরি <strong>Google Chrome</strong>-এর নতুন ট্যাবে খুলুন (প্রিভিউ বা ইন-অ্যাপ ব্রাউজারের বাইরে)।
                  </li>
                  <li>
                    উপরের ডানদিকে <MoreVertical className="inline w-4 h-4 text-emerald-700" /> মেনুতে ট্যাপ করুন (অথবা কম্পিউটারে অ্যাড্রেস বারের ইনস্টল আইকন)।
                  </li>
                  <li>
                    <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> নির্বাচন করে নিশ্চিত করুন।
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 py-2.5 text-xs font-bold text-emerald-900 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      লিংক কপি হয়েছে!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      লাইভ লিংক কপি করুন
                    </>
                  )}
                </button>
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  অস্থায়ী প্রিভিউ লিংকে লগইন প্রোটেকশনের কারণে Chrome-এ &quot;This app cannot be installed&quot; দেখাতে পারে। GitHub Pages / Vercel / Netlify-এ পাবলিক HTTPS লিংকে লাইভ করলে কোনো এরর ছাড়াই ফুল-স্ক্রিন (এড্রেস বার ছাড়া) অ্যাপ হিসেবে ইনস্টল হবে।
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-3 text-sm font-bold text-white transition-colors"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
};
