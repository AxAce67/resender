import { callApi, toErrorMessage } from "./appwrite";
import { deleteDraft } from "./drafts";
import { notify } from "./notify";
import { t } from "./i18n";

const HOLD_MS = 6000;

type OutgoingMail = {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html?: string;
  mailboxId: string;
  fromLocal: string;
  replyToId: string | null;
  files: Array<{ id: string; name: string; type: string; key: string | null; isInline: boolean }>;
  scheduledAt?: string;
};

type Pending = { mail: OutgoingMail; timer: number; reopen: () => void; onChange: () => void };

const pending = new Map<string, Pending>();
const sending = new Map<string, Promise<void>>();

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault();
}

function updateLeaveWarning() {
  if (hasUnsentMail()) window.addEventListener("beforeunload", warnBeforeLeaving);
  else window.removeEventListener("beforeunload", warnBeforeLeaving);
}

/** The same draft with the same content gets the same ID, so Resend can prevent a duplicate send */
async function requestIdFor(draftId: string, mail: OutgoingMail) {
  const bytes = new TextEncoder().encode(JSON.stringify([draftId, mail]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function deliver(draftId: string, { mail, reopen, onChange }: Pending) {
  try {
    const { saved } = await callApi<{ saved: boolean }>("POST", "/send", {
      ...mail,
      requestId: await requestIdFor(draftId, mail)
    });
    notify(!saved ? t.outbox.sentNotSaved : mail.scheduledAt ? t.outbox.scheduled : t.outbox.sent);
  } catch (error) {
    notify(t.outbox.failed(toErrorMessage(error)), { label: t.outbox.openDraft, run: reopen });
    return;
  }
  // The email is already sent. Failing to delete the draft does not count as a failed send
  await deleteDraft(draftId).catch(() => undefined);
  onChange();
}

function start(draftId: string) {
  const item = pending.get(draftId);
  if (!item) return;
  window.clearTimeout(item.timer);
  pending.delete(draftId);
  sending.set(
    draftId,
    deliver(draftId, item).finally(() => {
      sending.delete(draftId);
      updateLeaveWarning();
    })
  );
}

export function queueSend(draftId: string, item: Omit<Pending, "timer">) {
  pending.set(draftId, { ...item, timer: window.setTimeout(() => start(draftId), HOLD_MS) });
  updateLeaveWarning();
  notify(
    item.mail.scheduledAt ? t.outbox.scheduling : t.outbox.sending,
    {
      label: t.outbox.undo,
      run: () => {
        if (cancelSend(draftId)) item.reopen();
      }
    },
    HOLD_MS
  );
}

export function cancelSend(draftId: string) {
  const item = pending.get(draftId);
  if (!item) return false;
  window.clearTimeout(item.timer);
  pending.delete(draftId);
  updateLeaveWarning();
  return true;
}

export const hasUnsentMail = () => pending.size + sending.size > 0;

export const isSending = (draftId: string) => sending.has(draftId);

/** For a deleted account, which can no longer send */
export function discardOutbox() {
  for (const draftId of [...pending.keys()]) cancelSend(draftId);
}

export async function flushOutbox() {
  for (const draftId of [...pending.keys()]) start(draftId);
  await Promise.all(sending.values());
}
