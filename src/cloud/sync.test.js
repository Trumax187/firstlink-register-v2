import test from "node:test";
import assert from "node:assert/strict";
import { diffRegister, assembleRegister, isRegisterEmpty, chunk, stableStringify } from "./sync.js";

const base = () => ({
  customers: [{ id: "C1", name: "Ana" }, { id: "C2", name: "Ben" }],
  collateral: [{ id: "A1", customerId: "C1", status: "AVAILABLE" }],
  loans: [],
  events: [],
  settings: { forfeitGraceDays: 7 }
});

test("diff writes only new or changed records", () => {
  const prev = base();
  const next = { ...prev, customers: [...prev.customers, { id: "C3", name: "Cleo" }], collateral: prev.collateral.map(a => ({ ...a, status: "PLEDGED" })) };
  const { upserts, deletes, settings } = diffRegister(prev, next, { now: 1 });
  assert.deepEqual(upserts.map(u => u.collection + "/" + u.id).sort(), ["collateral/A1", "customers/C3"]);
  assert.equal(deletes.length, 0);
  assert.equal(settings, undefined);
});

test("diff ignores key order and reports deletions and settings changes", () => {
  const prev = base();
  const next = { ...prev, customers: [{ name: "Ana", id: "C1" }], settings: { forfeitGraceDays: 14 } };
  const { upserts, deletes, settings } = diffRegister(prev, next);
  assert.equal(upserts.length, 0);
  assert.deepEqual(deletes, [{ collection: "customers", id: "C2" }]);
  assert.deepEqual(settings, { forfeitGraceDays: 14 });
});

test("updated records keep their stored order number", () => {
  const prev = base();
  const next = { ...prev, customers: prev.customers.map(c => c.id === "C1" ? { ...c, name: "Ana B" } : c) };
  const { upserts } = diffRegister(prev, next, { seqOf: (col, id) => col === "customers" && id === "C1" ? 42 : undefined });
  assert.equal(upserts[0].data._seq, 42);
});

test("diff rejects duplicate IDs", () => {
  const next = { ...base(), customers: [{ id: "C1" }, { id: "C1" }] };
  assert.throws(() => diffRegister(base(), next), /Duplicate/);
});

test("first upload from an empty cloud register writes every record in order", () => {
  const empty = { customers: [], collateral: [], loans: [], events: [] };
  const { upserts } = diffRegister(empty, base(), { now: 5 });
  assert.equal(upserts.length, 3);
  const customers = upserts.filter(u => u.collection === "customers");
  assert.ok(customers[0].data._seq < customers[1].data._seq);
});

test("assemble restores order, strips sync fields and applies default settings", () => {
  const db = assembleRegister({
    customers: [{ id: "C2", data: { id: "C2", name: "Ben", _seq: 2 } }, { id: "C1", data: { id: "C1", name: "Ana", _seq: 1 } }]
  }, undefined, { forfeitGraceDays: 7 });
  assert.deepEqual(db.customers, [{ id: "C1", name: "Ana" }, { id: "C2", name: "Ben" }]);
  assert.deepEqual(db.loans, []);
  assert.deepEqual(db.settings, { forfeitGraceDays: 7 });
});

test("round trip: diff then assemble reproduces the register", () => {
  const empty = { customers: [], collateral: [], loans: [], events: [] };
  const source = base();
  const { upserts } = diffRegister(empty, source, { now: 9 });
  const docs = {};
  for (const u of upserts) (docs[u.collection] ||= []).push({ id: u.id, data: u.data });
  const rebuilt = assembleRegister(docs, source.settings, null);
  assert.equal(stableStringify(rebuilt), stableStringify(source));
});

test("helpers", () => {
  assert.ok(isRegisterEmpty({ customers: [], collateral: [], loans: [], events: [] }));
  assert.ok(!isRegisterEmpty(base()));
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});
