import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { TERMINAL_STATUSES } from './constants';
import { db } from './firebase';
import type {
  ActiveKioskStatus,
  Announcement,
  AppSettings,
  CashOutSetting,
  CustomerMessage,
  PromotionalBanner,
  ServiceProvider,
  ServiceType,
  StaticQRCode,
  TransactionRecord,
  TransactionStatus,
} from './types';

export const LAN_CONFIG_STORAGE_KEY = 'rubaiya_lan_config_v1';
export const LAN_CONFIG_CHANGED_EVENT = 'rubaiya-lan-config-changed';
export const LAN_DIRTY_EVENT = 'rubaiya-lan-dirty';

export interface LanConfig {
  enabled: boolean;
  hubUrl: string;
  pairingKey: string;
}

export interface LanCatalogSnapshot {
  settings?: Omit<AppSettings, 'updatedAt'> | null;
  services?: Array<Omit<ServiceProvider, 'updatedAt'>>;
  serviceTypes?: Array<Omit<ServiceType, 'updatedAt'>>;
  cashOutSettings?: Array<Omit<CashOutSetting, 'updatedAt'>>;
  qrCodes?: Array<Omit<StaticQRCode, 'updatedAt'>>;
  banners?: Array<Omit<PromotionalBanner, 'updatedAt'>>;
  announcements?: Array<Omit<Announcement, 'updatedAt'>>;
  messages?: Array<Omit<CustomerMessage, 'updatedAt'>>;
  syncedAtMs?: number;
}

export interface LanHealthResult {
  ok: boolean;
  latencyMs: number;
  lockStatus?: 'IDLE' | 'LOCKED';
  activeTransactionId?: string;
  pendingBackupCount?: number;
  error?: string;
}

export interface LanKioskStatusPayload {
  lockActive: boolean;
  transactionId: string;
  serviceCategory: ActiveKioskStatus['serviceCategory'];
  serviceTypeLabelBn: string;
  providerId: string;
  providerNameBn: string;
  providerColor: string;
  maskedMobile: string;
  amount: number;
  chargeRounded: number;
  totalPayable: number;
  cashPayoutAmount: number;
  status: ActiveKioskStatus['status'];
  rejectReason?: string;
  updatedAtMs?: number;
}

export interface LanStatePayload {
  lockStatus: 'IDLE' | 'LOCKED';
  activeTransactionId: string;
  kioskStatus: LanKioskStatusPayload;
  catalog: LanCatalogSnapshot | null;
  pendingBackupCount: number;
  updatedAtMs: number;
  transactions?: LanRawTransaction[];
}

export interface LanRawTransaction extends Record<string, unknown> {
  transactionId: string;
  serviceCategory: TransactionRecord['serviceCategory'];
  serviceTypeId: string;
  serviceTypeLabelBn: string;
  providerId: string;
  providerNameBn: string;
  providerColor: string;
  mobileNumber: string;
  amount: number;
  chargeOriginal: number;
  chargeRounded: number;
  chargePerThousandSnapshot: number;
  roundingMethodSnapshot: TransactionRecord['roundingMethodSnapshot'];
  totalPayable: number;
  cashPayoutAmount: number;
  status: TransactionStatus;
  cashDeliveryConfirmed: boolean;
  paymentVerifiedManually: boolean;
  externalRef?: string;
  rejectReason?: string;
  adminUid?: string;
  adminEmail?: string;
  customerSessionToken?: string;
  cloudSynced?: boolean;
  localCreatedAtMs?: number;
  localUpdatedAtMs?: number;
}

export class LanNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LanNetworkError';
  }
}

export function normalizeHubUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return withScheme.replace(/\/+$/, '');
}

export function getLanConfig(): LanConfig {
  try {
    const raw = localStorage.getItem(LAN_CONFIG_STORAGE_KEY);
    if (!raw) return { enabled: false, hubUrl: '', pairingKey: '' };
    const parsed = JSON.parse(raw) as Partial<LanConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      hubUrl: normalizeHubUrl(parsed.hubUrl || ''),
      pairingKey: String(parsed.pairingKey || '').trim(),
    };
  } catch {
    return { enabled: false, hubUrl: '', pairingKey: '' };
  }
}

export function saveLanConfig(next: LanConfig): LanConfig {
  const normalized: LanConfig = {
    enabled: Boolean(next.enabled),
    hubUrl: normalizeHubUrl(next.hubUrl),
    pairingKey: String(next.pairingKey || '').trim(),
  };
  try {
    localStorage.setItem(LAN_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LAN_CONFIG_CHANGED_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function isLanActive(): boolean {
  const cfg = getLanConfig();
  return Boolean(cfg.enabled && cfg.hubUrl);
}

export function emitLanDirty(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LAN_DIRTY_EVENT));
  }
}

function getStartedAt(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 3000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    throw new LanNetworkError(
      err instanceof Error ? err.message : 'LAN hub unreachable'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkLanHealth(cfg: LanConfig): Promise<LanHealthResult> {
  const hubUrl = normalizeHubUrl(cfg.hubUrl);
  if (!hubUrl) {
    return { ok: false, latencyMs: 0, error: 'হাব ঠিকানা (URL) ফাঁকা আছে।' };
  }
  const start = getStartedAt();
  try {
    const res = await fetchWithTimeout(`${hubUrl}/api/health`, { method: 'GET' }, 2500);
    const latencyMs = Math.max(1, Math.round(getStartedAt() - start));
    if (!res.ok) {
      return { ok: false, latencyMs, error: `হাব রেসপন্স কোড: ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      lockStatus?: 'IDLE' | 'LOCKED';
      activeTransactionId?: string;
      pendingBackupCount?: number;
    };
    if (!data.ok) {
      return { ok: false, latencyMs, error: 'লোকাল হাব প্রস্তুত নয়।' };
    }
    return {
      ok: true,
      latencyMs,
      lockStatus: data.lockStatus,
      activeTransactionId: data.activeTransactionId,
      pendingBackupCount: Number(data.pendingBackupCount || 0),
    };
  } catch {
    return {
      ok: false,
      latencyMs: 0,
      error: 'একই ওয়াইফাই রাউটারে লোকাল হাবটি পাওয়া যায়নি। হাব চালু আছে কিনা ও IP ঠিকানা যাচাই করুন।',
    };
  }
}

export interface LanCreateTxBody {
  kind: 'STANDARD' | 'CASHOUT';
  transactionId: string;
  serviceCategory?: string;
  serviceTypeId?: string;
  serviceTypeLabelBn?: string;
  providerId: string;
  providerNameBn: string;
  providerColor: string;
  mobileNumber: string;
  amount: number;
  chargePerThousand?: number;
  roundingMethod?: string;
  sessionToken: string;
}

export async function lanSubmitTransaction(body: LanCreateTxBody): Promise<string> {
  const cfg = getLanConfig();
  if (!cfg.enabled || !cfg.hubUrl) {
    throw new LanNetworkError('LAN_DISABLED');
  }

  const res = await fetchWithTimeout(
    `${cfg.hubUrl}/api/transactions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    2800
  );

  if (res.status === 409) {
    throw new Error('KIOSK_BUSY');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status >= 500) {
      throw new LanNetworkError(errText || 'LAN_SERVER_ERROR');
    }
    throw new Error(errText || 'LAN_BAD_REQUEST');
  }

  const data = (await res.json()) as { transactionId?: string };
  return data.transactionId || body.transactionId;
}

export interface LanTransitionBody {
  transactionId: string;
  newStatus: TransactionStatus;
  adminUid: string;
  adminEmail: string;
  externalRef?: string;
  rejectReason?: string;
  cashDeliveryConfirmed?: boolean;
  paymentVerifiedManually?: boolean;
}

export async function lanTransitionTransaction(body: LanTransitionBody): Promise<void> {
  const cfg = getLanConfig();
  if (!cfg.enabled || !cfg.hubUrl || !cfg.pairingKey) {
    throw new LanNetworkError('LAN_DISABLED');
  }

  const res = await fetchWithTimeout(
    `${cfg.hubUrl}/api/transactions/${encodeURIComponent(body.transactionId)}/status`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Key': cfg.pairingKey,
      },
      body: JSON.stringify(body),
    },
    2800
  );

  if (res.status === 404) {
    throw new Error('NOT_FOUND');
  }
  if (res.status === 409) {
    throw new Error('ALREADY_TERMINAL');
  }
  if (res.status === 400) {
    throw new Error('CASHOUT_CONFIRM_REQUIRED');
  }
  if (res.status === 401) {
    throw new Error('INVALID_HUB_KEY');
  }
  if (!res.ok) {
    throw new LanNetworkError(`LAN_HTTP_${res.status}`);
  }
  emitLanDirty();
}

export async function lanDeleteTransaction(transactionId: string): Promise<void> {
  const cfg = getLanConfig();
  if (!cfg.enabled || !cfg.hubUrl || !cfg.pairingKey) {
    throw new LanNetworkError('LAN_DISABLED');
  }

  const res = await fetchWithTimeout(
    `${cfg.hubUrl}/api/transactions/${encodeURIComponent(transactionId)}`,
    {
      method: 'DELETE',
      headers: { 'X-Hub-Key': cfg.pairingKey },
    },
    2800
  );

  if (res.status === 401) {
    throw new Error('INVALID_HUB_KEY');
  }
  if (!res.ok) {
    throw new LanNetworkError(`LAN_HTTP_${res.status}`);
  }
  emitLanDirty();
}

export async function lanForceUnlock(): Promise<void> {
  const cfg = getLanConfig();
  if (!cfg.enabled || !cfg.hubUrl || !cfg.pairingKey) {
    throw new LanNetworkError('LAN_DISABLED');
  }

  const res = await fetchWithTimeout(
    `${cfg.hubUrl}/api/kiosk/unlock`,
    {
      method: 'POST',
      headers: { 'X-Hub-Key': cfg.pairingKey },
    },
    2800
  );

  if (res.status === 401) {
    throw new Error('INVALID_HUB_KEY');
  }
  if (!res.ok) {
    throw new LanNetworkError(`LAN_HTTP_${res.status}`);
  }
}

export async function lanSyncCatalog(cfg: LanConfig, catalog: LanCatalogSnapshot): Promise<boolean> {
  const hubUrl = normalizeHubUrl(cfg.hubUrl);
  if (!cfg.enabled || !hubUrl || !cfg.pairingKey) return false;
  try {
    const res = await fetchWithTimeout(
      `${hubUrl}/api/catalog/sync`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Key': cfg.pairingKey,
        },
        body: JSON.stringify(catalog),
      },
      4500
    );
    return res.ok;
  } catch {
    return false;
  }
}

export function lanTxToRecord(raw: LanRawTransaction): TransactionRecord {
  const createdMs = typeof raw.localCreatedAtMs === 'number' ? raw.localCreatedAtMs : Date.now();
  const updatedMs = typeof raw.localUpdatedAtMs === 'number' ? raw.localUpdatedAtMs : createdMs;
  const isTerminal = (TERMINAL_STATUSES as readonly string[]).includes(raw.status);
  return {
    transactionId: String(raw.transactionId),
    serviceCategory: raw.serviceCategory,
    serviceTypeId: String(raw.serviceTypeId || 'send_money'),
    serviceTypeLabelBn: String(raw.serviceTypeLabelBn || ''),
    providerId: String(raw.providerId || ''),
    providerNameBn: String(raw.providerNameBn || ''),
    providerColor: String(raw.providerColor || '#059669'),
    mobileNumber: String(raw.mobileNumber || ''),
    amount: Math.floor(Number(raw.amount) || 0),
    chargeOriginal: Number(raw.chargeOriginal) || 0,
    chargeRounded: Math.floor(Number(raw.chargeRounded) || 0),
    chargePerThousandSnapshot: Number(raw.chargePerThousandSnapshot) || 0,
    roundingMethodSnapshot: raw.roundingMethodSnapshot || 'NONE',
    totalPayable: Math.floor(Number(raw.totalPayable) || 0),
    cashPayoutAmount: Math.floor(Number(raw.cashPayoutAmount) || 0),
    status: raw.status,
    cashDeliveryConfirmed: Boolean(raw.cashDeliveryConfirmed),
    paymentVerifiedManually: Boolean(raw.paymentVerifiedManually),
    ...(raw.externalRef ? { externalRef: String(raw.externalRef) } : {}),
    ...(raw.rejectReason ? { rejectReason: String(raw.rejectReason) } : {}),
    ...(raw.adminUid ? { adminUid: String(raw.adminUid) } : {}),
    ...(raw.adminEmail ? { adminEmail: String(raw.adminEmail) } : {}),
    ...(raw.customerSessionToken ? { customerSessionToken: String(raw.customerSessionToken) } : {}),
    createdAt: new Date(createdMs),
    updatedAt: new Date(updatedMs),
    ...(isTerminal ? { completedAt: new Date(updatedMs) } : {}),
  };
}

export function lanKioskStatusToActive(ks: LanKioskStatusPayload): ActiveKioskStatus {
  return {
    lockActive: Boolean(ks.lockActive),
    transactionId: String(ks.transactionId || ''),
    serviceCategory: ks.serviceCategory || '',
    serviceTypeLabelBn: String(ks.serviceTypeLabelBn || ''),
    providerId: String(ks.providerId || ''),
    providerNameBn: String(ks.providerNameBn || ''),
    providerColor: String(ks.providerColor || '#059669'),
    maskedMobile: String(ks.maskedMobile || ''),
    amount: Math.floor(Number(ks.amount) || 0),
    chargeRounded: Math.floor(Number(ks.chargeRounded) || 0),
    totalPayable: Math.floor(Number(ks.totalPayable) || 0),
    cashPayoutAmount: Math.floor(Number(ks.cashPayoutAmount) || 0),
    status: ks.status || 'IDLE',
    ...(ks.rejectReason ? { rejectReason: String(ks.rejectReason) } : {}),
    updatedAt: new Date(typeof ks.updatedAtMs === 'number' ? ks.updatedAtMs : Date.now()),
  };
}

export interface SubscribeLanHandlers {
  isAdmin: boolean;
  onState?: (state: LanStatePayload) => void;
  onTransaction?: (event: {
    action: 'CREATE' | 'UPDATE' | 'DELETE';
    transaction?: LanRawTransaction;
    transactionId?: string;
  }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export function subscribeLanEvents(
  cfg: LanConfig,
  handlers: SubscribeLanHandlers
): () => void {
  const hubUrl = normalizeHubUrl(cfg.hubUrl);
  if (!cfg.enabled || !hubUrl || typeof EventSource === 'undefined') {
    handlers.onConnectionChange?.(false);
    return () => {};
  }

  const keyQuery =
    handlers.isAdmin && cfg.pairingKey
      ? `?key=${encodeURIComponent(cfg.pairingKey)}`
      : '';
  const es = new EventSource(`${hubUrl}/api/events${keyQuery}`);

  const handleStatePayload = (e: MessageEvent) => {
    try {
      const payload = JSON.parse(e.data) as LanStatePayload;
      handlers.onConnectionChange?.(true);
      handlers.onState?.(payload);
    } catch {
      // ignore malformed SSE event
    }
  };

  const handleTxPayload = (e: MessageEvent) => {
    try {
      const payload = JSON.parse(e.data) as {
        action: 'CREATE' | 'UPDATE' | 'DELETE';
        transaction?: LanRawTransaction;
        transactionId?: string;
      };
      handlers.onTransaction?.(payload);
    } catch {
      // ignore malformed SSE event
    }
  };

  es.addEventListener('init', handleStatePayload as EventListener);
  es.addEventListener('state', handleStatePayload as EventListener);
  es.addEventListener('transaction', handleTxPayload as EventListener);

  es.onopen = () => handlers.onConnectionChange?.(true);
  es.onerror = () => handlers.onConnectionChange?.(false);

  return () => {
    es.close();
  };
}

export interface BackupRunResult {
  skipped?: boolean;
  synced: number;
  deleted: number;
  failed: number;
  pendingBackupCount: number;
  error?: string;
}

function sanitizeCreatePayloadForFirestore(
  raw: LanRawTransaction,
  adminUid: string,
  adminEmail: string
): Record<string, unknown> {
  const isTerminal = (TERMINAL_STATUSES as readonly string[]).includes(raw.status);
  const amount = Math.max(1, Math.floor(Number(raw.amount) || 0));
  const chargeRounded = Math.max(0, Math.floor(Number(raw.chargeRounded) || 0));
  const cashPayoutAmount = Math.max(0, Math.floor(Number(raw.cashPayoutAmount) || 0));
  const totalPayable = Math.max(amount, Math.floor(Number(raw.totalPayable) || amount + chargeRounded));
  const validColor = /^#[0-9a-fA-F]{3,8}$/.test(String(raw.providerColor || ''))
    ? String(raw.providerColor)
    : '#059669';

  const now = serverTimestamp();
  const payload: Record<string, unknown> = {
    transactionId: String(raw.transactionId),
    serviceCategory: raw.serviceCategory,
    serviceTypeId: String(raw.serviceTypeId || 'send_money').slice(0, 128),
    serviceTypeLabelBn: String(raw.serviceTypeLabelBn || 'সেবা').slice(0, 80),
    providerId: String(raw.providerId || 'service').slice(0, 128),
    providerNameBn: String(raw.providerNameBn || 'সেবা').slice(0, 80),
    providerColor: validColor.slice(0, 20),
    mobileNumber: String(raw.mobileNumber || ''),
    amount,
    chargeOriginal: Math.max(0, Number(raw.chargeOriginal) || 0),
    chargeRounded,
    chargePerThousandSnapshot: Math.max(0, Number(raw.chargePerThousandSnapshot) || 0),
    roundingMethodSnapshot: raw.roundingMethodSnapshot || 'NONE',
    totalPayable,
    cashPayoutAmount,
    status: raw.status,
    cashDeliveryConfirmed: Boolean(raw.cashDeliveryConfirmed),
    paymentVerifiedManually: Boolean(raw.paymentVerifiedManually),
    adminUid,
    adminEmail: String(raw.adminEmail || adminEmail || '').slice(0, 200),
    createdAt: now,
    updatedAt: now,
  };

  if (raw.externalRef) payload.externalRef = String(raw.externalRef).slice(0, 100);
  if (raw.rejectReason) payload.rejectReason = String(raw.rejectReason).slice(0, 240);
  if (raw.customerSessionToken) {
    payload.customerSessionToken = String(raw.customerSessionToken).slice(0, 100);
  }
  if (isTerminal) {
    payload.completedAt = now;
  }
  return payload;
}

function sanitizeUpdatePayloadForFirestore(
  raw: LanRawTransaction,
  adminUid: string,
  adminEmail: string
): Record<string, unknown> {
  const isTerminal = (TERMINAL_STATUSES as readonly string[]).includes(raw.status);
  const updates: Record<string, unknown> = {
    status: raw.status,
    cashDeliveryConfirmed: Boolean(raw.cashDeliveryConfirmed),
    paymentVerifiedManually: Boolean(raw.paymentVerifiedManually),
    adminUid,
    adminEmail: String(raw.adminEmail || adminEmail || '').slice(0, 200),
    updatedAt: serverTimestamp(),
  };
  if (raw.externalRef !== undefined) updates.externalRef = String(raw.externalRef).slice(0, 100);
  if (raw.rejectReason !== undefined) updates.rejectReason = String(raw.rejectReason).slice(0, 240);
  if (isTerminal) updates.completedAt = serverTimestamp();
  return updates;
}

export async function runAutoBackupToFirestore(
  cfg: LanConfig,
  adminUid: string,
  adminEmail: string
): Promise<BackupRunResult> {
  const hubUrl = normalizeHubUrl(cfg.hubUrl);
  if (!cfg.enabled || !hubUrl || !cfg.pairingKey) {
    return { skipped: true, synced: 0, deleted: 0, failed: 0, pendingBackupCount: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { skipped: true, synced: 0, deleted: 0, failed: 0, pendingBackupCount: -1 };
  }

  let pendingTx: LanRawTransaction[] = [];
  let deletedIds: string[] = [];

  try {
    const res = await fetchWithTimeout(
      `${hubUrl}/api/backup/pending`,
      { method: 'GET', headers: { 'X-Hub-Key': cfg.pairingKey } },
      3500
    );
    if (!res.ok) {
      return {
        synced: 0,
        deleted: 0,
        failed: 0,
        pendingBackupCount: -1,
        error: res.status === 401 ? 'INVALID_HUB_KEY' : `HTTP_${res.status}`,
      };
    }
    const data = (await res.json()) as {
      transactions?: LanRawTransaction[];
      deletedTransactionIds?: string[];
    };
    pendingTx = Array.isArray(data.transactions) ? data.transactions : [];
    deletedIds = Array.isArray(data.deletedTransactionIds) ? data.deletedTransactionIds : [];
  } catch {
    return { skipped: true, synced: 0, deleted: 0, failed: 0, pendingBackupCount: -1 };
  }

  if (pendingTx.length === 0 && deletedIds.length === 0) {
    return { synced: 0, deleted: 0, failed: 0, pendingBackupCount: 0 };
  }

  const syncedIds: string[] = [];
  const ackDeletedIds: string[] = [];
  let failed = 0;

  for (const tx of pendingTx) {
    try {
      const ref = doc(db, 'transactions', tx.transactionId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, sanitizeCreatePayloadForFirestore(tx, adminUid, adminEmail));
      } else {
        const existingStatus = String(snap.data().status || '');
        const existingTerminal = (TERMINAL_STATUSES as readonly string[]).includes(existingStatus);
        if (!existingTerminal) {
          await updateDoc(ref, sanitizeUpdatePayloadForFirestore(tx, adminUid, adminEmail));
        }
      }
      syncedIds.push(tx.transactionId);
    } catch (err) {
      failed += 1;
      console.warn('LAN backup error for tx', tx.transactionId, err);
    }
  }

  for (const delId of deletedIds) {
    try {
      await deleteDoc(doc(db, 'transactions', delId));
      ackDeletedIds.push(delId);
    } catch (err) {
      // If doc already gone, Firestore deleteDoc succeeds anyway; real error means retry later
      failed += 1;
      console.warn('LAN backup delete error for tx', delId, err);
    }
  }

  let pendingBackupCount = -1;
  if (syncedIds.length > 0 || ackDeletedIds.length > 0) {
    try {
      const ackRes = await fetchWithTimeout(
        `${hubUrl}/api/backup/ack`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Hub-Key': cfg.pairingKey,
          },
          body: JSON.stringify({
            transactionIds: syncedIds,
            deletedTransactionIds: ackDeletedIds,
          }),
        },
        3500
      );
      if (ackRes.ok) {
        const ackData = (await ackRes.json()) as { pendingBackupCount?: number };
        if (typeof ackData.pendingBackupCount === 'number') {
          pendingBackupCount = ackData.pendingBackupCount;
        }
      }
    } catch {
      // ignore ack error — next run is idempotent
    }
  }

  return {
    synced: syncedIds.length,
    deleted: ackDeletedIds.length,
    failed,
    pendingBackupCount,
  };
}
