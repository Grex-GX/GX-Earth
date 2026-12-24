import { useCallback, useEffect, useRef, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type PwaState = {
  isOnline: boolean;
  isStandalone: boolean;
  canInstall: boolean;
  installApp: () => Promise<boolean>;
};

export function isBeforeInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  return "prompt" in event && "userChoice" in event;
}

export function isStandaloneDisplayMode(
  matchesStandalone: boolean,
  matchesWco: boolean,
  iosStandalone: boolean,
): boolean {
  return matchesStandalone || matchesWco || iosStandalone;
}

export function shouldRegisterServiceWorker(
  isProd: boolean,
  search: string,
  hasServiceWorker: boolean,
): boolean {
  if (!hasServiceWorker) {
    return false;
  }
  return isProd || search.includes("pwa=1");
}

function readIosStandalone(): boolean {
  if ("standalone" in window.navigator) {
    const descriptor = Object.getOwnPropertyDescriptor(window.navigator, "standalone");
    return descriptor?.value === true;
  }
  return false;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined") {
    return null;
  }
  const hasServiceWorker = "serviceWorker" in window.navigator;
  if (!shouldRegisterServiceWorker(import.meta.env.PROD, window.location.search, hasServiceWorker)) {
    return null;
  }
  try {
    return await window.navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

export function usePwaState(): PwaState {
  const [isOnline, setIsOnline] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setIsOnline(window.navigator.onLine);
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const wcoQuery = window.matchMedia("(display-mode: window-controls-overlay)");
    const syncStandalone = (): void => {
      setIsStandalone(
        isStandaloneDisplayMode(standaloneQuery.matches, wcoQuery.matches, readIosStandalone()),
      );
    };
    syncStandalone();

    const handleOnline = (): void => {
      setIsOnline(true);
    };
    const handleOffline = (): void => {
      setIsOnline(false);
    };
    const handleBeforeInstall = (event: Event): void => {
      if (!isBeforeInstallPromptEvent(event)) {
        return;
      }
      event.preventDefault();
      deferredPromptRef.current = event;
      setCanInstall(true);
    };
    const handleInstalled = (): void => {
      deferredPromptRef.current = null;
      setCanInstall(false);
      setIsStandalone(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    standaloneQuery.addEventListener("change", syncStandalone);
    wcoQuery.addEventListener("change", syncStandalone);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      standaloneQuery.removeEventListener("change", syncStandalone);
      wcoQuery.removeEventListener("change", syncStandalone);
    };
  }, []);

  const installApp = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPromptRef.current;
    if (promptEvent === null) {
      return false;
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPromptRef.current = null;
      setCanInstall(false);
      return choice.outcome === "accepted";
    } catch {
      deferredPromptRef.current = null;
      setCanInstall(false);
      return false;
    }
  }, []);

  return { isOnline, isStandalone, canInstall, installApp };
}
