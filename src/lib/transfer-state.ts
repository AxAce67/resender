// The state of an import or export. Kept apart from the work itself, which only the settings page loads.
import { useSyncExternalStore } from "react";
import { toErrorMessage } from "./appwrite";

export type Transfer = {
  kind: "import" | "export";
  isRunning: boolean;
  /** From 0 to 1 */
  progress: number;
  /** Emails that were added or written */
  done: number;
  /** Duplicate or draft on import, locked mail on export */
  skipped: number;
  /** Emails that couldn't be read, or files that couldn't be fetched */
  failed: number;
  error: string | null;
  isCanceled: boolean;
};

let state: Transfer | null = null;
let stop: AbortController | null = null;
const listeners = new Set<() => void>();

export const updateTransfer = (changes: Partial<Transfer>) => {
  if (!state) return;
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
};

export const useTransfer = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );

export const getTransfer = () => state!;
export const stopTransfer = () => stop?.abort();

/** When someone else signs in, the rest of an import must not end up in their mail */
export function forgetTransfer() {
  stopTransfer();
  window.removeEventListener("beforeunload", warnBeforeLeaving);
  state = null;
  listeners.forEach((listener) => listener());
}

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();

export async function startTransfer(kind: Transfer["kind"], work: (signal: AbortSignal) => Promise<void>) {
  if (state?.isRunning) return;
  stop = new AbortController();
  const { signal } = stop;
  state = { kind, isRunning: true, progress: 0, done: 0, skipped: 0, failed: 0, error: null, isCanceled: false };
  updateTransfer({});
  window.addEventListener("beforeunload", warnBeforeLeaving);
  try {
    await work(signal);
  } catch (error) {
    if (!signal.aborted) updateTransfer({ error: toErrorMessage(error) });
  } finally {
    if (stop.signal === signal) {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      updateTransfer({ isRunning: false, isCanceled: signal.aborted });
    }
  }
}
