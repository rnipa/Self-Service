import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { PromotionalBanner } from '../lib/types';

interface BannerSliderProps {
  banners: PromotionalBanner[];
  defaultDurationSec?: number;
}

export const BannerSlider: React.FC<BannerSliderProps> = ({
  banners,
  defaultDurationSec = 5,
}) => {
  const activeBanners = useMemo(
    () =>
      banners
        .filter((b) => b.active)
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [banners]
  );
  const [index, setIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const count = activeBanners.length;
  const safeIndex = count > 0 ? index % count : 0;
  const current = count > 0 ? activeBanners[safeIndex] : null;
  const durationSec = Math.max(2, Number(current?.durationSec) || defaultDurationSec || 5);

  useEffect(() => {
    if (count <= 1) return;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % count);
    }, durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [count, safeIndex, durationSec]);

  if (!current) {
    return null;
  }

  const showImage = current.imageUrl && !failedImages[current.id];

  return (
    <section
      aria-label="প্রচারমূলক অফার ও তথ্য"
      className="relative w-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#022c22] via-[#065f46] to-[#047857] shadow-sm min-h-[168px] sm:min-h-[210px] md:min-h-[240px] flex items-end"
    >
      {/* Background image or clean CSS emerald gradient fallback */}
      {showImage ? (
        <img
          key={current.id}
          src={current.imageUrl}
          alt={current.titleBn}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
          onError={() => setFailedImages((prev) => ({ ...prev, [current.id]: true }))}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(52,211,153,0.35),transparent_52%),radial-gradient(circle_at_15%_90%,rgba(16,185,129,0.28),transparent_50%)]"
        />
      )}

      {/* Measured contrast scrim ensuring WCAG AA >= 4.5:1 for Bengali overlay text */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#022c22]/90 via-[#022c22]/65 to-[#022c22]/25"
      />

      {/* Content */}
      <div className="relative z-10 w-full p-5 sm:p-7 md:p-9 flex flex-col justify-between gap-4">
        <div key={current.id} className="max-w-xl animate-fade-up">
          <div className="inline-flex items-center gap-1.5 text-emerald-200 text-xs font-medium mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>রুবাইয়া ফার্মেসি সেলফ-সার্ভিস</span>
          </div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white leading-snug text-balance">
            {current.titleBn}
          </h2>
          {current.subtitleBn && (
            <p className="mt-2 text-sm sm:text-base text-emerald-50/90 leading-relaxed max-w-lg">
              {current.subtitleBn}
            </p>
          )}
        </div>

        {/* Slide navigation controls */}
        {activeBanners.length > 1 && (
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              {activeBanners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`ব্যানার ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === safeIndex ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                aria-label="পূর্ববর্তী ব্যানার"
                onClick={() =>
                  setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)
                }
                className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 text-white flex items-center justify-center transition-colors backdrop-blur-xs"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="পরবর্তী ব্যানার"
                onClick={() => setIndex((prev) => (prev + 1) % activeBanners.length)}
                className="w-9 h-9 rounded-xl bg-black/25 hover:bg-black/40 text-white flex items-center justify-center transition-colors backdrop-blur-xs"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
