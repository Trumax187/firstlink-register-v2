import { useEffect, useState } from "react";

// Installable-app support: registers the service worker (offline start-up)
// and exposes the browser's "install" prompt to the app.
let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach(fn => fn());

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function setUpInstall() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || local)) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
  window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); deferredPrompt = event; notify(); });
  window.addEventListener("appinstalled", () => { deferredPrompt = null; notify(); });
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => { const fn = () => force(n => n + 1); listeners.add(fn); return () => listeners.delete(fn); }, []);
  return {
    installed: isStandalone(),
    canPrompt: Boolean(deferredPrompt),
    ios: isIos(),
    install: async () => {
      if (!deferredPrompt) return false;
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => null);
      deferredPrompt = null; notify();
      return choice?.outcome === "accepted";
    }
  };
}
