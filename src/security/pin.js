// Device PIN lock. The PIN itself is never stored: only a salted SHA-256
// hash, kept on this device. It is a screen lock that stops someone who
// picks up the phone from seeing the register; it does not encrypt data.

export const PIN_KEY = "firstlink.pin";
export const LOCK_AFTER_MS = 2 * 60 * 1000;   // lock again after 2 minutes away
export const MAX_TRIES = 5;                   // then wait
export const WAIT_MS = 30 * 1000;

export const validPin = pin => /^\d{4}$/.test(String(pin || ""));

const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");

export async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ":" + pin);
  return hex(await crypto.subtle.digest("SHA-256", data));
}

export function readPin(storage = globalThis.localStorage) {
  try {
    const record = JSON.parse(storage.getItem(PIN_KEY) || "null");
    return record?.hash && record?.salt ? record : null;
  } catch { return null; }
}

export async function savePin(pin, storage = globalThis.localStorage) {
  if (!validPin(pin)) throw new Error("The PIN must be exactly 4 digits.");
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  storage.setItem(PIN_KEY, JSON.stringify({ v: 1, salt, hash: await hashPin(pin, salt) }));
}

export async function checkPin(pin, storage = globalThis.localStorage) {
  const record = readPin(storage);
  if (!record) return true;
  return validPin(pin) && (await hashPin(pin, record.salt)) === record.hash;
}

export function clearPin(storage = globalThis.localStorage) {
  try { storage.removeItem(PIN_KEY); } catch {}
}
