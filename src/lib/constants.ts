export const BRAND_ASSETS = {
  logo: '/src/assets/images/rubaiya_pharmacy_logo_1797845282216.jpg',
  bannerMfs: '/src/assets/images/banner_mfs_service_1797845283853.jpg',
  bannerRecharge: '/src/assets/images/banner_recharge_offer_1797845284411.jpg',
  bannerCashout: '/src/assets/images/banner_cashout_qr_1797845284067.jpg',
  adminHero: '/src/assets/images/admin_pharmacy_interior_1797845284691.jpg',
} as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'rasidulhasanifty@gmail.com';
export const DEFAULT_BUSINESS_NAME = 'রুবাইয়া ফার্মেসি';
export const DEFAULT_APP_NAME = 'রুবাইয়া সেলফ-সার্ভিস';

export const STATUS_LABELS_BN: Record<string, string> = {
  IDLE: 'প্রস্তুত',
  PENDING: 'অপেক্ষমাণ',
  CASH_RECEIVED: 'নগদ গ্রহণ করা হয়েছে',
  PROCESSING: 'প্রক্রিয়াধীন',
  SUCCESS: 'সফল',
  REJECTED: 'বাতিল / প্রত্যাখ্যাত',
  FAILED: 'ব্যর্থ',
  CANCELLED: 'বাতিলকৃত',
};

export const STATUS_STYLES: Record<string, string> = {
  IDLE: 'text-slate-600 bg-slate-100',
  PENDING: 'text-amber-800 bg-amber-50 border border-amber-200',
  CASH_RECEIVED: 'text-sky-800 bg-sky-50 border border-sky-200',
  PROCESSING: 'text-emerald-800 bg-emerald-50 border border-emerald-200',
  SUCCESS: 'text-emerald-900 bg-emerald-100 border border-emerald-300',
  REJECTED: 'text-rose-800 bg-rose-50 border border-rose-200',
  FAILED: 'text-red-800 bg-red-50 border border-red-200',
  CANCELLED: 'text-slate-700 bg-slate-100 border border-slate-200',
};

export const CATEGORY_LABELS_BN: Record<string, string> = {
  MFS: 'এমএফএস সেবা',
  RECHARGE: 'মোবাইল রিচার্জ',
  CASHOUT: 'ক্যাশ আউট',
  OTHER: 'অন্যান্য সেবা',
};

export const ROUNDING_LABELS_BN: Record<string, string> = {
  ROUND: 'স্বাভাবিক পূর্ণসংখ্যা (নিকটতম টাকা)',
  CEIL: 'উর্ধ্বগামী পূর্ণসংখ্যা (পরবর্তী টাকা)',
  FLOOR: 'নিম্নগামী পূর্ণসংখ্যা (নিচের টাকা)',
  NONE: 'প্রযোজ্য নয়',
};

export const TERMINAL_STATUSES = ['SUCCESS', 'REJECTED', 'FAILED', 'CANCELLED'] as const;

export const MOBILE_REGEX = /^01[3-9][0-9]{8}$/;
