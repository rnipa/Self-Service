import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Hand, Lock } from 'lucide-react';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from '../lib/constants';
import type { PromotionalBanner } from '../lib/types';

interface FullScreenAdOverlayProps {
  banners: PromotionalBanner[];
  businessName?: string;
  appName?: string;
  defaultDurationSec?: number;
  announcements?: string[];
  onStart: () => void;
  onRequestUnlock?: () => void;
}

const FALLBACK_SLIDES: PromotionalBanner[] = [
  {
    id: 'fallback-mfs',
    titleBn: 'বিকাশ, নগদ ও রকেটে দ্রুত টাকা পাঠান',
    subtitleBn: 'রুবাইয়া ফার্মেসির সেলফ-সার্ভিস কাউন্টারে নিরাপদ, সহজ ও ঝামেলামুক্ত ডিজিটাল লেনদেন।',
    imageUrl: BRAND_ASSETS.bannerMfs,
    durationSec: 5,
    order: 1,
    active: true,
  },
  {
    id: 'fallback-recharge',
    titleBn: 'সকল অপারেটরে তাৎক্ষণিক মোবাইল রিচার্জ',
    subtitleBn: 'গ্রামীণফোন, রবি, এয়ারটেল ও বাংলালিংক — এক জায়গায় সব অপারেটরের রিচার্জ সেবা।',
    imageUrl: BRAND_ASSETS.bannerRecharge,
    durationSec: 5,
    order: 2,
    active: true,
  },
  {
    id: 'fallback-cashout',
    titleBn: 'সহজে QR স্ক্যান করে ক্যাশ আউট করুন',
    subtitleBn: 'নিজের ফোনে পেমেন্ট সম্পন্ন করুন, যাচাই শেষে সরাসরি কাউন্টার থেকে নগদ টাকা নিন।',
    imageUrl: BRAND_ASSETS.bannerCashout,
    durationSec: 5,
    order: 3,
    active: true,
  },
];

export const FullScreenAdOverlay: React.FC<FullScreenAdOverlayProps> = ({
  banners,
  businessName = DEFAULT_BUSINESS_NAME,
  appName = DEFAULT_APP_NAME,
  defaultDurationSec = 5,
  announcements = [],
  onStart,
  onRequestUnlock,
}) => {
  const slides = useMemo(() => {
    const active = banners
      .filter((b) => b.active)
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return active.length > 0 ? active : FALLBACK_SLIDES;
  }, [banners]);

  const [index, setIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const slideCount = slides.length;
  const safeIndex = slideCount > 0 ? index % slideCount : 0;
  const current = slides[safeIndex];
  const durationSec = Math.max(2, Number(current?.durationSec) || defaultDurationSec || 5);

  // Depend strictly on primitive values so unrelated Firestore re-renders never reset the slideshow timer
  useEffect(() => {
    if (slideCount <= 1) return;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % slideCount);
    }, durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [slideCount, safeIndex, durationSec]);

  const tickerText =
    announcements.length > 0
      ? announcements.join('   •   ')
      : 'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম! সেবা নিতে স্ক্রিনের যেকোনো জায়গায় ট্যাপ করুন।';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="সেবা নিতে স্ক্রিনে ট্যাপ করুন"
      onClick={onStart}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onStart();
        }
      }}
      className="fixed inset-0 w-full h-[100dvh] z-40 bg-[#022c22] text-white flex flex-col justify-between overflow-hidden cursor-pointer select-none focus:outline-none"
    >
      {/* Rich emerald fallback background */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(52,211,153,0.4),transparent_55%),radial-gradient(circle_at_15%_85%,rgba(16,185,129,0.32),transparent_52%)]"
      />

      {/* Preloaded stacked slide images for zero-flash smooth crossfade */}
      {slides.map((slide, i) => {
        if (!slide.imageUrl || failedImages[slide.id]) return null;
        const isActive = i === safeIndex;
        return (
          <img
            key={slide.id}
            src={slide.imageUrl}
            alt={slide.titleBn}
            referrerPolicy="no-referrer"
            loading="eager"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ${
              isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            onError={() =>
              setFailedImages((prev) => (prev[slide.id] ? prev : { ...prev, [slide.id]: true }))
            }
          />
        );
      })}

      {/* Contrast scrim for crisp Bengali readability across the pharmacy */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#022c22]/95 via-[#022c22]/55 to-[#022c22]/65"
      />

      {/* Top Brand Bar + Live Animated Slide Progress Bars */}
      <div className="relative z-10 w-full px-5 sm:px-10 pt-4 sm:pt-6 space-y-3 sm:space-y-4 shrink-0">
        {slideCount > 1 && (
          <div className="flex items-center gap-2 max-w-5xl mx-auto">
            {slides.map((slide, i) => (
              <div
                key={slide.id}
                className="flex-1 h-1.5 rounded-full bg-white/25 overflow-hidden"
              >
                {i < safeIndex ? (
                  <div className="h-full w-full rounded-full bg-emerald-300/75" />
                ) : i === safeIndex ? (
                  <div
                    key={`${slide.id}-${safeIndex}`}
                    className="h-full w-full rounded-full bg-emerald-300 animate-ad-progress"
                    style={{ animationDuration: `${durationSec}s` }}
                  />
                ) : (
                  <div className="h-full w-0 rounded-full bg-emerald-300" />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={BRAND_ASSETS.logo}
              alt={businessName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl object-cover shadow-lg ring-2 ring-white/25 shrink-0"
            />
            <div>
              <p className="text-base sm:text-2xl font-extrabold text-white leading-tight drop-shadow-xs">
                {businessName}
              </p>
              <p className="text-xs sm:text-sm text-emerald-200 font-medium leading-tight">
                {appName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-emerald-100/90 font-medium">
              বিকাশ · নগদ · রকেট · রিচার্জ · ক্যাশ আউট
            </span>
            {onRequestUnlock && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestUnlock();
                }}
                aria-label="কাস্টমার মোড আনলক করুন"
                title="পাসওয়ার্ড দিয়ে বের হন"
                className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/45 text-emerald-100/80 hover:text-white flex items-center justify-center transition-colors backdrop-blur-xs"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Ad Message + Big Touch CTA */}
      <div className="relative z-10 w-full px-5 sm:px-10 py-4 sm:pb-10 mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
          <div key={current.id} className="max-w-2xl space-y-2.5 sm:space-y-4 animate-fade-up">
            <h1 className="text-2xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-[1.22] text-balance drop-shadow-sm">
              {current.titleBn}
            </h1>
            {current.subtitleBn && (
              <p className="text-sm sm:text-xl text-emerald-50/95 leading-relaxed max-w-xl">
                {current.subtitleBn}
              </p>
            )}
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStart();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 py-4 sm:px-8 sm:py-5 rounded-3xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-[#022c22] font-extrabold text-base sm:text-xl shadow-2xl shadow-emerald-950/50 transition-all whitespace-nowrap"
            >
              <Hand className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
              <span>সেবা নিতে ট্যাপ করুন</span>
              <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Subtle Announcement Ticker */}
      <div className="relative z-10 bg-black/35 backdrop-blur-xs border-t border-white/10 h-11 flex items-center overflow-hidden shrink-0">
        <div className="animate-marquee text-sm font-medium text-emerald-50/95 whitespace-nowrap">
          <span className="pr-16">{tickerText}</span>
          <span className="pr-16">{tickerText}</span>
        </div>
      </div>
    </div>
  );
};
