import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { BRAND_ASSETS, DEFAULT_APP_NAME, DEFAULT_BUSINESS_NAME } from './constants';
import {
  BKASH_DEFAULT_BANGLA_QR,
  NAGAD_DEFAULT_EMV_QR,
  ROCKET_DEFAULT_STATIC_QR,
} from './emvQr';
import { db, handleFirestoreError, OperationType } from './firebase';

/**
 * Seeds initial Bengali catalog & kiosk configuration for Rubaiya Pharmacy.
 * Guarded by admin privilege in Firestore Security Rules; safe to run once from Admin Panel.
 */
export async function seedInitialCatalog(adminUid: string, adminEmail: string): Promise<boolean> {
  try {
    const settingsRef = doc(db, 'settings', 'app_config');
    const existing = await getDoc(settingsRef);
    if (existing.exists()) {
      return false; // Already initialized
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    // 1. App Settings
    batch.set(settingsRef, {
      businessName: DEFAULT_BUSINESS_NAME,
      appName: DEFAULT_APP_NAME,
      tagline: 'দ্রুত, নিরাপদ ও নির্ভরযোগ্য ডিজিটাল লেনদেন সেবা',
      contactPhone: '',
      address: 'রুবাইয়া ফার্মেসি',
      autoReturnSeconds: 8,
      bannerDefaultDurationSec: 5,
      idleAdTimeoutMinutes: 5,
      fullScreenAdEnabled: true,
      soundEnabled: true,
      updatedAt: now,
    });

    // 2. Service Types
    const serviceTypes = [
      {
        id: 'send_money',
        nameBn: 'টাকা পাঠানো (সেন্ড মানি)',
        category: 'MFS',
        descriptionBn: 'বিকাশ, নগদ ও রকেট অ্যাকাউন্টে টাকা পাঠানোর সেবা।',
        active: true,
        order: 1,
      },
      {
        id: 'mobile_recharge',
        nameBn: 'মোবাইল রিচার্জ',
        category: 'RECHARGE',
        descriptionBn: 'সকল মোবাইল অপারেটরে তাৎক্ষণিক রিচার্জ।',
        active: true,
        order: 2,
      },
      {
        id: 'cash_out',
        nameBn: 'ক্যাশ আউট',
        category: 'CASHOUT',
        descriptionBn: 'স্ট্যাটিক QR কোডের মাধ্যমে পেমেন্ট করে নগদ টাকা গ্রহণ।',
        active: true,
        order: 3,
      },
    ];
    for (const st of serviceTypes) {
      batch.set(doc(db, 'service_types', st.id), { ...st, updatedAt: now });
    }

    // 3. Initial 7 Service Providers (3 MFS + 4 Mobile Recharge)
    const services = [
      {
        id: 'bkash',
        nameBn: 'বিকাশ',
        category: 'MFS',
        serviceTypeId: 'send_money',
        serviceTypeLabelBn: 'টাকা পাঠানো',
        brandColor: '#E2136E',
        logoKey: 'bkash',
        logoUrl: '',
        minAmount: 10,
        maxAmount: 25000,
        displayOrder: 1,
        active: true,
        instructionsBn: 'সঠিক ১১ ডিজিটের বিকাশ নম্বর ও টাকার পরিমাণ প্রদান করুন।',
      },
      {
        id: 'nagad',
        nameBn: 'নগদ',
        category: 'MFS',
        serviceTypeId: 'send_money',
        serviceTypeLabelBn: 'টাকা পাঠানো',
        brandColor: '#F26522',
        logoKey: 'nagad',
        logoUrl: '',
        minAmount: 10,
        maxAmount: 25000,
        displayOrder: 2,
        active: true,
        instructionsBn: 'সঠিক ১১ ডিজিটের নগদ নম্বর ও টাকার পরিমাণ প্রদান করুন।',
      },
      {
        id: 'rocket',
        nameBn: 'রকেট',
        category: 'MFS',
        serviceTypeId: 'send_money',
        serviceTypeLabelBn: 'টাকা পাঠানো',
        brandColor: '#8C3494',
        logoKey: 'rocket',
        logoUrl: '',
        minAmount: 10,
        maxAmount: 25000,
        displayOrder: 3,
        active: true,
        instructionsBn: 'সঠিক ১১ ডিজিটের রকেট নম্বর ও টাকার পরিমাণ প্রদান করুন।',
      },
      {
        id: 'grameenphone',
        nameBn: 'গ্রামীণফোন',
        category: 'RECHARGE',
        serviceTypeId: 'mobile_recharge',
        serviceTypeLabelBn: 'মোবাইল রিচার্জ',
        brandColor: '#0078CF',
        logoKey: 'grameenphone',
        logoUrl: '',
        minAmount: 20,
        maxAmount: 5000,
        displayOrder: 4,
        active: true,
        instructionsBn: 'সঠিক গ্রামীণফোন নম্বর (০১৭ বা ০১৩) লিখুন।',
      },
      {
        id: 'robi',
        nameBn: 'রবি',
        category: 'RECHARGE',
        serviceTypeId: 'mobile_recharge',
        serviceTypeLabelBn: 'মোবাইল রিচার্জ',
        brandColor: '#E30613',
        logoKey: 'robi',
        logoUrl: '',
        minAmount: 20,
        maxAmount: 5000,
        displayOrder: 5,
        active: true,
        instructionsBn: 'সঠিক রবি নম্বর (০১৮) লিখুন।',
      },
      {
        id: 'airtel',
        nameBn: 'এয়ারটেল',
        category: 'RECHARGE',
        serviceTypeId: 'mobile_recharge',
        serviceTypeLabelBn: 'মোবাইল রিচার্জ',
        brandColor: '#ED1C24',
        logoKey: 'airtel',
        logoUrl: '',
        minAmount: 20,
        maxAmount: 5000,
        displayOrder: 6,
        active: true,
        instructionsBn: 'সঠিক এয়ারটেল নম্বর (০১৬) লিখুন।',
      },
      {
        id: 'banglalink',
        nameBn: 'বাংলালিংক',
        category: 'RECHARGE',
        serviceTypeId: 'mobile_recharge',
        serviceTypeLabelBn: 'মোবাইল রিচার্জ',
        brandColor: '#F37021',
        logoKey: 'banglalink',
        logoUrl: '',
        minAmount: 20,
        maxAmount: 5000,
        displayOrder: 7,
        active: true,
        instructionsBn: 'সঠিক বাংলালিংক নম্বর (০১৯ বা ০১৪) লিখুন।',
      },
    ];
    for (const s of services) {
      batch.set(doc(db, 'services', s.id), { ...s, updatedAt: now });
    }

    // 4. Independent Cash Out Settings (admin-configurable rates — starting placeholder 0 requires owner configuration)
    const cashOutSettings = [
      {
        providerId: 'bkash',
        providerNameBn: 'বিকাশ',
        brandColor: '#E2136E',
        enabled: true,
        chargePerThousand: 18.5,
        roundingMethod: 'ROUND',
        minAmount: 50,
        maxAmount: 25000,
        instructionsBn: 'বিকাশ অ্যাপ দিয়ে স্ট্যাটিক QR কোড স্ক্যান করে নির্ধারিত মোট টাকা পেমেন্ট করুন। পেমেন্টের পর কাউন্টার থেকে নগদ টাকা গ্রহণ করুন।',
        displayOrder: 1,
      },
      {
        providerId: 'nagad',
        providerNameBn: 'নগদ',
        brandColor: '#F26522',
        enabled: true,
        chargePerThousand: 15,
        roundingMethod: 'ROUND',
        minAmount: 50,
        maxAmount: 25000,
        instructionsBn: 'নগদ অ্যাপ দিয়ে স্ট্যাটিক QR কোড স্ক্যান করে নির্ধারিত মোট টাকা পেমেন্ট করুন। পেমেন্টের পর কাউন্টার থেকে নগদ টাকা গ্রহণ করুন।',
        displayOrder: 2,
      },
      {
        providerId: 'rocket',
        providerNameBn: 'রকেট',
        brandColor: '#8C3494',
        enabled: true,
        chargePerThousand: 18,
        roundingMethod: 'ROUND',
        minAmount: 50,
        maxAmount: 25000,
        instructionsBn: 'রকেট অ্যাপ দিয়ে স্ট্যাটিক QR কোড স্ক্যান করে নির্ধারিত মোট টাকা পেমেন্ট করুন। পেমেন্টের পর কাউন্টার থেকে নগদ টাকা গ্রহণ করুন।',
        displayOrder: 3,
      },
    ];
    for (const cs of cashOutSettings) {
      batch.set(doc(db, 'cashout_settings', cs.providerId), { ...cs, updatedAt: now });
    }

    // 5. QR Code config (bKash & Nagad ship with Dynamic EMVCo/BanglaQR; Rocket stays strictly Static)
    const qrCodes = [
      {
        providerId: 'bkash',
        providerNameBn: 'বিকাশ',
        accountName: 'NOJIR ONLINE STORE',
        accountNumber: '01634659982',
        qrImageUrl: '',
        instructionsBn: 'আপনার বিকাশ অ্যাপ দিয়ে নিচের QR কোডটি স্ক্যান করলেই মোট টাকা অটোমেটিক বসে যাবে। পেমেন্ট সম্পন্ন করে নিশ্চয়তা টিক দিন।',
        compatibilityNoteBn: 'পূবালী ব্যাংক বাংলাQR ডায়নামিক কোড (মোট চার্জসহ অটো পরিমাণ যুক্ত হয়)।',
        useDynamicQr: true,
        dynamicQrPayload: BKASH_DEFAULT_BANGLA_QR,
        active: true,
      },
      {
        providerId: 'nagad',
        providerNameBn: 'নগদ',
        accountName: 'NOJIR DIGITAL WORLD',
        accountNumber: '01351993081',
        qrImageUrl: '',
        instructionsBn: 'আপনার নগদ অ্যাপ দিয়ে নিচের QR কোডটি স্ক্যান করলেই মোট টাকা অটোমেটিক বসে যাবে। পেমেন্ট সম্পন্ন করে নিশ্চয়তা টিক দিন।',
        compatibilityNoteBn: 'নগদ EMVCo ডায়নামিক কোড (মোট চার্জসহ অটো পরিমাণ যুক্ত হয়; প্রয়োজনে স্ট্যাটিক মোডে পরিবর্তন করা যাবে)।',
        useDynamicQr: true,
        dynamicQrPayload: NAGAD_DEFAULT_EMV_QR,
        active: true,
      },
      {
        providerId: 'rocket',
        providerNameBn: 'রকেট',
        accountName: 'NOJIR STORE',
        accountNumber: '01787055935',
        qrImageUrl: '',
        instructionsBn: 'আপনার রকেট অ্যাপ দিয়ে নিচের স্ট্যাটিক QR কোডটি স্ক্যান করে নির্ধারিত মোট টাকা পেমেন্ট সম্পন্ন করুন।',
        compatibilityNoteBn: 'রকেটের নিজস্ব স্ট্যাটিক QR ফরম্যাট (ডায়নামিক অ্যামাউন্ট সাপোর্ট করে না, তাই অরিজিনাল স্ট্যাটিক হিসেবে রাখা হয়েছে)।',
        useDynamicQr: false,
        dynamicQrPayload: ROCKET_DEFAULT_STATIC_QR,
        active: true,
      },
    ];
    for (const qr of qrCodes) {
      batch.set(doc(db, 'qr_codes', qr.providerId), { ...qr, updatedAt: now });
    }

    // 6. Promotional Banners
    const banners = [
      {
        id: 'banner-mfs',
        titleBn: 'বিকাশ, নগদ ও রকেটে দ্রুত টাকা পাঠান',
        subtitleBn: 'রুবাইয়া ফার্মেসির সেলফ-সার্ভিস কাউন্টারে নিরাপদ ও সহজ এমএফএস সেবা।',
        imageUrl: BRAND_ASSETS.bannerMfs,
        durationSec: 5,
        order: 1,
        active: true,
      },
      {
        id: 'banner-recharge',
        titleBn: 'সকল অপারেটরে তাৎক্ষণিক মোবাইল রিচার্জ',
        subtitleBn: 'গ্রামীণফোন, রবি, এয়ারটেল ও বাংলালিংক — এক জায়গায় ঝামেলামুক্ত রিচার্জ।',
        imageUrl: BRAND_ASSETS.bannerRecharge,
        durationSec: 5,
        order: 2,
        active: true,
      },
      {
        id: 'banner-cashout',
        titleBn: 'সহজে QR স্ক্যান করে ক্যাশ আউট করুন',
        subtitleBn: 'নিজের ফোনে পেমেন্ট সম্পন্ন করুন, যাচাই শেষে সরাসরি কাউন্টার থেকে নগদ টাকা নিন।',
        imageUrl: BRAND_ASSETS.bannerCashout,
        durationSec: 5,
        order: 3,
        active: true,
      },
    ];
    for (const b of banners) {
      batch.set(doc(db, 'promotional_banners', b.id), { ...b, updatedAt: now });
    }

    // 7. Running Announcement
    batch.set(doc(db, 'announcements', 'ann-welcome'), {
      id: 'ann-welcome',
      textBn: 'রুবাইয়া ফার্মেসিতে আপনাকে স্বাগতম! যেকোনো মোবাইল রিচার্জ, বিকাশ, নগদ, রকেট ও ক্যাশ আউট সেবার আগে আপনার মোবাইল নম্বরটি ভালোভাবে যাচাই করে নিন।',
      order: 1,
      active: true,
      updatedAt: now,
    });

    // 8. Processing, Success & All 7 Rotating Thank-You Messages
    const messages = [
      { id: 'proc-1', type: 'PROCESSING', textBn: 'আপনার অনুরোধটি গ্রহণ করা হয়েছে।', order: 1, active: true },
      { id: 'proc-2', type: 'PROCESSING', textBn: 'আপনার তথ্য যাচাই করা হচ্ছে।', order: 2, active: true },
      { id: 'proc-3', type: 'PROCESSING', textBn: 'অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।', order: 3, active: true },
      { id: 'proc-4', type: 'PROCESSING', textBn: 'আপনার লেনদেনটি প্রক্রিয়াধীন রয়েছে।', order: 4, active: true },
      { id: 'succ-1', type: 'SUCCESS', textBn: 'আপনার লেনদেনটি সফলভাবে সম্পন্ন হয়েছে!', order: 1, active: true },
      { id: 'ty-1', type: 'THANK_YOU', textBn: 'রুবাইয়া ফার্মেসিতে আসার জন্য আপনাকে ধন্যবাদ। আবার আসবেন।', order: 1, active: true },
      { id: 'ty-2', type: 'THANK_YOU', textBn: 'আপনার সন্তুষ্টিই আমাদের সবচেয়ে বড় অর্জন।', order: 2, active: true },
      { id: 'ty-3', type: 'THANK_YOU', textBn: 'পরবর্তী মোবাইল রিচার্জ বা এমএফএস সেবার জন্য আবার আসবেন।', order: 3, active: true },
      { id: 'ty-4', type: 'THANK_YOU', textBn: 'আপনার প্রতিদিনের ডিজিটাল সেবায় আমরা আছি আপনার পাশে।', order: 4, active: true },
      { id: 'ty-5', type: 'THANK_YOU', textBn: 'রুবাইয়া ফার্মেসির সঙ্গে থাকার জন্য আন্তরিক ধন্যবাদ।', order: 5, active: true },
      { id: 'ty-6', type: 'THANK_YOU', textBn: 'আপনার দিনটি সুন্দর ও আনন্দময় হোক।', order: 6, active: true },
      { id: 'ty-7', type: 'THANK_YOU', textBn: 'আবার দেখা হবে, রুবাইয়া ফার্মেসিতে।', order: 7, active: true },
    ];
    for (const m of messages) {
      batch.set(doc(db, 'customer_messages', m.id), { ...m, updatedAt: now });
    }

    // 9. Initial Kiosk Lock & Public Status Mirror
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

    // 10. Audit Log
    const logId = `init-${Date.now()}`;
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      action: 'SYSTEM_INITIALIZED',
      adminUid,
      adminEmail,
      note: 'রুবাইয়া সেলফ-সার্ভিসের প্রাথমিক ৭টি সেবা, ক্যাশ আউট সেটিংস, ব্যানার ও বার্তা সেটআপ সম্পন্ন হয়েছে।',
      timestamp: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/app_config');
  }
}
