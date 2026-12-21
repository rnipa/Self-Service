import React, { useState } from 'react';
import { Wallet } from 'lucide-react';

interface ProviderLogoProps {
  logoKey?: string;
  logoUrl?: string;
  nameBn: string;
  brandColor: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-14 h-14 rounded-2xl',
  xl: 'w-16 h-16 rounded-2xl',
};

function BrandSvgMark({ id, color }: { id: string; color: string }) {
  switch (id.toLowerCase()) {
    case 'bkash':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#E2136E" />
          {/* Stylized origami bird emblem */}
          <path d="M18 19l15 9-7 16-8-25z" fill="#ffffff" fillOpacity="0.96" />
          <path d="M33 28l15-6-10 15-5-9z" fill="#ffd1e6" />
          <path d="M26 44l12-7 10 3-22 4z" fill="#ffffff" fillOpacity="0.88" />
          <path d="M33 28l5 9-12 7 7-16z" fill="#ff9bc7" />
        </svg>
      );
    case 'nagad':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="nagad-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F7941D" />
              <stop offset="100%" stopColor="#ED1C24" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#nagad-grad)" />
          <circle cx="32" cy="34" r="16" fill="none" stroke="#ffffff" strokeWidth="5" />
          <path d="M32 14l4 8-4 2-4-2 4-8z" fill="#ffffff" />
          <path d="M24 38c3-9 9-12 16-10-4 6-7 12-16 10z" fill="#ffffff" />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#8C3494" />
          {/* Rocket stylized ascending mark */}
          <path
            d="M42 18c-8 2-15 8-19 16l7 7c8-4 14-11 16-19l-4-4z"
            fill="#ffffff"
          />
          <circle cx="34" cy="30" r="3.5" fill="#8C3494" />
          <path d="M21 38l-5 8 8-5-3-3z" fill="#f5d0fe" />
          <path d="M23 34l-8 1 6 5 2-6z" fill="#e879f9" />
          <path d="M30 41l-1 8 5-6-4-2z" fill="#e879f9" />
        </svg>
      );
    case 'grameenphone':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#0078CF" />
          {/* Geometric folded ribbon loop */}
          <path d="M32 15c10 0 17 7 17 17H32V15z" fill="#ffffff" />
          <path d="M32 49c-10 0-17-7-17-17h17v17z" fill="#bfe6ff" />
          <path d="M32 15L15 32h17V15z" fill="#7ec9ff" />
          <path d="M32 49l17-17H32v17z" fill="#ffffff" fillOpacity="0.9" />
        </svg>
      );
    case 'robi':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#E30613" />
          {/* Faceted geometric diamond */}
          <polygon points="32,14 48,26 42,46 22,46 16,26" fill="#ffffff" fillOpacity="0.96" />
          <polygon points="32,14 48,26 32,33" fill="#ffd4d6" />
          <polygon points="32,33 42,46 22,46" fill="#ff9ea3" />
        </svg>
      );
    case 'airtel':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#ED1C24" />
          {/* Flowing curved wave emblem */}
          <path
            d="M19 42c-2-10 6-24 19-25 8-1 11 5 7 11-4 6-14 8-19 2-3-3-1-9 4-10"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="41" cy="39" r="3.5" fill="#ffffff" />
        </svg>
      );
    case 'banglalink':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#F37021" />
          {/* Bold geometric tiger stripes mark */}
          <path d="M16 20c10-2 22 4 32 0l-3 9c-9 3-20-2-27 0l-2-9z" fill="#18181b" />
          <path d="M19 35c9-2 19 3 27 0l-3 9c-8 2-17-2-22 0l-2-9z" fill="#ffffff" />
        </svg>
      );
    default:
      return (
        <div
          className="w-full h-full rounded-[inherit] flex items-center justify-center text-white"
          style={{ backgroundColor: color || '#059669' }}
        >
          <Wallet className="w-1/2 h-1/2" />
        </div>
      );
  }
}

export const ProviderLogo: React.FC<ProviderLogoProps> = ({
  logoKey,
  logoUrl,
  nameBn,
  brandColor,
  size = 'lg',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (logoUrl && !imgFailed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden bg-white border border-slate-100 flex items-center justify-center ${className}`}
      >
        <img
          src={logoUrl}
          alt={nameBn}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-1"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden shadow-xs ${className}`}>
      <BrandSvgMark id={logoKey || nameBn} color={brandColor} />
    </div>
  );
};
