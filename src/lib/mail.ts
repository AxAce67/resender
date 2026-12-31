import type { Mailbox } from "./mailboxes";
import type { QueryClient } from "@tanstack/react-query";
import type { SearchFilters } from "./search";
import { Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";
import { sealFile, createFileKey } from "../../functions/src/seal";
import { deleteDraft, newDraftId, saveDraft } from "./drafts";
import { rememberFile } from "./files";
import { parseAddress } from "./format";
import { applyBatches, finishDeletion } from "./mail-batches";
import { type StoredMail, changeStored, readStored, removeStored, startMailStore, toSearchable } from "./mail-store";
import { getOwner, openAttachment, openEmail, openSummary } from "./open-rows";
import { collectPages } from "./row-pages";
import { databaseId } from "./place";

export type EmailSummary = Models.Row & {
  thread_id: string;
  from_address: string;
  to_addresses: string[];
  subject: string | null;
  snippet: string | null;
  folder: string;
  is_read: boolean;
  is_starred: boolean;
  has_attachments: boolean;
  date: string;
  sorted_at: string;
  snoozed_until: string | null;
  scheduled_at: string | null;
  labels: string[] | null;
  mailboxes: string[] | null;
  delivery: "delivered" | "delayed" | "failed" | null;
  /** Encrypted for a key that this browser can't open */
  isLocked?: boolean;
};

export type Email = EmailSummary & {
  user_id: string;
  message_id: string | null;
  in_reply_to: string | null;
  references?: string[] | null;
  /** Missing from emails that came from a file */
  resend_id?: string | null;
  cc_addresses: string[];
  bcc_addresses: string[] | null;
  reply_to: string[] | null;
  delivered_to: string[] | null;
  text_body: string | null;
  html_body: string | null;
  auth_result: string | null;
  spam_reason: string | null;
  unsubscribe: string | null;
};

export type Attachment = Models.Row & {
  email_id: string;
  file_id: string | null;
  filename: string;
  mime_type: string;
  size: number;
  content_id: string | null;
};

export type EmailChanges = Partial<Pick<Email, "is_read" | "is_starred" | "folder" | "snoozed_until">>;

export type ResendConfig = {
  domains: string[];
  mailboxes: Mailbox[];
  hasApiKey: boolean;
  hasWebhookSecret: boolean;
  webhookUrl: string;
};

const summaryColumns = [
  "$id",
  "thread_id",
  "from_address",
  "to_addresses",
  "subject",
  "snippet",
  "folder",
  "is_read",
  "is_starred",
  "has_attachments",
  "date",
  "sorted_at",
  "snoozed_until",
  "scheduled_at",
  "labels",
  "mailboxes",
  "delivery",
  "sealed_key",
  "key_id",
  "sealed_head"
];

const inMailbox = (mailboxId: string) => (mailboxId ? [Query.contains("mailboxes", [mailboxId])] : []);

const newestFirst = [Query.orderDesc("sorted_at")];
// The next one to return comes first
const nextFirst = [Query.orderAsc("snoozed_until"), Query.orderDesc("sorted_at")];

async function listSummaries(userId: string, queries: string[], limit: number, order = newestFirst) {
  const { rows } = await db.listRows<EmailSummary>({
    databaseId,
    tableId: "emails",
    queries: [Query.equal("user_id", userId), ...queries, Query.select(summaryColumns), ...order, Query.limit(limit)],
    total: false
  });
  return Promise.all(rows.map(openSummary));
}

/** Subjects are encrypted, so look at the newest ones here */
export async function hasReceived(userId: string, subject: string) {
  const mails = await listSummaries(userId, [Query.notEqual("folder", "sent")], 20);
  return mails.some((mail) => mail.subject === subject);
}

export function listFolder(userId: string, folder: string, mailboxId: string, limit: number) {
  const order = folder === "snoozed" ? nextFirst : newestFirst;
  return listSummaries(userId, [Query.equal("folder", folder), ...inMailbox(mailboxId)], limit, order);
}

export function listStarred(userId: string, mailboxId: string, limit: number) {
  return listSummaries(
    userId,
    [
      Query.equal("is_starred", true),
      Query.notEqual("folder", "trash"),
      Query.notEqual("folder", "spam"),
      ...inMailbox(mailboxId)
    ],
    limit
  );
}

export function listLabeled(userId: string, labelId: string, mailboxId: string, limit: number) {
  return listSummaries(
    userId,
    [
      Query.contains("labels", [labelId]),
      Query.notEqual("folder", "trash"),
      Query.notEqual("folder", "spam"),
      ...inMailbox(mailboxId)
    ],
    limit
  );
}

// Mail updates replace objects, so old normalized fields expire with their mail.
const searchFields = new WeakMap<StoredMail, { sender: string; people: string; head: string }>();

function fieldsFor(mail: StoredMail) {
  const known = searchFields.get(mail);
  if (known) return known;
  const fields = {
    sender: toSearchable(mail.from_address),
    people: toSearchable(mail.recipients ?? [mail.to_addresses, mail.cc_addresses].flat().join(", ")),
    head: toSearchable(`${mail.subject ?? ""}\n${mail.snippet ?? ""}`)
  };
  searchFields.set(mail, fields);
  return fields;
}

/** Looks through the mail in this browser, because the server can't read it */
export async function searchEmails(
  userId: string,
  filters: SearchFilters,
  keepThreadId: string | null,
  limit: number
): Promise<EmailSummary[]> {
  void startMailStore(userId).catch(() => undefined);
  const { hasFile, isUnread, mailboxId } = filters;
  const words = toSearchable(filters.text).split(/\s+/).filter(Boolean).slice(0, 8);
  const [from, to] = [filters.from, filters.to].map(toSearchable);
  const after = filters.after && new Date(`${filters.after}T00:00`).getTime();
  const before = filters.before && new Date(`${filters.before}T00:00`);
  if (before) before.setDate(before.getDate() + 1);

  const found = (await readStored()).filter((mail) => {
    if (mail.folder === "spam" || mail.isLocked) return false;
    if (hasFile && !mail.has_attachments) return false;
    if (isUnread && mail.is_read && mail.thread_id !== keepThreadId) return false;
    if (mailboxId && !mail.mailboxes?.includes(mailboxId)) return false;
    if (after && Date.parse(mail.date) < after) return false;
    if (before && Date.parse(mail.date) >= before.getTime()) return false;
    if (!words.length && !from && !to) return true;
    const { sender, people, head } = fieldsFor(mail);
    if (!sender.includes(from) || !people.includes(to)) return false;
    return words.every((word) =>
      head.includes(word) || sender.includes(word) || people.includes(word) || mail.words.includes(word)
    );
  });
  return found
    .sort((a, b) => Date.parse(b.sorted_at) - Date.parse(a.sorted_at))
    .slice(0, limit) as unknown as EmailSummary[];
}

export async function listRecentPeople(userId: string) {
  const [sent, received] = await Promise.all([
    listSummaries(userId, [Query.equal("folder", "sent")], 200),
    listSummaries(userId, [Query.equal("folder", ["inbox", "archive", "snoozed"])], 300)
  ]);
  const contacts = new Map<string, { name: string; address: string }>();
  for (const value of [...sent.flatMap((mail) => mail.to_addresses), ...received.map((mail) => mail.from_address)]) {
    const { name, address } = parseAddress(value);
    const key = address.toLowerCase();
    const known = contacts.get(key);
    if (!known) contacts.set(key, { name: name === address ? key : name, address: key });
    else if (known.name === key && name !== address) known.name = name;
  }
  return [...contacts.values()];
}

export async function getEmail(id: string) {
  return openEmail(await db.getRow<Email>({ databaseId, tableId: "emails", rowId: id }));
}

export async function listThread(userId: string, threadId: string) {
  const { rows } = await db.listRows<Email>({
    databaseId,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("thread_id", threadId),
      Query.orderDesc("date"),
      Query.limit(100)
    ],
    total: false
  });
  return Promise.all(rows.reverse().map(openEmail));
}

export async function listAttachments(emailIds: string[]) {
  if (!emailIds.length) return [];
  const rows = await collectPages(500, (limit, cursor) =>
    db.listRows<Attachment>({
      databaseId,
      tableId: "attachments",
      queries: [Query.equal("email_id", emailIds), Query.limit(limit), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      total: false
    })
  );
  return Promise.all(rows.map(openAttachment));
}

export async function countSidebar(userId: string) {
  const list = (tableId: string, queries: string[]) =>
    db.listRows<Pick<EmailSummary, "mailboxes"> & Models.Row>({
      databaseId,
      tableId,
      queries: [Query.equal("user_id", userId), ...queries]
    });
  const [unread, drafts, failed] = await Promise.all([
    collectPages(500, (limit, cursor) =>
      list("emails", [
        Query.equal("folder", "inbox"),
        Query.equal("is_read", false),
        Query.select(["$id", "mailboxes"]),
        Query.limit(limit),
        ...(cursor ? [Query.cursorAfter(cursor)] : [])
      ])
    ),
    list("drafts", [Query.select(["$id"]), Query.limit(1)]),
    list("emails", [
      Query.equal("folder", "sent"),
      Query.equal("is_read", false),
      Query.select(["$id"]),
      Query.limit(1)
    ])
  ]);
  const byMailbox: Record<string, number> = {};
  for (const id of unread.flatMap(({ mailboxes }) => mailboxes ?? [])) byMailbox[id] = (byMailbox[id] ?? 0) + 1;
  return { unreadInbox: unread.length, drafts: drafts.total, failed: failed.total, byMailbox };
}

export function updateEmails(ids: string[], changes: EmailChanges) {
  return applyBatches(
    ids,
    (batch) => callApi("PATCH", "/emails", { ids: batch, changes }),
    (batch) => changeStored(batch, () => changes)
  );
}

export function refreshMails(queryClient: QueryClient) {
  for (const key of ["emails", "thread", "sidebar-counts"]) void queryClient.invalidateQueries({ queryKey: [key] });
}

/** After deleting forever, which is what frees up storage */
export function refreshAfterDeleting(queryClient: QueryClient) {
  refreshMails(queryClient);
  void queryClient.invalidateQueries({ queryKey: ["usage"] });
}

const deleteSelection = (selection: { ids: string[] } | { folder: "trash" | "spam" }) =>
  finishDeletion(() => callApi<{ isDone: boolean }>("POST", "/emails/delete", selection));

export function deleteForever(ids: string[]) {
  return applyBatches(
    ids,
    (batch) => deleteSelection({ ids: batch }),
    (batch) => {
      const deleted = new Set(batch);
      removeStored((mail) => deleted.has(mail.$id) && (mail.folder === "trash" || mail.folder === "spam"));
    }
  );
}

export async function emptyFolder(folder: "trash" | "spam") {
  await deleteSelection({ folder });
  removeStored((mail) => mail.folder === folder);
}

export function labelEmails(ids: string[], id: string, on: boolean) {
  return applyBatches(
    ids,
    (batch) => callApi("PATCH", "/emails", { ids: batch, changes: { label: { id, on } } }),
    (batch) => changeStored(batch, ({ labels }) => {
      const others = (labels ?? []).filter((label) => label !== id);
      return { labels: on ? [...others, id] : others };
    })
  );
}

const UPLOAD_PIECE = 5 * 1024 * 1024;

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error!);
    reader.readAsDataURL(blob);
  });

/** Encrypts the file first. Its key is kept with the draft or the email that uses it */
export async function uploadAttachment(file: File) {
  let id: string | undefined;
  const key = createFileKey();
  const sealed = new Blob([await sealFile(key, new Uint8Array(await file.arrayBuffer()))]);
  const { size } = sealed;
  for (let index = 0; ; index++) {
    const start = index * UPLOAD_PIECE;
    const data = await toBase64(sealed.slice(start, start + UPLOAD_PIECE));
    const result = await callApi<{ id: string; isDone: boolean }>("POST", "/files", {
      id,
      size,
      index,
      data
    });
    if (result.isDone) {
      rememberFile(result.id, { key, type: file.type });
      return result.id;
    }
    id = result.id;
  }
}

export const pendingSchedule = (mail: EmailSummary) =>
  mail.scheduled_at && Date.parse(mail.scheduled_at) > Date.now() ? mail.scheduled_at : null;

/** Makes a draft first, so that the text is never lost */
export async function cancelScheduled(id: string) {
  const email = await getEmail(id);
  const parent = email.in_reply_to ? await findByMessageId(email.in_reply_to) : null;
  const draftId = newDraftId();
  await saveDraft(draftId, {
    kind: parent ? "reply" : "new",
    replyToId: parent?.$id ?? null,
    to: email.to_addresses.join(", "),
    cc: email.cc_addresses.join(", "),
    bcc: (email.bcc_addresses ?? []).join(", "),
    subject: email.subject ?? "",
    body: email.text_body ?? "",
    bodyHtml: email.html_body ?? "",
    scheduledAt: "",
    mailboxId: email.mailboxes?.[0] ?? "",
    fromLocal: parseAddress(email.from_address).address.split("@")[0],
    attachments: []
  });
  try {
    await callApi("POST", "/cancel", { id });
  } catch (error) {
    await deleteDraft(draftId).catch(() => undefined);
    throw error;
  }
  return { draftId };
}

async function findByMessageId(messageId: string) {
  const { rows } = await db.listRows({
    databaseId,
    tableId: "emails",
    queries: [
      Query.equal("user_id", getOwner()),
      Query.equal("message_id", messageId),
      Query.select(["$id"]),
      Query.limit(1)
    ],
    total: false
  });
  return rows[0] ?? null;
}

export const getUsage = () => callApi<{ used: number; limit: number }>("GET", "/usage");

export const getConfig = () => callApi<ResendConfig>("GET", "/config");
