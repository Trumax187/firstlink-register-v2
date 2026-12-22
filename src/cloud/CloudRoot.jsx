import React, { useEffect, useRef, useState } from "react";
import App from "../App.jsx";
import { DEFAULT_LENDING_POLICY } from "../domain/policies.js";
import { watchUser, signIn, signOutUser, resetPassword, friendlyAuthError, subscribeRegister, writeRegisterChanges, savePhoto, deletePhoto, loadPhoto } from "./firebase.js";
import { isRegisterEmpty, countRecords } from "./sync.js";
import { clearPin } from "../security/pin.js";

const LOCAL_KEY = "firstlink.register.v2";
const UPLOADED_KEY = "firstlink.register.v2.uploadedTo";

function readLocalRegister() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
    const valid = parsed && ["customers", "collateral", "loans", "events"].every(k => Array.isArray(parsed[k]));
    return valid && !isRegisterEmpty(parsed) ? parsed : null;
  } catch { return null; }
}

export default function CloudRoot() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  useEffect(() => watchUser(setUser), []);
  if (user === undefined) return <Splash text="Opening FirstLink Register…" />;
  if (!user) return <SignIn />;
  return <SyncedApp key={user.uid} user={user} />;
}

function SyncedApp({ user }) {
  const [state, setState] = useState(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [error, setError] = useState("");
  const [localCopy, setLocalCopy] = useState(() => localStorage.getItem(UPLOADED_KEY) === user.uid ? null : readLocalRegister());
  const [photosPending, setPhotosPending] = useState(0);
  const sub = useRef(null);

  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);

  useEffect(() => {
    sub.current = subscribeRegister(user.uid, DEFAULT_LENDING_POLICY, setState, e => setError(e?.code === "permission-denied"
      ? "This account is not allowed to open the register. Check the Firestore security rules."
      : (e?.message || "Could not load the register.")));
    return () => sub.current?.unsubscribe();
  }, [user.uid]);

  if (error) return <Splash text={error} action={<button className="secondary" onClick={() => signOutUser().then(() => location.reload())}>Sign out</button>} />;
  if (!state) return <Splash text="Loading your register…" />;

  const commit = (prev, next) => {
    // Show the change straight away; Firestore keeps it in the offline queue
    // and uploads it when there is a connection.
    setState(s => ({ ...s, db: next, pending: true }));
    writeRegisterChanges(user.uid, prev, next, sub.current?.seqOf).catch(e => setError(
      e?.code === "permission-denied" ? "A change was rejected by the server (permission denied)." : (e?.message || "A change could not be saved to the cloud.")
    ));
    return true;
  };

  // Photo uploads are tracked separately because photos are not part of the
  // live subscription. They queue offline like everything else.
  const track = (promise, onError) => {
    setPhotosPending(n => n + 1);
    promise.catch(e => onError?.(e?.code === "resource-exhausted"
      ? "The free cloud allowance for today is used up. Photos will not upload until it resets."
      : "A photo could not be saved to the cloud. " + (e?.message || "")))
      .finally(() => setPhotosPending(n => n - 1));
  };
  const pending = state.pending || photosPending > 0;
  const status = !online ? "offline" : pending ? "syncing" : "synced";
  const cloudEmpty = isRegisterEmpty(state.db);

  const cloud = {
    db: state.db,
    commit,
    email: user.email,
    status,
    photos: {
      save: (photo, onError) => track(savePhoto(user.uid, photo), onError),
      remove: (id, onError) => track(deletePhoto(user.uid, id), onError),
      load: id => loadPhoto(user.uid, id)
    },
    signOut: async () => {
      if (pending && !window.confirm("Some changes have not reached the cloud yet. Signing out now will lose them. Sign out anyway?")) return;
      await signOutUser();
      clearPin();
      location.reload();
    },
    localCopy: localCopy && cloudEmpty ? { counts: countRecords(localCopy) } : null,
    uploadLocal: () => {
      if (!localCopy) return false;
      if (!window.confirm("Upload the register saved on this device to your FirstLink account? It will then appear on every device you sign in on.")) return false;
      commit(state.db, { ...localCopy, settings: localCopy.settings ?? state.db.settings });
      localStorage.setItem(UPLOADED_KEY, user.uid);
      setLocalCopy(null);
      return true;
    },
    dismissLocal: () => { localStorage.setItem(UPLOADED_KEY, user.uid); setLocalCopy(null); }
  };

  return <App cloud={cloud} />;
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMessage("");
    try { await signIn(email, password); }
    catch (error) { setMessage(friendlyAuthError(error)); }
    finally { setBusy(false); }
  }
  async function forgot() {
    if (!email.trim()) return setMessage("Enter your email address, then choose “Forgot password?” again.");
    try { await resetPassword(email); setMessage("Password reset email sent. Check your inbox."); }
    catch (error) { setMessage(friendlyAuthError(error)); }
  }

  return <div className="auth-screen">
    <form className="auth-card" onSubmit={submit}>
      <img src="./logo.jpeg" alt="FirstLink logo" />
      <span className="eyebrow">FIRSTLINK FINANCIAL SOLUTIONS</span>
      <h1>Sign in to your register</h1>
      <p>Your register is the same on every phone and computer you sign in on.</p>
      <label className="field"><span>Email</span><input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {message && <div className="alert" role="status">{message}</div>}
      <button className="primary auth-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <button className="quiet auth-forgot" type="button" onClick={forgot}>Forgot password?</button>
    </form>
  </div>;
}

function Splash({ text, action }) {
  return <div className="auth-screen"><div className="auth-card"><img src="./logo.jpeg" alt="FirstLink logo" /><p>{text}</p>{action}</div></div>;
}
