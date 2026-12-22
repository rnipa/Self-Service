import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  calculateCashOutCharge,
  generateSafeId,
  generateTransactionId,
  maskMobileBn,
  normalizeMobile,
} from './bn';
import { ADMIN_CACHE_KEYS, CACHE_KEYS, readCache, writeCache } from './cache';
import { TERMINAL_STATUSES } from './constants';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  isLanActive,
  lanDeleteTransaction,
  lanForceUnlock,
  LanNetworkError,
  lanSubmitTransaction,
  lanTransitionTransaction,
} from './lanSync';
import type {
  ActiveKioskStatus,
  AdminUser,
  Announcement,
  AppSettings,
  AuditLogEntry,
  CashOutSetting,
  CustomerMessage,
  PromotionalBanner,
  ServiceProvider,
  ServiceType,
  StaticQRCode,
  TransactionRecord,
  TransactionStatus,
} from './types';

// ------------------------------------------------------------------
// Public Real-Time Subscriptions (Instant localStorage Cache + Live Sync)
// ------------------------------------------------------------------
export function subscribeAppSettings(
  onData: (settings: AppSettings | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<AppSettings>(CACHE_KEYS.settings);
  if (cached) onData(cached);
  return onSnapshot(
    doc(db, 'settings', 'app_config'),
    (snap) => {
      const val = snap.exists() ? (snap.data() as AppSettings) : null;
      if (val) writeCache(CACHE_KEYS.settings, val);
      onData(val);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, 'settings/app_config');
    }
  );
}

export function subscribeServices(
  onData: (items: ServiceProvider[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<ServiceProvider[]>(CACHE_KEYS.services);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'services'), orderBy('displayOrder', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ServiceProvider);
      writeCache(CACHE_KEYS.services, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'services');
    }
  );
}

export function subscribeServiceTypes(
  onData: (items: ServiceType[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<ServiceType[]>(CACHE_KEYS.serviceTypes);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'service_types'), orderBy('order', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ServiceType);
      writeCache(CACHE_KEYS.serviceTypes, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'service_types');
    }
  );
}

export function subscribeCashOutSettings(
  onData: (items: CashOutSetting[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<CashOutSetting[]>(CACHE_KEYS.cashOutSettings);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'cashout_settings'), orderBy('displayOrder', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as CashOutSetting);
      writeCache(CACHE_KEYS.cashOutSettings, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'cashout_settings');
    }
  );
}

export function subscribeQRCodes(
  onData: (items: StaticQRCode[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<StaticQRCode[]>(CACHE_KEYS.qrCodes);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'qr_codes'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as StaticQRCode);
      writeCache(CACHE_KEYS.qrCodes, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'qr_codes');
    }
  );
}

export function subscribeBanners(
  onData: (items: PromotionalBanner[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<PromotionalBanner[]>(CACHE_KEYS.banners);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'promotional_banners'), orderBy('order', 'asc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as PromotionalBanner);
      writeCache(CACHE_KEYS.banners, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'promotional_banners');
    }
  );
}

export function subscribeAnnouncements(
  onData: (items: Announcement[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<Announcement[]>(CACHE_KEYS.announcements);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'announcements'), orderBy('order', 'asc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Announcement);
      writeCache(CACHE_KEYS.announcements, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'announcements');
    }
  );
}

export function subscribeCustomerMessages(
  onData: (items: CustomerMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<CustomerMessage[]>(CACHE_KEYS.messages);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'customer_messages'), orderBy('order', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as CustomerMessage);
      writeCache(CACHE_KEYS.messages, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'customer_messages');
    }
  );
}

export function subscribeActiveKioskStatus(
  onData: (status: ActiveKioskStatus | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'active_kiosk_status', 'current'),
    (snap) => onData(snap.exists() ? (snap.data() as ActiveKioskStatus) : null),
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, 'active_kiosk_status/current');
    }
  );
}

// ------------------------------------------------------------------
// Atomic Customer Transaction Submission (Single Active Lock Enforced)
// ------------------------------------------------------------------
export interface SubmitStandardPayload {
  kind: 'STANDARD';
  provider: ServiceProvider;
  mobileNumber: string;
  amount: number;
  sessionToken: string;
}

export interface SubmitCashOutPayload {
  kind: 'CASHOUT';
  setting: CashOutSetting;
  mobileNumber: string;
  amount: number;
  sessionToken: string;
}

export async function submitCustomerTransaction(
  payload: SubmitStandardPayload | SubmitCashOutPayload
): Promise<string> {
  const cleanMobile = normalizeMobile(payload.mobileNumber);
  const wholeAmount = Math.floor(payload.amount);
  const txId = generateTransactionId(payload.kind === 'CASHOUT' ? 'CO' : 'RP');

  // Hybrid LAN-first submission (< 10ms over local Wi-Fi router, works with zero internet)
  if (isLanActive()) {
    try {
      if (payload.kind === 'CASHOUT') {
        await lanSubmitTransaction({
          kind: 'CASHOUT',
          transactionId: txId,
          providerId: payload.setting.providerId,
          providerNameBn: payload.setting.providerNameBn,
          providerColor: payload.setting.brandColor,
          mobileNumber: cleanMobile,
          amount: wholeAmount,
          chargePerThousand: payload.setting.chargePerThousand,
          roundingMethod: payload.setting.roundingMethod,
          sessionToken: payload.sessionToken.slice(0, 100),
        });
      } else {
        await lanSubmitTransaction({
          kind: 'STANDARD',
          transactionId: txId,
          serviceCategory: payload.provider.category,
          serviceTypeId: payload.provider.serviceTypeId,
          serviceTypeLabelBn: payload.provider.serviceTypeLabelBn,
          providerId: payload.provider.id,
          providerNameBn: payload.provider.nameBn,
          providerColor: payload.provider.brandColor,
          mobileNumber: cleanMobile,
          amount: wholeAmount,
          sessionToken: payload.sessionToken.slice(0, 100),
        });
      }
      return txId;
    } catch (lanErr) {
      if (lanErr instanceof Error && lanErr.message === 'KIOSK_BUSY') {
        throw lanErr;
      }
      if (!(lanErr instanceof LanNetworkError)) {
        throw lanErr;
      }
      // Hub unreachable — fall back seamlessly to Firebase Firestore
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'system_state', 'kiosk_lock');
      const statusRef = doc(db, 'active_kiosk_status', 'current');
      const txRef = doc(db, 'transactions', txId);

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists() && lockSnap.data().lockStatus === 'LOCKED') {
        throw new Error('KIOSK_BUSY');
      }

      const now = serverTimestamp();

      if (payload.kind === 'CASHOUT') {
        const settingRef = doc(db, 'cashout_settings', payload.setting.providerId);
        const settingSnap = await tx.get(settingRef);
        if (!settingSnap.exists()) {
          throw new Error('SERVICE_DISABLED');
        }
        const liveSetting = settingSnap.data() as CashOutSetting;
        if (!liveSetting.enabled) {
          throw new Error('SERVICE_DISABLED');
        }
        const calc = calculateCashOutCharge(
          wholeAmount,
          liveSetting.chargePerThousand,
          liveSetting.roundingMethod
        );

        tx.set(txRef, {
          transactionId: txId,
          serviceCategory: 'CASHOUT',
          serviceTypeId: 'cash_out',
          serviceTypeLabelBn: 'ক্যাশ আউট',
          providerId: liveSetting.providerId,
          providerNameBn: liveSetting.providerNameBn,
          providerColor: liveSetting.brandColor,
          mobileNumber: cleanMobile,
          amount: wholeAmount,
          chargeOriginal: calc.chargeOriginal,
          chargeRounded: calc.chargeRounded,
          chargePerThousandSnapshot: liveSetting.chargePerThousand,
          roundingMethodSnapshot: liveSetting.roundingMethod,
          totalPayable: calc.totalPayable,
          cashPayoutAmount: calc.cashPayoutAmount,
          status: 'PENDING',
          cashDeliveryConfirmed: false,
          paymentVerifiedManually: false,
          customerSessionToken: payload.sessionToken.slice(0, 100),
          createdAt: now,
          updatedAt: now,
        });

        tx.set(lockRef, {
          lockStatus: 'LOCKED',
          activeTransactionId: txId,
          lastTransactionId: lockSnap.exists() ? String(lockSnap.data().lastTransactionId || '') : '',
          updatedAt: now,
        });

        tx.set(statusRef, {
          lockActive: true,
          transactionId: txId,
          serviceCategory: 'CASHOUT',
          serviceTypeLabelBn: 'ক্যাশ আউট',
          providerId: liveSetting.providerId,
          providerNameBn: liveSetting.providerNameBn,
          providerColor: liveSetting.brandColor,
          maskedMobile: maskMobileBn(cleanMobile),
          amount: wholeAmount,
          chargeRounded: calc.chargeRounded,
          totalPayable: calc.totalPayable,
          cashPayoutAmount: calc.cashPayoutAmount,
          status: 'PENDING',
          updatedAt: now,
        });
      } else {
        const svcRef = doc(db, 'services', payload.provider.id);
        const svcSnap = await tx.get(svcRef);
        if (!svcSnap.exists()) {
          throw new Error('SERVICE_DISABLED');
        }
        const liveSvc = svcSnap.data() as ServiceProvider;
        if (!liveSvc.active) {
          throw new Error('SERVICE_DISABLED');
        }

        tx.set(txRef, {
          transactionId: txId,
          serviceCategory: liveSvc.category,
          serviceTypeId: liveSvc.serviceTypeId,
          serviceTypeLabelBn: liveSvc.serviceTypeLabelBn,
          providerId: liveSvc.id,
          providerNameBn: liveSvc.nameBn,
          providerColor: liveSvc.brandColor,
          mobileNumber: cleanMobile,
          amount: wholeAmount,
          chargeOriginal: 0,
          chargeRounded: 0,
          chargePerThousandSnapshot: 0,
          roundingMethodSnapshot: 'NONE',
          totalPayable: wholeAmount,
          cashPayoutAmount: 0,
          status: 'PENDING',
          cashDeliveryConfirmed: false,
          paymentVerifiedManually: false,
          customerSessionToken: payload.sessionToken.slice(0, 100),
          createdAt: now,
          updatedAt: now,
        });

        tx.set(lockRef, {
          lockStatus: 'LOCKED',
          activeTransactionId: txId,
          lastTransactionId: lockSnap.exists() ? String(lockSnap.data().lastTransactionId || '') : '',
          updatedAt: now,
        });

        tx.set(statusRef, {
          lockActive: true,
          transactionId: txId,
          serviceCategory: liveSvc.category,
          serviceTypeLabelBn: liveSvc.serviceTypeLabelBn,
          providerId: liveSvc.id,
          providerNameBn: liveSvc.nameBn,
          providerColor: liveSvc.brandColor,
          maskedMobile: maskMobileBn(cleanMobile),
          amount: wholeAmount,
          chargeRounded: 0,
          totalPayable: wholeAmount,
          cashPayoutAmount: 0,
          status: 'PENDING',
          updatedAt: now,
        });
      }
    });

    return txId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'KIOSK_BUSY' || error.message === 'SERVICE_DISABLED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `transactions/${txId}`);
  }
}

// ------------------------------------------------------------------
// Admin Real-Time Subscriptions & Mutations
// ------------------------------------------------------------------
export function subscribeTransactions(
  onData: (items: TransactionRecord[]) => void,
  onError?: (err: unknown) => void,
  maxCount = 500
): Unsubscribe {
  const cached = readCache<TransactionRecord[]>(ADMIN_CACHE_KEYS.transactions);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(maxCount));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as TransactionRecord);
      writeCache(ADMIN_CACHE_KEYS.transactions, items.slice(0, 200));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'transactions');
    }
  );
}

export function subscribeAuditLogs(
  onData: (items: AuditLogEntry[]) => void,
  onError?: (err: unknown) => void,
  maxCount = 100
): Unsubscribe {
  const cached = readCache<AuditLogEntry[]>(ADMIN_CACHE_KEYS.auditLogs);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), limit(maxCount));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as AuditLogEntry);
      writeCache(ADMIN_CACHE_KEYS.auditLogs, items.slice(0, 80));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'audit_logs');
    }
  );
}

export function subscribeAdmins(
  onData: (items: AdminUser[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCache<AdminUser[]>(ADMIN_CACHE_KEYS.admins);
  if (cached && cached.length > 0) onData(cached);
  const q = query(collection(db, 'admins'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as AdminUser);
      writeCache(ADMIN_CACHE_KEYS.admins, items);
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'admins');
    }
  );
}

export interface TransitionParams {
  transactionId: string;
  newStatus: TransactionStatus;
  adminUid: string;
  adminEmail: string;
  externalRef?: string;
  rejectReason?: string;
  cashDeliveryConfirmed?: boolean;
  paymentVerifiedManually?: boolean;
  note?: string;
}

export async function transitionTransactionStatus(params: TransitionParams): Promise<void> {
  const isTerminal = (TERMINAL_STATUSES as readonly string[]).includes(params.newStatus);

  // Hybrid LAN-first transition (< 10ms; auto-backup syncs to Firestore when online)
  if (isLanActive()) {
    try {
      await lanTransitionTransaction({
        transactionId: params.transactionId,
        newStatus: params.newStatus,
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        externalRef: params.externalRef,
        rejectReason: params.rejectReason,
        cashDeliveryConfirmed: params.cashDeliveryConfirmed,
        paymentVerifiedManually: params.paymentVerifiedManually,
      });
      return;
    } catch (lanErr) {
      if (
        lanErr instanceof Error &&
        (lanErr.message === 'ALREADY_TERMINAL' ||
          lanErr.message === 'CASHOUT_CONFIRM_REQUIRED' ||
          lanErr.message === 'INVALID_HUB_KEY')
      ) {
        throw lanErr;
      }
      // NOT_FOUND (originated in Firestore) or LanNetworkError -> fall back to Firestore
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'transactions', params.transactionId);
      const lockRef = doc(db, 'system_state', 'kiosk_lock');
      const statusRef = doc(db, 'active_kiosk_status', 'current');
      const logId = generateSafeId('log');
      const logRef = doc(db, 'audit_logs', logId);

      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('NOT_FOUND');
      }
      const existingTx = txSnap.data() as TransactionRecord;

      if ((TERMINAL_STATUSES as readonly string[]).includes(existingTx.status)) {
        throw new Error('ALREADY_TERMINAL');
      }

      if (
        params.newStatus === 'SUCCESS' &&
        existingTx.serviceCategory === 'CASHOUT' &&
        (!params.cashDeliveryConfirmed || !params.paymentVerifiedManually)
      ) {
        throw new Error('CASHOUT_CONFIRM_REQUIRED');
      }

      const lockSnap = await tx.get(lockRef);
      const statusSnap = await tx.get(statusRef);
      const now = serverTimestamp();

      const txUpdates: Record<string, unknown> = {
        status: params.newStatus,
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        updatedAt: now,
      };
      if (typeof params.cashDeliveryConfirmed === 'boolean') {
        txUpdates.cashDeliveryConfirmed = params.cashDeliveryConfirmed;
      }
      if (typeof params.paymentVerifiedManually === 'boolean') {
        txUpdates.paymentVerifiedManually = params.paymentVerifiedManually;
      }
      if (params.externalRef !== undefined) {
        txUpdates.externalRef = params.externalRef.trim().slice(0, 100);
      }
      if (params.rejectReason !== undefined) {
        txUpdates.rejectReason = params.rejectReason.trim().slice(0, 240);
      }
      if (isTerminal) {
        txUpdates.completedAt = now;
      }

      tx.update(txRef, txUpdates);

      // Keep kiosk lock & public masked status in exact atomic sync
      const isCurrentActive =
        lockSnap.exists() && lockSnap.data().activeTransactionId === params.transactionId;
      if (isCurrentActive) {
        if (isTerminal) {
          tx.set(lockRef, {
            lockStatus: 'IDLE',
            activeTransactionId: '',
            lastTransactionId: params.transactionId,
            updatedAt: now,
          });
        }
      }

      if (statusSnap.exists() && statusSnap.data().transactionId === params.transactionId) {
        const statusUpdate: Record<string, unknown> = {
          lockActive: !isTerminal,
          transactionId: params.transactionId,
          serviceCategory: existingTx.serviceCategory,
          serviceTypeLabelBn: existingTx.serviceTypeLabelBn,
          providerId: existingTx.providerId,
          providerNameBn: existingTx.providerNameBn,
          providerColor: existingTx.providerColor,
          maskedMobile: maskMobileBn(existingTx.mobileNumber),
          amount: existingTx.amount,
          chargeRounded: existingTx.chargeRounded,
          totalPayable: existingTx.totalPayable,
          cashPayoutAmount: existingTx.cashPayoutAmount,
          status: params.newStatus,
          updatedAt: now,
        };
        if (params.rejectReason) {
          statusUpdate.rejectReason = params.rejectReason.trim().slice(0, 240);
        }
        tx.set(statusRef, statusUpdate);
      }

      tx.set(logRef, {
        id: logId,
        action: `STATUS_${params.newStatus}`,
        transactionId: params.transactionId,
        previousStatus: existingTx.status,
        newStatus: params.newStatus,
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        note: (params.note || `${existingTx.providerNameBn} — ${params.newStatus}`).slice(0, 300),
        timestamp: now,
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'ALREADY_TERMINAL' || error.message === 'CASHOUT_CONFIRM_REQUIRED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${params.transactionId}`);
  }
}

export async function deleteTransaction(
  transactionId: string,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  if (isLanActive()) {
    try {
      await lanDeleteTransaction(transactionId);
      return;
    } catch (lanErr) {
      if (lanErr instanceof Error && lanErr.message === 'INVALID_HUB_KEY') {
        throw lanErr;
      }
      // Hub unreachable — fall back to Firestore
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'transactions', transactionId);
      const lockRef = doc(db, 'system_state', 'kiosk_lock');
      const statusRef = doc(db, 'active_kiosk_status', 'current');
      const logId = generateSafeId('del');
      const logRef = doc(db, 'audit_logs', logId);

      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('NOT_FOUND');
      }
      const existingTx = txSnap.data() as TransactionRecord;
      const lockSnap = await tx.get(lockRef);
      const statusSnap = await tx.get(statusRef);
      const now = serverTimestamp();

      tx.delete(txRef);

      if (lockSnap.exists() && lockSnap.data().activeTransactionId === transactionId) {
        tx.set(lockRef, {
          lockStatus: 'IDLE',
          activeTransactionId: '',
          lastTransactionId: String(lockSnap.data().lastTransactionId || ''),
          updatedAt: now,
        });
      }

      if (statusSnap.exists() && statusSnap.data().transactionId === transactionId) {
        tx.set(statusRef, {
          lockActive: false,
          transactionId: '',
          serviceCategory: '',
          serviceTypeLabelBn: '',
          providerId: '',
          providerNameBn: '',
          providerColor: '#059669',
          maskedMobile: '',
          amount: 0,
          chargeRounded: 0,
          totalPayable: 0,
          cashPayoutAmount: 0,
          status: 'IDLE',
          updatedAt: now,
        });
      }

      const displayAmount =
        existingTx.serviceCategory === 'CASHOUT'
          ? existingTx.cashPayoutAmount
          : existingTx.amount;

      tx.set(logRef, {
        id: logId,
        action: 'TRANSACTION_DELETED',
        transactionId,
        previousStatus: existingTx.status,
        adminUid,
        adminEmail: adminEmail.slice(0, 200),
        note: `লেনদেন ডিলিট: ${existingTx.providerNameBn} (${existingTx.serviceTypeLabelBn}), ${displayAmount} টাকা`.slice(
          0,
          300
        ),
        timestamp: now,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `transactions/${transactionId}`);
  }
}

export async function logAdminAction(
  adminUid: string,
  adminEmail: string,
  action: string,
  note: string,
  transactionId?: string
): Promise<void> {
  const id = generateSafeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      id,
      action: action.slice(0, 80),
      ...(transactionId ? { transactionId: transactionId.slice(0, 64) } : {}),
      adminUid,
      adminEmail: adminEmail.slice(0, 200),
      note: note.slice(0, 300),
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_logs/${id}`);
  }
}

export async function upsertService(
  service: Omit<ServiceProvider, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  const path = `services/${service.id}`;
  try {
    await setDoc(doc(db, 'services', service.id), {
      id: service.id,
      nameBn: service.nameBn.trim().slice(0, 80),
      category: service.category,
      serviceTypeId: service.serviceTypeId,
      serviceTypeLabelBn: service.serviceTypeLabelBn.trim().slice(0, 80),
      brandColor: service.brandColor,
      logoKey: (service.logoKey || '').slice(0, 64),
      logoUrl: (service.logoUrl || '').slice(0, 200000),
      minAmount: Math.max(1, Math.floor(service.minAmount)),
      maxAmount: Math.max(Math.floor(service.minAmount), Math.floor(service.maxAmount)),
      displayOrder: Math.max(0, Math.floor(service.displayOrder)),
      active: Boolean(service.active),
      instructionsBn: (service.instructionsBn || '').slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'SERVICE_UPDATED', `সার্ভিস আপডেট: ${service.nameBn}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteService(id: string, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'services', id));
    await logAdminAction(adminUid, adminEmail, 'SERVICE_DELETED', `সার্ভিস মুছে ফেলা হয়েছে: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `services/${id}`);
  }
}

export async function upsertServiceType(
  st: Omit<ServiceType, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'service_types', st.id), {
      id: st.id,
      nameBn: st.nameBn.trim().slice(0, 80),
      category: st.category,
      descriptionBn: (st.descriptionBn || '').slice(0, 240),
      active: Boolean(st.active),
      order: Math.max(0, Math.floor(st.order)),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'SERVICE_TYPE_UPDATED', `সার্ভিস ধরন আপডেট: ${st.nameBn}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `service_types/${st.id}`);
  }
}

export async function upsertCashOutSetting(
  setting: Omit<CashOutSetting, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'cashout_settings', setting.providerId), {
      providerId: setting.providerId,
      providerNameBn: setting.providerNameBn.trim().slice(0, 80),
      brandColor: setting.brandColor,
      enabled: Boolean(setting.enabled),
      chargePerThousand: Math.max(0, Math.min(200, Number(setting.chargePerThousand))),
      roundingMethod: setting.roundingMethod,
      minAmount: Math.max(1, Math.floor(setting.minAmount)),
      maxAmount: Math.max(Math.floor(setting.minAmount), Math.floor(setting.maxAmount)),
      instructionsBn: (setting.instructionsBn || '').slice(0, 400),
      displayOrder: Math.max(0, Math.floor(setting.displayOrder)),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      adminUid,
      adminEmail,
      'CASHOUT_SETTING_UPDATED',
      `ক্যাশ আউট চার্জ/নিয়ম আপডেট: ${setting.providerNameBn} (প্রতি হাজারে ${setting.chargePerThousand} টাকা)`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cashout_settings/${setting.providerId}`);
  }
}

export async function upsertQRCode(
  qr: Omit<StaticQRCode, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'qr_codes', qr.providerId), {
      providerId: qr.providerId,
      providerNameBn: qr.providerNameBn.trim().slice(0, 80),
      accountName: qr.accountName.trim().slice(0, 120),
      accountNumber: (qr.accountNumber || '').trim().slice(0, 30),
      qrImageUrl: (qr.qrImageUrl || '').slice(0, 400000),
      instructionsBn: (qr.instructionsBn || '').slice(0, 400),
      compatibilityNoteBn: (qr.compatibilityNoteBn || '').slice(0, 300),
      useDynamicQr: Boolean(qr.useDynamicQr),
      dynamicQrPayload: (qr.dynamicQrPayload || '').trim().slice(0, 1000),
      active: Boolean(qr.active),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      adminUid,
      adminEmail,
      'QR_UPDATED',
      `${qr.useDynamicQr ? 'ডায়নামিক' : 'স্ট্যাটিক'} QR আপডেট: ${qr.providerNameBn}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `qr_codes/${qr.providerId}`);
  }
}

export async function upsertBanner(
  banner: Omit<PromotionalBanner, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'promotional_banners', banner.id), {
      id: banner.id,
      titleBn: banner.titleBn.trim().slice(0, 120),
      subtitleBn: banner.subtitleBn.trim().slice(0, 240),
      imageUrl: (banner.imageUrl || '').slice(0, 400000),
      durationSec: Math.max(2, Math.min(30, Math.round(banner.durationSec))),
      order: Math.max(0, Math.floor(banner.order)),
      active: Boolean(banner.active),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'BANNER_UPDATED', `ব্যানার আপডেট: ${banner.titleBn}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promotional_banners/${banner.id}`);
  }
}

export async function deleteBanner(id: string, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promotional_banners', id));
    await logAdminAction(adminUid, adminEmail, 'BANNER_DELETED', `ব্যানার মুছে ফেলা হয়েছে: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promotional_banners/${id}`);
  }
}

export async function upsertAnnouncement(
  ann: Omit<Announcement, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'announcements', ann.id), {
      id: ann.id,
      textBn: ann.textBn.trim().slice(0, 350),
      order: Math.max(0, Math.floor(ann.order)),
      active: Boolean(ann.active),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'ANNOUNCEMENT_UPDATED', 'ঘোষণা আপডেট করা হয়েছে');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `announcements/${ann.id}`);
  }
}

export async function deleteAnnouncement(id: string, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await logAdminAction(adminUid, adminEmail, 'ANNOUNCEMENT_DELETED', `ঘোষণা মুছে ফেলা হয়েছে: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function upsertCustomerMessage(
  msg: Omit<CustomerMessage, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'customer_messages', msg.id), {
      id: msg.id,
      type: msg.type,
      textBn: msg.textBn.trim().slice(0, 260),
      order: Math.max(0, Math.floor(msg.order)),
      active: Boolean(msg.active),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'MESSAGE_UPDATED', `কাস্টমার বার্তা আপডেট (${msg.type})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customer_messages/${msg.id}`);
  }
}

export async function deleteCustomerMessage(id: string, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customer_messages', id));
    await logAdminAction(adminUid, adminEmail, 'MESSAGE_DELETED', `কাস্টমার বার্তা মুছে ফেলা হয়েছে: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customer_messages/${id}`);
  }
}

export async function saveAppSettings(
  settings: Omit<AppSettings, 'updatedAt'>,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'app_config'), {
      businessName: settings.businessName.trim().slice(0, 120),
      appName: settings.appName.trim().slice(0, 120),
      tagline: (settings.tagline || '').trim().slice(0, 200),
      contactPhone: (settings.contactPhone || '').trim().slice(0, 30),
      address: (settings.address || '').trim().slice(0, 240),
      autoReturnSeconds: Math.max(3, Math.min(60, Math.round(settings.autoReturnSeconds))),
      bannerDefaultDurationSec: Math.max(2, Math.min(30, Math.round(settings.bannerDefaultDurationSec))),
      idleAdTimeoutMinutes: Math.max(1, Math.min(60, Math.round(settings.idleAdTimeoutMinutes ?? 5))),
      fullScreenAdEnabled: settings.fullScreenAdEnabled !== false,
      ...(settings.kioskExitPinHash ? { kioskExitPinHash: settings.kioskExitPinHash } : {}),
      soundEnabled: Boolean(settings.soundEnabled),
      voiceEnabled: settings.voiceEnabled !== false,
      voiceGender: settings.voiceGender === 'MALE' ? 'MALE' : 'FEMALE',
      adAnnouncementVoiceEnabled: settings.adAnnouncementVoiceEnabled !== false,
      adAnnouncementIntervalMinutes: Math.max(
        1,
        Math.min(60, Math.round(settings.adAnnouncementIntervalMinutes ?? 5))
      ),
      bgMusicEnabled: Boolean(settings.bgMusicEnabled),
      bgMusicTrack:
        settings.bgMusicTrack === 'warm_piano' ||
        settings.bgMusicTrack === 'nature_breeze' ||
        settings.bgMusicTrack === 'soft_lounge'
          ? settings.bgMusicTrack
          : 'calm_chime',
      bgMusicVolume: Math.max(5, Math.min(80, Math.round(settings.bgMusicVolume ?? 25))),
      bgMusicCustomUrl: /^https:\/\/.+/i.test((settings.bgMusicCustomUrl || '').trim())
        ? (settings.bgMusicCustomUrl || '').trim().slice(0, 500)
        : '',
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, adminEmail, 'SETTINGS_UPDATED', 'অ্যাপ সেটিংস আপডেট করা হয়েছে');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/app_config');
  }
}

export async function forceUnlockKiosk(adminUid: string, adminEmail: string): Promise<void> {
  let lanUnlocked = false;
  if (isLanActive()) {
    try {
      await lanForceUnlock();
      lanUnlocked = true;
    } catch (lanErr) {
      if (lanErr instanceof Error && lanErr.message === 'INVALID_HUB_KEY') {
        throw lanErr;
      }
      // fall through to Firestore unlock
    }
  }

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(doc(db, 'system_state', 'kiosk_lock'), {
      lockStatus: 'IDLE',
      activeTransactionId: '',
      lastTransactionId: '',
      updatedAt: now,
    });
    batch.set(doc(db, 'active_kiosk_status', 'current'), {
      lockActive: false,
      transactionId: '',
      serviceCategory: '',
      serviceTypeLabelBn: '',
      providerId: '',
      providerNameBn: '',
      providerColor: '#059669',
      maskedMobile: '',
      amount: 0,
      chargeRounded: 0,
      totalPayable: 0,
      cashPayoutAmount: 0,
      status: 'IDLE',
      updatedAt: now,
    });
    const logId = generateSafeId('unlock');
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      action: 'KIOSK_FORCE_UNLOCK',
      adminUid,
      adminEmail,
      note: 'অ্যাডমিন ম্যানুয়ালি কিয়স্ক ডিসপ্লে লক মুক্ত করেছেন।',
      timestamp: now,
    });
    await batch.commit();
  } catch (error) {
    if (lanUnlocked) {
      // Local LAN Hub already unlocked cleanly even though internet/Firestore is offline
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, 'system_state/kiosk_lock');
  }
}

export async function ensureAdminProfile(
  uid: string,
  email: string,
  displayName: string,
  role: 'OWNER' | 'ADMIN' | 'OPERATOR' = 'OWNER'
): Promise<void> {
  try {
    const ref = doc(db, 'admins', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    const now = serverTimestamp();
    await setDoc(ref, {
      uid,
      email,
      displayName: (displayName || email.split('@')[0] || 'অ্যাডমিন').slice(0, 120),
      role,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    console.warn('Admin profile check:', error);
  }
}
