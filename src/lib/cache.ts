/**
 * Lightweight, fault-tolerant localStorage cache for public kiosk catalog data.
 * Enables 0ms instant startup (stale-while-revalidate) while Firestore syncs live updates.
 * Sensitive admin records (transactions, customer phone numbers) are NEVER stored here;
 * those rely on Firestore's built-in IndexedDB persistence instead.
 */

const CACHE_PREFIX = 'rubaiya_cache_v1_';
const ADMIN_CACHE_PREFIX = 'rubaiya_admin_cache_v1_';
const MAX_ENTRY_BYTES = 900 * 1024;

export const CACHE_KEYS = {
  settings: `${CACHE_PREFIX}settings`,
  services: `${CACHE_PREFIX}services`,
  serviceTypes: `${CACHE_PREFIX}service_types`,
  cashOutSettings: `${CACHE_PREFIX}cashout_settings`,
  qrCodes: `${CACHE_PREFIX}qr_codes`,
  banners: `${CACHE_PREFIX}banners`,
  announcements: `${CACHE_PREFIX}announcements`,
  messages: `${CACHE_PREFIX}messages`,
} as const;

export const ADMIN_CACHE_KEYS = {
  transactions: `${ADMIN_CACHE_PREFIX}transactions`,
  admins: `${ADMIN_CACHE_PREFIX}admins`,
  auditLogs: `${ADMIN_CACHE_PREFIX}audit_logs`,
} as const;

export function sanitizeForJson(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date };
    if (typeof maybeTs.toDate === 'function') {
      try {
        const d = maybeTs.toDate();
        return { seconds: Math.floor(d.getTime() / 1000), nanoseconds: (d.getTime() % 1000) * 1e6 };
      } catch {
        return null;
      }
    }
    if (Array.isArray(value)) {
      return value.map(sanitizeForJson);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeForJson(v);
    }
    return out;
  }
  return value;
}

export function readCache<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const serialized = JSON.stringify(sanitizeForJson(data));
    if (serialized.length > MAX_ENTRY_BYTES) {
      return;
    }
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore QuotaExceededError or private-mode storage blocks
  }
}

export function clearAdminCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    Object.values(ADMIN_CACHE_KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export function clearCatalogCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    Object.values(CACHE_KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
