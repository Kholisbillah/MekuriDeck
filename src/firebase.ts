import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import type { SyncPayload, SyncUser } from './sync';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureServices(): { auth: Auth; db: Firestore } {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase config is missing.');
  }
  if (!cachedApp) {
    cachedApp = getApps()[0] ?? initializeApp(firebaseConfig);
  }
  if (!cachedAuth) cachedAuth = getAuth(cachedApp);
  if (!cachedDb) cachedDb = getFirestore(cachedApp);
  return { auth: cachedAuth, db: cachedDb };
}

function toSyncUser(user: User | null): SyncUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

function formatAuthError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Email or password is incorrect.');
    case 'auth/email-already-in-use':
      return new Error('That email is already registered. Try signing in instead.');
    case 'auth/weak-password':
      return new Error('Password must be at least 6 characters.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/popup-closed-by-user':
      return new Error('Sign-in was cancelled.');
    case 'auth/network-request-failed':
      return new Error('Network error. Check your internet connection.');
    case 'auth/unauthorized-domain':
      return new Error('This domain is not authorized in Firebase Auth settings yet.');
    default:
      return err instanceof Error ? err : new Error('Authentication failed.');
  }
}

export function subscribeAuth(onChange: (user: SyncUser | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    onChange(null);
    return () => {};
  }
  const { auth } = ensureServices();
  // Complete any pending redirect sign-in (e.g. iOS Safari / standalone PWA)
  void getRedirectResult(auth).catch(() => {});
  return onAuthStateChanged(auth, (u) => onChange(toSyncUser(u)));
}

export async function signInWithGoogle(): Promise<void> {
  const { auth } = ensureServices();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw formatAuthError(err);
  }
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { auth } = ensureServices();
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    throw formatAuthError(err);
  }
}

export async function signUpWithEmail(email: string, password: string): Promise<void> {
  const { auth } = ensureServices();
  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (err) {
    throw formatAuthError(err);
  }
}

export async function signOutUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const { auth } = ensureServices();
  await signOut(auth);
}

export async function pullUserSyncDoc(uid: string): Promise<SyncPayload | null> {
  const { db } = ensureServices();
  const ref = doc(db, 'users', uid, 'sync', 'main');
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  if (!data || typeof data !== 'object') return null;
  return data as SyncPayload;
}

export async function pushUserSyncDoc(uid: string, payload: SyncPayload): Promise<void> {
  const { db } = ensureServices();
  const ref = doc(db, 'users', uid, 'sync', 'main');
  // Strip any undefined fields cleanly before Firestore write
  const sanitized = JSON.parse(JSON.stringify(payload)) as SyncPayload;
  await setDoc(ref, sanitized);
}
