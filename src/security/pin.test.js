import test from "node:test";
import assert from "node:assert/strict";
import { savePin, checkPin, readPin, clearPin, validPin, PIN_KEY } from "./pin.js";

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test("PIN is stored as a salted hash, never in plain text", async () => {
  const store = memory();
  await savePin("4821", store);
  const raw = store.getItem(PIN_KEY);
  assert.ok(!raw.includes("4821"));
  assert.ok(readPin(store).salt);
});

test("right PIN unlocks, wrong PIN does not", async () => {
  const store = memory();
  await savePin("4821", store);
  assert.equal(await checkPin("4821", store), true);
  assert.equal(await checkPin("1234", store), false);
  assert.equal(await checkPin("", store), false);
});

test("only 4 digits are accepted", async () => {
  assert.ok(validPin("0000")); assert.ok(!validPin("123")); assert.ok(!validPin("12a4"));
  await assert.rejects(() => savePin("12345", memory()));
});

test("clearing the PIN turns the lock off", async () => {
  const store = memory();
  await savePin("4821", store); clearPin(store);
  assert.equal(readPin(store), null);
  assert.equal(await checkPin("anything", store), true);
});
