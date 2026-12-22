import type { Timestamp } from 'firebase/firestore';

export type TransactionStatus =
  | 'PENDING'
  | 'CASH_RECEIVED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'REJECTED'
  | 'FAILED'
  | 'CANCELLED';

export type ServiceCategory = 'MFS' | 'RECHARGE' | 'OTHER';
export type ServiceTypeCategory = 'MFS' | 'RECHARGE' | 'CASHOUT' | 'OTHER';
export type RoundingMethod = 'ROUND' | 'CEIL' | 'FLOOR';
export type TransactionRoundingMethod = 'NONE' | RoundingMethod;
export type CustomerMessageType = 'PROCESSING' | 'SUCCESS' | 'THANK_YOU';
export type AdminRole = 'OWNER' | 'ADMIN' | 'OPERATOR';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type VoiceGender = 'FEMALE' | 'MALE';
export type BgMusicTrack = 'calm_chime' | 'warm_piano' | 'nature_breeze' | 'soft_lounge';

export interface AppSettings {
  businessName: string;
  appName: string;
  tagline?: string;
  contactPhone?: string;
  address?: string;
  autoReturnSeconds: number;
  bannerDefaultDurationSec: number;
  idleAdTimeoutMinutes?: number;
  fullScreenAdEnabled?: boolean;
  kioskExitPinHash?: string;
  soundEnabled: boolean;
  voiceEnabled?: boolean;
  voiceGender?: VoiceGender;
  adAnnouncementVoiceEnabled?: boolean;
  adAnnouncementIntervalMinutes?: number;
  bgMusicEnabled?: boolean;
  bgMusicTrack?: BgMusicTrack;
  bgMusicVolume?: number;
  bgMusicCustomUrl?: string;
  updatedAt?: Timestamp | Date;
}

export interface ServiceType {
  id: string;
  nameBn: string;
  category: ServiceTypeCategory;
  descriptionBn?: string;
  active: boolean;
  order: number;
  updatedAt?: Timestamp | Date;
}

export interface ServiceProvider {
  id: string;
  nameBn: string;
  category: ServiceCategory;
  serviceTypeId: string;
  serviceTypeLabelBn: string;
  brandColor: string;
  logoKey?: string;
  logoUrl?: string;
  minAmount: number;
  maxAmount: number;
  displayOrder: number;
  active: boolean;
  instructionsBn?: string;
  updatedAt?: Timestamp | Date;
}

export interface CashOutSetting {
  providerId: string;
  providerNameBn: string;
  brandColor: string;
  enabled: boolean;
  chargePerThousand: number;
  roundingMethod: RoundingMethod;
  minAmount: number;
  maxAmount: number;
  instructionsBn?: string;
  displayOrder: number;
  updatedAt?: Timestamp | Date;
}

export interface StaticQRCode {
  providerId: string;
  providerNameBn: string;
  accountName: string;
  accountNumber?: string;
  qrImageUrl?: string;
  instructionsBn?: string;
  compatibilityNoteBn?: string;
  useDynamicQr?: boolean;
  dynamicQrPayload?: string;
  active: boolean;
  updatedAt?: Timestamp | Date;
}

export interface PromotionalBanner {
  id: string;
  titleBn: string;
  subtitleBn: string;
  imageUrl?: string;
  durationSec: number;
  order: number;
  active: boolean;
  updatedAt?: Timestamp | Date;
}

export interface Announcement {
  id: string;
  textBn: string;
  order: number;
  active: boolean;
  updatedAt?: Timestamp | Date;
}

export interface CustomerMessage {
  id: string;
  type: CustomerMessageType;
  textBn: string;
  order: number;
  active: boolean;
  updatedAt?: Timestamp | Date;
}

export interface TransactionRecord {
  transactionId: string;
  serviceCategory: ServiceTypeCategory;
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
  roundingMethodSnapshot: TransactionRoundingMethod;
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
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
  completedAt?: Timestamp | Date;
}

export interface KioskLockState {
  lockStatus: 'IDLE' | 'LOCKED';
  activeTransactionId: string;
  lastTransactionId: string;
  updatedAt?: Timestamp | Date;
}

export interface ActiveKioskStatus {
  lockActive: boolean;
  transactionId: string;
  serviceCategory: ServiceTypeCategory | '';
  serviceTypeLabelBn: string;
  providerId: string;
  providerNameBn: string;
  providerColor: string;
  maskedMobile: string;
  amount: number;
  chargeRounded: number;
  totalPayable: number;
  cashPayoutAmount: number;
  status: 'IDLE' | TransactionStatus;
  rejectReason?: string;
  updatedAt?: Timestamp | Date;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  transactionId?: string;
  previousStatus?: string;
  newStatus?: string;
  adminUid: string;
  adminEmail: string;
  note?: string;
  timestamp?: Timestamp | Date;
}

export interface CashOutCalculation {
  cashPayoutAmount: number;
  chargePerThousand: number;
  roundingMethod: RoundingMethod;
  chargeOriginal: number;
  chargeRounded: number;
  totalPayable: number;
}
