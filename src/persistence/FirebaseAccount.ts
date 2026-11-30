import type { FirebaseOptions } from 'firebase/app';
import type { CloudGateway, CloudRecord } from './CloudSaveSync.ts';
import { ACTIVE_WINDOW_MS } from './PresenceWindow.ts';

export interface AccountIdentity {
  uid: string;
  name: string;
}

export interface AccountGateway extends CloudGateway {
  redirectError?: unknown;
  observe(callback: (account: AccountIdentity | null) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  isAdmin(uid: string): Promise<boolean>;
  renewPresence(uid: string): Promise<void>;
  listOnlinePlayers(): Promise<AccountIdentity[]>;
  writeAdmin(uid: string, revision: number, payloadJson: string, writeId: string): ReturnType<CloudGateway['write']>;
}

export const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const cloudConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain &&
  firebaseConfig.projectId && firebaseConfig.appId);
export const useFirebaseEmulators = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true';

export async function connectAccountGateway(): Promise<AccountGateway> {
  const [appSdk, authSdk, firestore] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  const db = firestore.getFirestore(app);
  const emulator = useFirebaseEmulators;
  if (emulator) {
    authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    firestore.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const provider = new authSdk.GoogleAuthProvider();
  const doc = (uid: string) => firestore.doc(db, 'saves', uid);
  const readRecord = (snapshot: import('firebase/firestore/lite').DocumentSnapshot): CloudRecord | null => {
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    if (typeof data.payloadJson !== 'string' || !Number.isSafeInteger(data.revision) ||
        data.revision < 1 || typeof data.writeId !== 'string') {
      throw new Error('O save na nuvem está em um formato inválido.');
    }
    return { payloadJson: data.payloadJson, revision: data.revision, writeId: data.writeId,
      adminRevision: data.adminRevision,
      updatedAt: data.updatedAt?.toMillis?.() ?? 0 };
  };

  async function save(uid: string, revision: number, payloadJson: string, writeId: string, admin: boolean) {
    const ref = doc(uid);
    return firestore.runTransaction(db, async transaction => {
      const current = readRecord(await transaction.get(ref));
      if (current?.writeId === writeId) return { saved: current };
      if ((current?.revision ?? 0) !== revision || (admin && !current)) return { conflict: current };
      const adminRevision = admin ? revision + 1 : current?.adminRevision;
      const next = { payloadJson, revision: revision + 1, writeId,
        ...(adminRevision !== undefined ? { adminRevision } : {}) };
      transaction.set(ref, { ...next, updatedAt: firestore.serverTimestamp() });
      return { saved: { ...next, updatedAt: Date.now() } };
    });
  }

  let redirectError: unknown;
  try { await authSdk.getRedirectResult(auth); } catch (error) { redirectError = error; }
  return {
    redirectError,
    observe(callback) {
      authSdk.onAuthStateChanged(auth, user => callback(user ? {
        uid: user.uid, name: user.displayName || user.email || 'Conta Google'
      } : null));
    },
    async signIn() {
      if (matchMedia('(pointer: coarse)').matches && !emulator && !import.meta.env.DEV) {
        await authSdk.signInWithRedirect(auth, provider);
        return;
      }
      try {
        await authSdk.signInWithPopup(auth, provider);
      } catch (error) {
        if ((error as { code?: string }).code !== 'auth/popup-blocked' || import.meta.env.DEV) throw error;
        await authSdk.signInWithRedirect(auth, provider);
      }
    },
    async signOut() { await authSdk.signOut(auth); },
    async isAdmin(uid) { return (await firestore.getDoc(firestore.doc(db, 'admins', uid))).data()?.enabled === true; },
    async renewPresence(uid) {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) return;
      const token = await user.getIdTokenResult();
      if (auth.currentUser !== user || token.signInProvider !== 'google.com') return;
      await firestore.setDoc(firestore.doc(db, 'googlePresence', uid), {
        name: token.claims.name ?? 'Conta Google',
        lastSeen: firestore.serverTimestamp()
      });
    },
    async listOnlinePlayers() {
      const online = firestore.query(firestore.collection(db, 'googlePresence'),
        firestore.where('lastSeen', '>', firestore.Timestamp.fromMillis(Date.now() - ACTIVE_WINDOW_MS)),
        firestore.orderBy('lastSeen', 'desc'));
      const snapshot = await firestore.getDocs(online);
      return snapshot.docs.map(doc => ({ uid: doc.id, name: doc.data().name || 'Conta Google' }));
    },
    async read(uid) { return readRecord(await firestore.getDoc(doc(uid))); },
    write: (uid, revision, payloadJson, writeId) => save(uid, revision, payloadJson, writeId, false),
    writeAdmin: (uid, revision, payloadJson, writeId) => save(uid, revision, payloadJson, writeId, true)
  };
}
