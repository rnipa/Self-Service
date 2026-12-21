import { toEnDigits } from './bn';

export const KIOSK_LOCK_STORAGE_KEY = 'rubaiya_kiosk_mode_locked';
export const DEFAULT_KIOSK_EXIT_PIN = '1234';

/**
 * Pure-JS SHA-256 fallback so PIN hashing works even if crypto.subtle is unavailable.
 */
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const maxWord = Math.pow(2, 32);
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  let hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};

  for (let candidate = 2; primeCounter < 64; candidate += 1) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter += 1;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i += 1) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (let i = 0; i < 64; i += 1) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i += 1) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  let result = '';
  for (let i = 0; i < 8; i += 1) {
    for (let j = 3; j >= 0; j -= 1) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function normalizeKioskPin(pin: string): string {
  return toEnDigits(pin.trim());
}

export async function hashKioskPin(pin: string): Promise<string> {
  const normalized = normalizeKioskPin(pin);
  if (!normalized) return '';
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(`rubaiya-kiosk:${normalized}`);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  return sha256Fallback(`rubaiya-kiosk:${normalized}`);
}

export async function verifyKioskPin(
  inputPin: string,
  storedHash?: string
): Promise<boolean> {
  const normalized = normalizeKioskPin(inputPin);
  if (!normalized) return false;
  const targetHash =
    storedHash && /^[a-f0-9]{64}$/.test(storedHash)
      ? storedHash
      : await hashKioskPin(DEFAULT_KIOSK_EXIT_PIN);
  const enteredHash = await hashKioskPin(normalized);
  return enteredHash === targetHash;
}

export type DeviceMode = 'UNSET' | 'CUSTOMER' | 'ADMIN';
export const DEVICE_MODE_STORAGE_KEY = 'rubaiya_device_mode';
export const LAST_ADMIN_ROUTE_KEY = 'rubaiya_last_admin_route';

export function getDeviceMode(): DeviceMode {
  try {
    const mode = localStorage.getItem(DEVICE_MODE_STORAGE_KEY);
    if (mode === 'CUSTOMER' || mode === 'ADMIN') return mode;
    if (localStorage.getItem(KIOSK_LOCK_STORAGE_KEY) === '1') return 'CUSTOMER';
    return 'UNSET';
  } catch {
    return 'UNSET';
  }
}

export function setDeviceMode(mode: DeviceMode): void {
  try {
    if (mode === 'CUSTOMER') {
      localStorage.setItem(DEVICE_MODE_STORAGE_KEY, 'CUSTOMER');
      localStorage.setItem(KIOSK_LOCK_STORAGE_KEY, '1');
    } else if (mode === 'ADMIN') {
      localStorage.setItem(DEVICE_MODE_STORAGE_KEY, 'ADMIN');
      localStorage.removeItem(KIOSK_LOCK_STORAGE_KEY);
    } else {
      localStorage.removeItem(DEVICE_MODE_STORAGE_KEY);
      localStorage.removeItem(KIOSK_LOCK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function getLastAdminRoute(): string {
  try {
    const saved = localStorage.getItem(LAST_ADMIN_ROUTE_KEY);
    if (saved && saved.startsWith('/admin/') && saved !== '/admin/login') {
      return saved;
    }
    return '/admin/dashboard';
  } catch {
    return '/admin/dashboard';
  }
}

export function setLastAdminRoute(path: string): void {
  try {
    if (path.startsWith('/admin/') && path !== '/admin/login') {
      localStorage.setItem(LAST_ADMIN_ROUTE_KEY, path);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function isKioskModeLocked(): boolean {
  return getDeviceMode() === 'CUSTOMER';
}

export function setKioskModeLocked(locked: boolean): void {
  if (locked) {
    setDeviceMode('CUSTOMER');
  } else if (getDeviceMode() === 'CUSTOMER') {
    setDeviceMode('UNSET');
  }
}
