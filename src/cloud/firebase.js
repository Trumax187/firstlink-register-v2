import { initializeApp } from "firebase/app";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence
} from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, writeBatch, terminate, clearIndexedDbPersistence,
  setDoc, deleteDoc, getDoc, getDocFromCache
} from "firebase/firestore";
import { firebaseConfig } from "./config.js";
import { COLLECTIONS, diffRegister, assembleRegister, chunk } from "./sync.js";

export const cloudEnabled = Boolean(firebaseConfig?.apiKey && firebaseConfig?.projectId);

let services = null;
function cloud() {
  if (!cloudEnabled) throw new Error("Cloud sync is not configured.");
  if (!services) {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    setPersistence(auth, browserLocalPersistence).catch(() => {});
    // Offline cache: the register keeps working without signal; queued
    // changes upload automatically when the device reconnects.
    let firestore;
    try {
      firestore = initializeFirestore(app, {
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      });
    } catch {
      firestore = initializeFirestore(app, { ignoreUndefinedProperties: true });
    }
    services = { app, auth, firestore };
  }
  return services;
}

export const watchUser = callback => onAuthStateChanged(cloud().auth, callback);
export const signIn = (email, password) => signInWithEmailAndPassword(cloud().auth, email.trim(), password);
// Sign out and remove this device's offline copy of the register, so customer
// data is not left behind on a shared or borrowed device.
export async function signOutUser() {
  const { auth, firestore } = cloud();
  await signOut(auth);
  try { await terminate(firestore); await clearIndexedDbPersistence(firestore); } catch {}
}
export const resetPassword = email => sendPasswordResetEmail(cloud().auth, email.trim());

export function friendlyAuthError(error) {
  const code = error?.code || "";
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) return "Email or password is incorrect.";
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a few minutes and try again, or reset the password.";
  if (code === "auth/network-request-failed") return "No internet connection. Connect once to sign in; after that the register also works offline.";
  if (code === "auth/missing-email") return "Enter your email address first.";
  return error?.message || "Sign-in failed.";
}

// Subscribe to the signed-in owner's register. Calls onChange({ db, ready,
// pending, fromCache }) whenever anything changes (including local edits made
// while offline). Returns an unsubscribe function plus a seq lookup for writes.
export function subscribeRegister(uid, defaultSettings, onChange, onError) {
  const { firestore } = cloud();
  const docs = {};
  const meta = {};
  let settings;
  let settingsLoaded = false;
  const seqs = new Map();

  const emit = () => {
    const ready = settingsLoaded && COLLECTIONS.every(name => docs[name]);
    if (!ready) return;
    const states = Object.values(meta);
    onChange({
      db: assembleRegister(docs, settings, defaultSettings),
      ready,
      pending: states.some(m => m.hasPendingWrites),
      fromCache: states.some(m => m.fromCache)
    });
  };

  const unsubs = COLLECTIONS.map(name => onSnapshot(
    collection(firestore, "registers", uid, name),
    { includeMetadataChanges: true },
    snap => {
      docs[name] = snap.docs.map(d => {
        const data = d.data();
        seqs.set(name + "/" + d.id, data._seq);
        return { id: d.id, data };
      });
      meta[name] = snap.metadata;
      emit();
    },
    onError
  ));
  unsubs.push(onSnapshot(
    doc(firestore, "registers", uid, "meta", "settings"),
    { includeMetadataChanges: true },
    snap => {
      settings = snap.exists() ? snap.data()?.value : undefined;
      settingsLoaded = true;
      meta.settings = snap.metadata;
      emit();
    },
    onError
  ));

  return {
    unsubscribe: () => unsubs.forEach(fn => fn()),
    seqOf: (name, id) => seqs.get(name + "/" + id)
  };
}

// Write the difference between two registers. Local listeners update
// immediately; the returned promise settles when the server confirms (which
// may be much later while offline), so callers should not block the UI on it.
export function writeRegisterChanges(uid, prev, next, seqOf) {
  const { firestore } = cloud();
  const { upserts, deletes, settings } = diffRegister(prev, next, { seqOf });
  const ops = [
    ...upserts.map(u => batch => batch.set(doc(firestore, "registers", uid, u.collection, u.id), u.data)),
    ...deletes.map(d => batch => batch.delete(doc(firestore, "registers", uid, d.collection, d.id)))
  ];
  if (settings !== undefined) ops.push(batch => batch.set(doc(firestore, "registers", uid, "meta", "settings"), { value: settings }));
  return Promise.all(chunk(ops).map(group => {
    const batch = writeBatch(firestore);
    group.forEach(op => op(batch));
    return batch.commit();
  }));
}

// Full-size collateral photos: registers/{uid}/photos/{photoId}. They are not
// part of the live subscription, so opening the app doesn't download them all.
const photoDoc = (uid, id) => doc(cloud().firestore, "registers", uid, "photos", id);
export const savePhoto = (uid, { id, collateralId, addedAt, data }) => setDoc(photoDoc(uid, id), { id, collateralId, addedAt, data });
export const deletePhoto = (uid, id) => deleteDoc(photoDoc(uid, id));

export async function loadPhoto(uid, id, timeoutMs = 15000) {
  const ref = photoDoc(uid, id);
  // A saved photo never changes, so a copy already on this device is enough.
  try { const saved = await getDocFromCache(ref); if (saved.exists()) return saved.data(); } catch {}
  let timer;
  const snap = await Promise.race([
    getDoc(ref).catch(() => null),
    new Promise(resolve => { timer = setTimeout(() => resolve(null), timeoutMs); })
  ]).finally(() => clearTimeout(timer));
  if (!snap) throw new Error("Connect to the internet to see the full photo.");
  if (!snap.exists()) throw new Error("The full photo is not in the cloud yet. If it was taken on another device, open FirstLink there with internet so it can upload.");
  return snap.data();
}
