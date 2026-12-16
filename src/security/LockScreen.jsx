import React, { useEffect, useState } from "react";
import { checkPin, MAX_TRIES, WAIT_MS } from "./pin.js";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export default function LockScreen({ onUnlock, onForgot }) {
  const [digits, setDigits] = useState("");
  const [message, setMessage] = useState("");
  const [tries, setTries] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [shake, setShake] = useState(false);
  const waiting = waitUntil > now;

  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [waiting]);

  useEffect(() => {
    if (digits.length !== 4) return;
    let cancelled = false;
    checkPin(digits).then(ok => {
      if (cancelled) return;
      if (ok) return onUnlock();
      const next = tries + 1;
      setTries(next); setDigits(""); setShake(true); setTimeout(() => setShake(false), 400);
      if (next >= MAX_TRIES) { setWaitUntil(Date.now() + WAIT_MS); setNow(Date.now()); setTries(0); setMessage("Too many wrong PINs. Wait 30 seconds and try again."); }
      else setMessage("Wrong PIN. " + (MAX_TRIES - next) + (MAX_TRIES - next === 1 ? " try" : " tries") + " left before a short wait.");
    });
    return () => { cancelled = true; };
  }, [digits]);

  const press = key => {
    if (waiting) return;
    if (key === "del") return setDigits(d => d.slice(0, -1));
    if (key && digits.length < 4) setDigits(d => d + key);
  };

  useEffect(() => {
    const onKey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("del"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return <div className="lock-screen" role="dialog" aria-modal="true" aria-label="Enter PIN to unlock">
    <div className="lock-card">
      <img src="./logo.jpeg" alt="FirstLink logo" />
      <h1>Enter your PIN</h1>
      <p>{waiting ? "Try again in " + Math.ceil((waitUntil - now) / 1000) + " seconds." : "FirstLink is locked to keep your customers' details private."}</p>
      <div className={"pin-dots" + (shake ? " shake" : "")} aria-live="polite" aria-label={digits.length + " of 4 digits entered"}>
        {[0, 1, 2, 3].map(i => <span key={i} className={i < digits.length ? "filled" : ""} />)}
      </div>
      {message && !waiting && <div className="lock-message" role="status">{message}</div>}
      <div className="keypad">
        {KEYS.map((k, i) => k === "" ? <span key={i} /> :
          <button key={i} type="button" className={k === "del" ? "key key-del" : "key"} disabled={waiting} onClick={() => press(k)} aria-label={k === "del" ? "Delete last digit" : k}>{k === "del" ? "⌫" : k}</button>)}
      </div>
      {onForgot && <button type="button" className="quiet lock-forgot" onClick={onForgot}>Forgot PIN?</button>}
    </div>
  </div>;
}
