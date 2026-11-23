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
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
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

export interface FirestoreChatMessage {
  id: string;
  branchKey: string;
  branchLabel: string;
  senderRole: 'master' | 'branch';
  senderLabel: string;
  senderUid: string;
  threadOwnerUid: string;
  text: string;
  createdAtMs: number;
}

export interface FirestoreChatThread {
  branchKey: string;
  branchLabel: string;
  ownerUid: string;
  lastMessage: string;
  lastSenderRole: 'master' | 'branch';
  lastSenderLabel: string;
  updatedAtMs: number;
}

export const ADMIN_EMAIL = 'sahusoumya467@gmail.com';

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
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function normalizeBranchKey(branch: string): string {
  const cleaned = String(branch || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'general';
}

function toMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Portal User').slice(0, 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email,
        displayName,
        role: 'viewer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function signInWithGoogleDb(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(res.user);
  return res.user;
}

export async function signOutGoogleDb(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function persistChatMessageToFirestore(params: {
  id: string;
  branchKey: string;
  branchLabel: string;
  senderRole: 'master' | 'branch';
  senderLabel: string;
  text: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeBranchKey = normalizeBranchKey(params.branchKey);
  const safeBranchLabel = params.branchLabel.trim().slice(0, 80) || 'General';
  const safeSenderLabel = params.senderLabel.trim().slice(0, 80) || params.senderRole.toUpperCase();
  const safeText = params.text.trim().slice(0, 1000);
  const safeMsgId = params.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `msg_${Date.now()}`;
  if (!safeText) return;

  const threadPath = `chat_threads/${safeBranchKey}`;
  const threadRef = doc(db, 'chat_threads', safeBranchKey);
  let threadOwnerUid = user.uid;

  try {
    const existing = await getDoc(threadRef);
    if (!existing.exists()) {
      await setDoc(threadRef, {
        branchKey: safeBranchKey,
        branchLabel: safeBranchLabel,
        ownerUid: user.uid,
        lastMessage: safeText,
        lastSenderRole: params.senderRole,
        lastSenderLabel: safeSenderLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingOwner = existing.data()?.ownerUid;
      if (typeof existingOwner === 'string' && existingOwner.length > 0) {
        threadOwnerUid = existingOwner;
      }
      await updateDoc(threadRef, {
        lastMessage: safeText,
        lastSenderRole: params.senderRole,
        lastSenderLabel: safeSenderLabel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, threadPath);
  }

  const msgPath = `chat_threads/${safeBranchKey}/messages/${safeMsgId}`;
  try {
    await setDoc(doc(db, 'chat_threads', safeBranchKey, 'messages', safeMsgId), {
      id: safeMsgId,
      branchKey: safeBranchKey,
      branchLabel: safeBranchLabel,
      senderRole: params.senderRole,
      senderLabel: safeSenderLabel,
      senderUid: user.uid,
      threadOwnerUid,
      text: safeText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function syncLiveDeviceToFirestore(params: {
  deviceId: string;
  role: 'master' | 'branch' | 'guest';
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  status: 'online' | 'offline';
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeDeviceId = params.deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeDeviceId) return;
  const path = `live_devices/${safeDeviceId}`;
  const ref = doc(db, 'live_devices', safeDeviceId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (params.status === 'offline') return;
      await setDoc(ref, {
        deviceId: safeDeviceId,
        uid: user.uid,
        role: params.role,
        branchLabel: params.branchLabel.trim().slice(0, 80) || 'Portal Entry',
        deviceType: params.deviceType,
        browser: params.browser.trim().slice(0, 64) || 'Browser',
        status: 'online',
        openedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        role: params.role,
        branchLabel: params.branchLabel.trim().slice(0, 80) || 'Portal Entry',
        status: params.status,
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeFirestoreThreads(
  user: User,
  onThreads: (threads: FirestoreChatThread[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const path = 'chat_threads';
  const admin = isAdminUser(user);
  const q = admin
    ? query(collection(db, 'chat_threads'), orderBy('updatedAt', 'desc'), limit(100))
    : query(collection(db, 'chat_threads'), where('ownerUid', '==', user.uid), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const threads: FirestoreChatThread[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          branchKey: String(data.branchKey || d.id),
          branchLabel: String(data.branchLabel || d.id),
          ownerUid: String(data.ownerUid || ''),
          lastMessage: String(data.lastMessage || ''),
          lastSenderRole: data.lastSenderRole === 'master' ? 'master' : 'branch',
          lastSenderLabel: String(data.lastSenderLabel || ''),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      threads.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onThreads(threads);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped.message : 'Unable to sync chat threads.');
      }
    }
  );
}

export function subscribeFirestoreMessages(
  user: User,
  branchKey: string,
  onMessages: (msgs: FirestoreChatMessage[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const safeKey = normalizeBranchKey(branchKey);
  const path = `chat_threads/${safeKey}/messages`;
  const admin = isAdminUser(user);
  const q = admin
    ? query(collection(db, 'chat_threads', safeKey, 'messages'), orderBy('createdAt', 'asc'), limit(200))
    : query(
        collection(db, 'chat_threads', safeKey, 'messages'),
        where('threadOwnerUid', '==', user.uid),
        limit(200)
      );

  return onSnapshot(
    q,
    (snap) => {
      const msgs: FirestoreChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          branchKey: String(data.branchKey || safeKey),
          branchLabel: String(data.branchLabel || safeKey),
          senderRole: data.senderRole === 'master' ? 'master' : 'branch',
          senderLabel: String(data.senderLabel || 'User'),
          senderUid: String(data.senderUid || ''),
          threadOwnerUid: String(data.threadOwnerUid || data.senderUid || ''),
          text: String(data.text || ''),
          createdAtMs: toMs(data.createdAt),
        };
      });
      msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(msgs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped.message : 'Unable to sync messages.');
      }
    }
  );
}
