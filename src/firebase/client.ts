import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  query,
  where,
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

export interface FirestoreLiveDevice {
  deviceId: string;
  role: 'master' | 'branch' | 'guest';
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  pageHost: string;
  status: 'online' | 'offline';
  openedAtMs: number;
  lastSeenAtMs: number;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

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
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function toMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function sanitizeDeviceId(id: string): string {
  const clean = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return clean.length >= 6 ? clean : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeLabel(label: string, fallback: string, maxLen: number): string {
  const clean = String(label || '').trim().slice(0, maxLen);
  return clean || fallback;
}

export async function registerLiveDeviceSession(params: {
  deviceId: string;
  role: 'master' | 'branch' | 'guest';
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  pageHost: string;
}): Promise<void> {
  const safeId = sanitizeDeviceId(params.deviceId);
  const path = `live_devices/${safeId}`;
  try {
    await setDoc(doc(db, 'live_devices', safeId), {
      deviceId: safeId,
      role: params.role,
      branchLabel: sanitizeLabel(params.branchLabel, 'Login Screen', 80),
      deviceType: params.deviceType,
      browser: sanitizeLabel(params.browser, 'Browser', 64),
      pageHost: sanitizeLabel(params.pageHost, 'webpage', 120),
      status: 'online',
      openedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function heartbeatLiveDeviceSession(params: {
  deviceId: string;
  role: 'master' | 'branch' | 'guest';
  branchLabel: string;
  status: 'online' | 'offline';
}): Promise<void> {
  const safeId = sanitizeDeviceId(params.deviceId);
  const path = `live_devices/${safeId}`;
  try {
    await updateDoc(doc(db, 'live_devices', safeId), {
      role: params.role,
      branchLabel: sanitizeLabel(params.branchLabel, 'Login Screen', 80),
      status: params.status,
      lastSeenAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeLiveDevices(
  onDevices: (devices: FirestoreLiveDevice[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const path = 'live_devices';
  const q = query(
    collection(db, 'live_devices'),
    where('status', '==', 'online'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: FirestoreLiveDevice[] = snap.docs.map((d) => {
        const data = d.data();
        const role =
          data.role === 'master' || data.role === 'branch' ? data.role : 'guest';
        const deviceType =
          data.deviceType === 'mobile' || data.deviceType === 'tablet'
            ? data.deviceType
            : 'desktop';
        return {
          deviceId: String(data.deviceId || d.id),
          role,
          branchLabel: String(data.branchLabel || 'Login Screen'),
          deviceType,
          browser: String(data.browser || 'Browser'),
          pageHost: String(data.pageHost || 'webpage'),
          status: data.status === 'offline' ? 'offline' : 'online',
          openedAtMs: toMs(data.openedAt),
          lastSeenAtMs: toMs(data.lastSeenAt),
        };
      });
      onDevices(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped.message : 'Unable to load live devices.');
      }
    }
  );
}
