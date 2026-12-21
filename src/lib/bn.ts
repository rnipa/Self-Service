import { MOBILE_REGEX } from './constants';
import type { CashOutCalculation, RoundingMethod } from './types';
import type { Timestamp } from 'firebase/firestore';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_DIGITS_MAP: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

export function toBnDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toEnDigits(input: string): string {
  return String(input).replace(/[০-৯]/g, (d) => EN_DIGITS_MAP[d] ?? d);
}

/**
 * Formats integer Bangladeshi Taka with Indian/Bangladeshi comma grouping in Bangla numerals.
 * Example: 5093 -> "৫,০৯৩"
 */
export function formatWholeTaka(amount: number): string {
  const whole = Math.round(Number.isFinite(amount) ? amount : 0);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(whole);
  return toBnDigits(formatted);
}

export function formatExactAmountBn(amount: number, decimals = 2): string {
  const val = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
  return toBnDigits(formatted);
}

export function formatBdtBn(amount: number): string {
  return `${formatWholeTaka(amount)} টাকা`;
}

export function normalizeMobile(input: string): string {
  return toEnDigits(input).replace(/\D/g, '').slice(0, 11);
}

export function isValidBdMobile(input: string): boolean {
  return MOBILE_REGEX.test(normalizeMobile(input));
}

export function formatMobileBn(mobile: string): string {
  const clean = normalizeMobile(mobile);
  if (clean.length === 11) {
    return `${toBnDigits(clean.slice(0, 5))}-${toBnDigits(clean.slice(5))}`;
  }
  return toBnDigits(clean);
}

export function maskMobileBn(mobile: string): string {
  const clean = normalizeMobile(mobile);
  if (clean.length !== 11) return '•••••••••••';
  return `${toBnDigits(clean.slice(0, 3))}••••${toBnDigits(clean.slice(7))}`;
}

/**
 * Decimal-safe Cash Out charge calculation using integer scaling.
 * Avoids floating-point drift on decimal rates like 18.50 per 1,000.
 */
export function calculateCashOutCharge(
  cashOutAmount: number,
  chargePerThousand: number,
  roundingMethod: RoundingMethod
): CashOutCalculation {
  const safeAmount = Math.max(0, Math.floor(cashOutAmount));
  const rateScaled = Math.round(Math.max(0, chargePerThousand) * 1000); // 3 decimal precision
  // charge = amount * (rateScaled / 1000) / 1000 = (amount * rateScaled) / 1_000_000
  const chargeScaled = safeAmount * rateScaled;
  const chargeOriginal = Number((chargeScaled / 1_000_000).toFixed(4));

  let chargeRounded: number;
  const wholePart = Math.floor(chargeScaled / 1_000_000);
  const remainder = chargeScaled % 1_000_000;

  if (roundingMethod === 'CEIL') {
    chargeRounded = remainder > 0 ? wholePart + 1 : wholePart;
  } else if (roundingMethod === 'FLOOR') {
    chargeRounded = wholePart;
  } else {
    // ROUND half away from zero for positive values
    chargeRounded = remainder >= 500_000 ? wholePart + 1 : wholePart;
  }

  return {
    cashPayoutAmount: safeAmount,
    chargePerThousand,
    roundingMethod,
    chargeOriginal,
    chargeRounded,
    totalPayable: safeAmount + chargeRounded,
  };
}

export function generateTransactionId(prefix = 'RP'): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().slice(0, 6).padStart(6, '0');
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}

export function generateSafeId(prefix = 'item'): string {
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'item';
  const rand = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 6);
  return `${clean}-${Date.now().toString(36)}-${rand}`;
}

export function toDate(value?: Timestamp | Date | { seconds?: number; nanoseconds?: number } | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  if (typeof (value as { seconds?: number }).seconds === 'number') {
    const secs = (value as { seconds: number }).seconds;
    const nanos = Number((value as { nanoseconds?: number }).nanoseconds || 0);
    return new Date(secs * 1000 + Math.floor(nanos / 1e6));
  }
  return null;
}

export function formatDateTimeBn(value?: Timestamp | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return toBnDigits(date.toLocaleString('en-GB'));
  }
}

export function formatDateOnlyBn(value?: Timestamp | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return toBnDigits(date.toLocaleDateString('en-GB'));
  }
}

export function formatTimeOnlyBn(value?: Timestamp | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return toBnDigits(date.toLocaleTimeString('en-GB'));
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Lightweight Web Audio notification chime for Admin new request alerts.
 */
export function playNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880]; // D5 -> A5 gentle pharmacy bell
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });
  } catch {
    // Ignore autoplay restriction errors silently
  }
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
