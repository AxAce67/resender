import { useSyncExternalStore } from "react";

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: string }> };

let prompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallPrompt | null) => {
  prompt = next;
  listeners.forEach((listener) => listener());
};

export function watchInstall() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    set(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => set(null));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useInstall() {
  const current = useSyncExternalStore(subscribe, () => prompt);
  if (!current) return null;
  return () => {
    void current.prompt();
    set(null);
  };
}

export const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches;
