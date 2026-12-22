import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createPersistentFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createPersistentFirestore();

function createPersistentAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createPersistentAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}

export function getFriendlyBnError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.toLowerCase().includes('quota exceeded')) {
    return 'দৈনিক ডাটাবেজ কোটা শেষ হয়ে গেছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।';
  }
  if (msg.includes('KIOSK_BUSY')) {
    return 'এই মুহূর্তে আরেকটি লেনদেন প্রক্রিয়াধীন রয়েছে। আগেরটি সম্পন্ন হওয়া পর্যন্ত অনুগ্রহ করে অপেক্ষা করুন।';
  }
  if (msg.includes('SERVICE_DISABLED')) {
    return 'নির্বাচিত সেবাটি বর্তমানে বন্ধ রয়েছে।';
  }
  if (msg.includes('ALREADY_TERMINAL')) {
    return 'এই লেনদেনটি ইতিমধ্যেই সম্পন্ন বা বাতিল করা হয়েছে।';
  }
  if (msg.includes('CASHOUT_CONFIRM_REQUIRED')) {
    return 'ক্যাশ আউট অনুমোদনের আগে পেমেন্ট যাচাই ও নগদ টাকা প্রদানের নিশ্চয়তা টিক চিহ্ন দিন।';
  }
  if (msg.includes('INVALID_HUB_KEY')) {
    return 'লোকাল LAN পেয়ারিং কোড (Key) সঠিক নয়। সেটিংস থেকে সঠিক কোড দিন।';
  }
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'অনুমতিজনিত ত্রুটি হয়েছে। তথ্য যাচাই করুন অথবা অ্যাডমিন সেশন পুনরায় লগইন করুন।';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। প্রথমবার হলে নিচে "পাসওয়ার্ড সেট / ভুলে গেছেন?" বাটনে ক্লিক করে পাসওয়ার্ড তৈরি করুন।';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'সঠিক ইমেইল ঠিকানা লিখুন।';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট আছে। লগইন করুন অথবা "পাসওয়ার্ড সেট / ভুলে গেছেন?" ব্যবহার করে পাসওয়ার্ড সেট করুন।';
  }
  if (msg.includes('auth/weak-password')) {
    return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Firebase Console → Authentication → Sign-in method → Email/Password চালু করা নেই। একবার চালু করে আবার চেষ্টা করুন।';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'এই ডোমেইনটি Firebase লগইনের জন্য অনুমোদিত নয়। অনুগ্রহ করে মূল অ্যাপ লিংকটি Chrome-এ খুলুন অথবা Firebase Console → Authorized domains-এ ডোমেইনটি যোগ করুন।';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'ব্রাউজার লগইন পপ-আপ ব্লক করেছে। পপ-আপ Allow করুন অথবা Chrome ব্রাউজারে ওপেন করে চেষ্টা করুন।';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'লগইন সম্পন্ন হওয়ার আগেই উইন্ডোটি বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (msg.includes('auth/operation-not-supported-in-this-environment') || msg.includes('auth/web-storage-unsupported')) {
    return 'এই অ্যাপের ভেতরে Google পপ-আপ লগইন সমর্থিত নয়। উপরের ইমেইল ও পাসওয়ার্ড ফর্ম দিয়ে সরাসরি লগইন করুন।';
  }
  if (msg.includes('unavailable') || msg.includes('network') || msg.includes('offline')) {
    return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে। সংযোগ ফিরে এলে পুনরায় চেষ্টা করুন।';
  }
  return 'কোনো একটি সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
