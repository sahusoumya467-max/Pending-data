import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  getDocFromServer,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';

export interface DeviceLoginRecord {
  id: string;
  uid: string;
  userEmail: string;
  displayName: string;
  branchScope: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  deviceType: DeviceCategory;
  browser: string;
  platform: string;
  loginDateKey: string;
  status: 'active' | 'ended';
  createdAtMs: number;
  lastSeenAtMs: number;
  isLocalOnly?: boolean;
}

export interface LocalCapturedSession {
  id: string;
  branchScope: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  deviceType: DeviceCategory;
  browser: string;
  platform: string;
  loginDateKey: string;
  openedAtMs: number;
  lastSeenAtMs: number;
  syncedToCloud: boolean;
  cloudDocId?: string;
  userEmail?: string;
  displayName?: string;
}

export const ADMIN_EMAIL = 'sahusoumya467@gmail.com';
export const LIVE_WINDOW_MS = 15 * 60 * 1000;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error(
        'Please check your Firebase configuration: Firestore client appears offline.'
      );
    }
  }
}

void testConnection();

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function detectDeviceMetadata(): {
  deviceType: DeviceCategory;
  browser: string;
  platform: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;

  let deviceType: DeviceCategory = 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (width >= 600 && width <= 1024 && /Android/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) || width < 768) {
    deviceType = 'mobile';
  }

  let browser = 'Unknown Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Google Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Apple Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';

  let platform = 'Web';
  if (/Android/i.test(ua)) platform = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) platform = 'iOS';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';

  return { deviceType, browser, platform };
}

export function computeDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function generateSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `sess_${Date.now()}_${rand}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const profilePath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const safeName = (user.displayName || user.email.split('@')[0] || 'Portal User').slice(0, 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email,
        displayName: safeName,
        role: 'viewer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function createDeviceLoginSession(params: {
  latitude: number;
  longitude: number;
  accuracy: number;
  branchScope: string;
  deviceType: DeviceCategory;
  browser: string;
  platform: string;
  loginDateKey: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) {
    throw new Error('Verified Google Sign-In is required to save sessions to the cloud database.');
  }

  const sessionId = generateSessionId();
  const path = `device_logins/${sessionId}`;
  const displayName = (user.displayName || user.email.split('@')[0] || 'Portal User').slice(0, 120);
  const safeBranch = (params.branchScope || 'Portal Entry').trim().slice(0, 120) || 'Portal Entry';
  const clampedLat = Math.max(-90, Math.min(90, Number(params.latitude)));
  const clampedLng = Math.max(-180, Math.min(180, Number(params.longitude)));
  const clampedAcc = Math.max(0, Math.min(500000, Math.round(Number(params.accuracy) || 0)));

  try {
    await setDoc(doc(db, 'device_logins', sessionId), {
      uid: user.uid,
      userEmail: user.email,
      displayName,
      branchScope: safeBranch,
      latitude: clampedLat,
      longitude: clampedLng,
      accuracy: clampedAcc,
      deviceType: params.deviceType,
      browser: params.browser.slice(0, 64),
      platform: params.platform.slice(0, 64),
      loginDateKey: params.loginDateKey,
      status: 'active',
      createdAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDeviceSessionHeartbeat(
  sessionId: string,
  patch: {
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    status?: 'active' | 'ended';
    branchScope?: string;
  } = {}
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !sessionId) return;

  const path = `device_logins/${sessionId}`;
  const updatePayload: Record<string, unknown> = {
    lastSeenAt: serverTimestamp(),
  };

  if (typeof patch.latitude === 'number' && Number.isFinite(patch.latitude)) {
    updatePayload.latitude = Math.max(-90, Math.min(90, patch.latitude));
  }
  if (typeof patch.longitude === 'number' && Number.isFinite(patch.longitude)) {
    updatePayload.longitude = Math.max(-180, Math.min(180, patch.longitude));
  }
  if (typeof patch.accuracy === 'number' && Number.isFinite(patch.accuracy)) {
    updatePayload.accuracy = Math.max(0, Math.min(500000, Math.round(patch.accuracy)));
  }
  if (patch.status === 'active' || patch.status === 'ended') {
    updatePayload.status = patch.status;
  }
  if (typeof patch.branchScope === 'string' && patch.branchScope.trim().length > 0) {
    updatePayload.branchScope = patch.branchScope.trim().slice(0, 120);
  }

  try {
    await updateDoc(doc(db, 'device_logins', sessionId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function timestampToMs(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function subscribeDeviceLogins(
  user: User,
  onRecords: (records: DeviceLoginRecord[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const path = 'device_logins';
  const admin = isAdminUser(user);

  const q = admin
    ? query(collection(db, 'device_logins'), orderBy('lastSeenAt', 'desc'), limit(250))
    : query(collection(db, 'device_logins'), where('uid', '==', user.uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: DeviceLoginRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid || ''),
          userEmail: String(d.userEmail || ''),
          displayName: String(d.displayName || 'Portal User'),
          branchScope: String(d.branchScope || 'General'),
          latitude: Number(d.latitude || 0),
          longitude: Number(d.longitude || 0),
          accuracy: Number(d.accuracy || 0),
          deviceType:
            d.deviceType === 'mobile' || d.deviceType === 'tablet'
              ? d.deviceType
              : 'desktop',
          browser: String(d.browser || 'Browser'),
          platform: String(d.platform || 'Web'),
          loginDateKey: String(d.loginDateKey || getLocalDateKey()),
          status: d.status === 'ended' ? 'ended' : 'active',
          createdAtMs: timestampToMs(d.createdAt),
          lastSeenAtMs: timestampToMs(d.lastSeenAt),
        };
      });
      records.sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs);
      onRecords(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(
          wrapped instanceof Error
            ? wrapped.message
            : 'Unable to load live device login sessions from Firestore.'
        );
      }
    }
  );
}

export function isSessionLive(record: DeviceLoginRecord, nowMs: number = Date.now()): boolean {
  return record.status === 'active' && nowMs - record.lastSeenAtMs <= LIVE_WINDOW_MS;
}

export function isSessionToday(
  record: DeviceLoginRecord,
  todayKey: string = getLocalDateKey()
): boolean {
  return record.loginDateKey === todayKey;
}
