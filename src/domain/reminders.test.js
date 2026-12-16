import test from "node:test";
import assert from "node:assert/strict";
import { whatsappNumber, whatsappLink, dueSoon, dueLabel, reminderMessage, findDuplicateReference, methodLabel, needsReference } from "./reminders.js";
import { recordRepayment } from "./loans.js";

const today = new Date(2026, 11, 16); // Wed 16 Dec 2026
const loan = (id, dueOn, extra = {}) => ({ id, customerId: "C1", collateralId: "A1", principal: 1000, issuedOn: "2026-11-16", dueOn, charges: [{ amount: 200 }], repayments: [], ...extra });

test("Zambian phone numbers become WhatsApp numbers", () => {
  assert.equal(whatsappNumber("0977 123 456"), "260977123456");
  assert.equal(whatsappNumber("977123456"), "260977123456");
  assert.equal(whatsappNumber("+260 96 1234567"), "260961234567");
  assert.equal(whatsappNumber("00260977123456"), "260977123456");
  assert.equal(whatsappNumber(""), null);
  assert.equal(whatsappNumber("12345"), null);
});

test("WhatsApp link carries the message", () => {
  const link = whatsappLink("0977123456", "Hello Ana, K5 due");
  assert.equal(link, "https://wa.me/260977123456?text=Hello%20Ana%2C%20K5%20due");
  assert.equal(whatsappLink("", "x"), null);
});

test("due soon lists open loans due within 7 days, soonest first", () => {
  const loans = [loan("L3", "2026-12-23"), loan("L1", "2026-12-16"), loan("L2", "2026-12-18"), loan("L4", "2026-12-24"), loan("L5", "2026-12-15"),
    loan("L6", "2026-12-17", { repayments: [{ id: "R", amount: 1200, status: "POSTED" }] })];
  assert.deepEqual(dueSoon(loans, today).map(l => l.id), ["L1", "L2", "L3"]);
});

test("due labels", () => {
  assert.equal(dueLabel(loan("a", "2026-12-16"), today), "Due today");
  assert.equal(dueLabel(loan("a", "2026-12-17"), today), "Due tomorrow");
  assert.match(dueLabel(loan("a", "2026-12-18"), today), /^Due Friday 18 Dec/);
  assert.equal(dueLabel(loan("a", "2026-12-15"), today), "1 day overdue");
  assert.equal(dueLabel(loan("a", "2026-12-10"), today), "6 days overdue");
});

test("reminder messages use first name, balance and due date", () => {
  const c = { name: "Chanda Phiri" }, a = { description: "HP Laptop" };
  const soon = reminderMessage(loan("a", "2026-12-18"), c, a, today);
  assert.match(soon, /^Hello Chanda,/); assert.match(soon, /K1,200\.00/); assert.match(soon, /Friday 18 December 2026/);
  assert.match(reminderMessage(loan("a", "2026-12-16"), c, a, today), /due today/);
  const late = reminderMessage(loan("a", "2026-12-13"), c, a, today);
  assert.match(late, /3 days overdue/); assert.match(late, /HP Laptop/);
});

test("repayment keeps the mobile money reference", () => {
  const updated = recordRepayment(loan("a", "2026-12-18"), { id: "R1", amount: 300, on: "2026-12-16", method: "Airtel Money", reference: "  MP241216.1432.A1 " });
  assert.equal(updated.repayments[0].reference, "MP241216.1432.A1");
  assert.equal(methodLabel(updated.repayments[0]), "Airtel Money · Ref MP241216.1432.A1");
  const cash = recordRepayment(loan("a", "2026-12-18"), { id: "R2", amount: 300, on: "2026-12-16", method: "Cash" });
  assert.equal("reference" in cash.repayments[0], false);
  assert.equal(needsReference("Cash"), false); assert.equal(needsReference("MTN MoMo"), true);
});

test("duplicate references are found, ignoring case and reversed payments", () => {
  const loans = [loan("a", "2026-12-18", { repayments: [{ id: "R1", amount: 100, reference: "ABC123", status: "POSTED" }, { id: "R2", amount: 50, reference: "XYZ", status: "REVERSED" }] })];
  assert.equal(findDuplicateReference(loans, "abc123")?.repayment.id, "R1");
  assert.equal(findDuplicateReference(loans, "xyz"), null);
  assert.equal(findDuplicateReference(loans, ""), null);
});
