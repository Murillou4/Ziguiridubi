import { firebaseConfig, useFirebaseEmulators } from './FirebaseAccount.ts';

import { ACTIVE_WINDOW_MS } from './PresenceWindow.ts';

export async function connectPresence() {
  const [appSdk, authSdk, firestore] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')
  ]);
  const identify = async () => {
    const appName = 'ziguiridubi-presence';
    const existing = appSdk.getApps().find(app => app.name === appName);
    const app = existing ?? appSdk.initializeApp(firebaseConfig, appName);
    const auth = authSdk.getAuth(app);
    const db = firestore.getFirestore(app);
    if (useFirebaseEmulators && !existing) {
      authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      firestore.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    await auth.authStateReady();
    const user = auth.currentUser ?? (await authSdk.signInAnonymously(auth)).user;
    return { user, db };
  };
  const { user, db } = await (navigator.locks
    ? navigator.locks.request('ziguiridubi-presence-auth', identify)
    : identify());
  const presence = firestore.collection(db, 'presence');
  const entry = firestore.doc(presence, user.uid);

  return {
    async refresh(renew: boolean): Promise<number> {
      if (renew) await firestore.setDoc(entry, { lastSeen: firestore.serverTimestamp() });
      const active = firestore.query(presence,
        firestore.where('lastSeen', '>', firestore.Timestamp.fromMillis(Date.now() - ACTIVE_WINDOW_MS)));
      return (await firestore.getCount(active)).data().count;
    }
  };
}
