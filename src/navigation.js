import { useEffect, useRef } from "react";

// Makes the phone's Back button (and the browser's back/forward) move through
// the app's own screens — open loan → list → previous tab — instead of
// closing the app. A "screen" is
// { tab, loan, customer, asset, photo, form }.

export const HOME = { tab: "dashboard", loan: null, customer: null, asset: null, photo: null, form: "" };

export const sameScreen = (a, b) => Boolean(a && b) &&
  a.tab === b.tab && (a.loan ?? null) === (b.loan ?? null) &&
  (a.customer ?? null) === (b.customer ?? null) &&
  (a.asset ?? null) === (b.asset ?? null) && (a.photo ?? null) === (b.photo ?? null) && (a.form || "") === (b.form || "");

// Decide how a change of screen should be recorded in browser history.
// entry = current history entry { screen, prev }.
//  - "none":    nothing changed
//  - "back":    she closed something and is returning to the previous screen
//  - "replace": she finished a form; drop the form from history so Back
//               doesn't reopen it
//  - "push":    she moved somewhere new
export function historyAction(entry, next) {
  const current = entry?.screen;
  if (sameScreen(current, next)) return "none";
  if (sameScreen(entry?.prev, next)) return "back";
  if (current?.form && !next.form) return "replace";
  return "push";
}

export function useBackButton(screen, restore) {
  const screenRef = useRef(screen);
  const popping = useRef(false);
  screenRef.current = screen;

  useEffect(() => {
    if (!history.state?.screen) history.replaceState({ screen, prev: null }, "");
    const onPop = event => {
      const target = event.state?.screen || HOME;
      // A form can't be restored with what she had typed, so land on the
      // screen underneath it instead.
      const next = { ...target, form: "" };
      if (sameScreen(next, screenRef.current)) return;
      popping.current = true;
      restore(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (popping.current) { popping.current = false; return; }
    const entry = history.state;
    const action = historyAction(entry, screen);
    if (action === "back") history.back();
    else if (action === "replace") history.replaceState({ screen, prev: entry?.prev ?? null }, "");
    else if (action === "push") history.pushState({ screen, prev: entry?.screen ?? null }, "");
  }, [screen.tab, screen.loan, screen.customer, screen.asset, screen.photo, screen.form]);
}
