import test from "node:test";
import assert from "node:assert/strict";
import { historyAction, HOME } from "./navigation.js";

const loans = { ...HOME, tab: "loans" };
const loanOpen = { ...loans, loan: "L1" };

test("moving to a new screen adds a history step", () => {
  assert.equal(historyAction({ screen: HOME, prev: null }, loans), "push");
  assert.equal(historyAction({ screen: loans, prev: HOME }, loanOpen), "push");
});

test("closing a panel goes back instead of adding a step", () => {
  assert.equal(historyAction({ screen: loanOpen, prev: loans }, loans), "back");
});

test("cancelling a form goes back to the screen under it", () => {
  const formOpen = { ...HOME, form: "loan" };
  assert.equal(historyAction({ screen: formOpen, prev: HOME }, HOME), "back");
});

test("saving a form replaces it, so Back never reopens a finished form", () => {
  const formOpen = { ...HOME, form: "loan" };
  assert.equal(historyAction({ screen: formOpen, prev: HOME }, loanOpen), "replace");
});

test("no change records nothing", () => {
  assert.equal(historyAction({ screen: loans, prev: HOME }, { ...loans }), "none");
});
