import { ID, Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";
import { databaseId } from "./place";

export type DraftKind = "new" | "reply" | "replyAll" | "forward";

export type DraftAttachment = {
  fileId: string;
  filename: string;
  size: number;
  /** Files uploaded for this draft. Attachments carried over by forwarding belong to the original email and must not be deleted */
  isOwn: boolean;
  isInline?: boolean;
};

export type Draft = {
  kind: DraftKind;
  replyToId: string | null;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  bodyHtml: string;
  scheduledAt: string;
  mailboxId: string;
  fromLocal: string;
  attachments: DraftAttachment[];
  isUnsaved?: boolean;
};

type DraftRow = Models.Row & {
  user_id: string;
  kind: DraftKind;
  reply_to_id: string | null;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  body_html: string | null;
  scheduled_at: string;
  mailbox_id: string | null;
  from_local: string | null;
  attachments: string;
};

export type SavedDraft = Draft & { id: string; updatedAt: string };

const table = { databaseId, tableId: "drafts" };

export const newDraftId = () => ID.unique();

const fromRow = (row: DraftRow): SavedDraft => ({
  id: row.$id,
  updatedAt: row.$updatedAt,
  kind: row.kind ?? "new",
  replyToId: row.reply_to_id,
  to: row.to ?? "",
  cc: row.cc ?? "",
  bcc: row.bcc ?? "",
  subject: row.subject ?? "",
  body: row.body ?? "",
  bodyHtml: row.body_html ?? "",
  scheduledAt: row.scheduled_at ?? "",
  mailboxId: row.mailbox_id ?? "",
  fromLocal: row.from_local ?? "",
  attachments: JSON.parse(row.attachments || "[]") as DraftAttachment[]
});

export async function listDrafts(userId: string) {
  const { rows } = await db.listRows<DraftRow>({
    ...table,
    queries: [Query.equal("user_id", userId), Query.orderDesc("$updatedAt"), Query.limit(200)],
    total: false
  });
  return rows.map(fromRow);
}

export async function getDraft(id: string) {
  const { rows } = await db.listRows<DraftRow>({
    ...table,
    queries: [Query.equal("$id", id), Query.limit(1)],
    total: false
  });
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function saveDraft(id: string, draft: Draft) {
  await callApi("PUT", "/drafts", {
    id,
    kind: draft.kind,
    reply_to_id: draft.replyToId,
    to: draft.to,
    cc: draft.cc,
    bcc: draft.bcc,
    subject: draft.subject,
    body: draft.body,
    body_html: draft.bodyHtml,
    scheduled_at: draft.scheduledAt,
    mailbox_id: draft.mailboxId,
    from_local: draft.fromLocal,
    attachments: draft.attachments
  });
}

const unsaved = new Map<string, Draft>();

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();

function updateLeaveWarning() {
  if (unsaved.size) window.addEventListener("beforeunload", warnBeforeLeaving);
  else window.removeEventListener("beforeunload", warnBeforeLeaving);
}

export function forgetUnsavedDrafts() {
  unsaved.clear();
  updateLeaveWarning();
}

export function takeUnsavedDraft(id: string) {
  const draft = unsaved.get(id);
  unsaved.delete(id);
  updateLeaveWarning();
  return draft;
}

/** Keeps the content in memory until it is saved. Returns false if every attempt failed */
export async function saveAfterLeaving(id: string, draft: Draft, firstTry: Promise<boolean>) {
  unsaved.set(id, draft);
  updateLeaveWarning();
  const isWaiting = () => unsaved.get(id) === draft;
  let isSaved = await firstTry;
  for (const delay of [1000, 4000]) {
    if (isSaved || !isWaiting()) break;
    await new Promise((resolve) => window.setTimeout(resolve, delay));
    if (!isWaiting()) break;
    isSaved = await saveDraft(id, draft).then(
      () => true,
      () => false
    );
  }
  if (!isWaiting()) return true;
  if (isSaved) takeUnsavedDraft(id);
  return isSaved;
}

export const deleteDraft = (id: string) => callApi("POST", "/drafts/delete", { id });

/** Not worth an error message: whatever stays is removed by the daily cleanup */
export async function deleteOwnFiles(attachments: DraftAttachment[]) {
  const ids = attachments.filter((item) => item.isOwn).map(({ fileId }) => fileId);
  if (ids.length) await callApi("POST", "/files/delete", { ids }).catch(() => undefined);
}
