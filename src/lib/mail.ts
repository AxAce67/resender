import type { Mailbox } from "./mailboxes";
import type { QueryClient } from "@tanstack/react-query";
import type { SearchFilters } from "./search";
import { Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";
import { parseAddress } from "./format";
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
  "delivery"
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
  return rows;
}

export async function hasReceived(userId: string, subject: string) {
  const { rows } = await db.listRows({
    databaseId,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("subject", subject),
      Query.notEqual("folder", "sent"),
      Query.select(["$id"]),
      Query.limit(1)
    ],
    total: false
  });
  return rows.length > 0;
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

export function searchEmails(userId: string, filters: SearchFilters, keepThreadId: string | null, limit: number) {
  const { text, from, to, after, before, hasFile, isUnread, mailboxId } = filters;
  const queries = text
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((word) =>
      Query.or(
        ["subject", "from_address", "recipients", "text_body", "search_text", "snippet"].map((column) =>
          Query.contains(column, word)
        )
      )
    );
  if (from) queries.push(Query.contains("from_address", from));
  if (to) queries.push(Query.contains("recipients", to));
  if (after) queries.push(Query.greaterThanEqual("date", new Date(`${after}T00:00`).toISOString()));
  if (before) {
    const end = new Date(`${before}T00:00`);
    end.setDate(end.getDate() + 1);
    queries.push(Query.lessThan("date", end.toISOString()));
  }
  if (hasFile) queries.push(Query.equal("has_attachments", true));
  if (isUnread) {
    const unread = Query.equal("is_read", false);
    queries.push(keepThreadId ? Query.or([unread, Query.equal("thread_id", keepThreadId)]) : unread);
  }
  return listSummaries(userId, [...queries, ...inMailbox(mailboxId), Query.notEqual("folder", "spam")], limit);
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

export function getEmail(id: string) {
  return db.getRow<Email>({ databaseId, tableId: "emails", rowId: id });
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
  return rows.reverse();
}

export async function listAttachments(emailIds: string[]) {
  const { rows } = await db.listRows<Attachment>({
    databaseId,
    tableId: "attachments",
    queries: [Query.equal("email_id", emailIds), Query.limit(500)],
    total: false
  });
  return rows;
}

export async function countSidebar(userId: string) {
  const list = (tableId: string, queries: string[]) =>
    db.listRows<Pick<EmailSummary, "mailboxes"> & Models.Row>({
      databaseId,
      tableId,
      queries: [Query.equal("user_id", userId), ...queries]
    });
  const [unread, drafts, failed] = await Promise.all([
    list("emails", [
      Query.equal("folder", "inbox"),
      Query.equal("is_read", false),
      Query.select(["$id", "mailboxes"]),
      Query.limit(500)
    ]),
    list("drafts", [Query.select(["$id"]), Query.limit(1)]),
    list("emails", [
      Query.equal("folder", "sent"),
      Query.equal("is_read", false),
      Query.select(["$id"]),
      Query.limit(1)
    ])
  ]);
  const byMailbox: Record<string, number> = {};
  for (const id of unread.rows.flatMap(({ mailboxes }) => mailboxes ?? [])) byMailbox[id] = (byMailbox[id] ?? 0) + 1;
  return { unreadInbox: unread.total, drafts: drafts.total, failed: failed.total, byMailbox };
}

export async function updateEmails(ids: string[], changes: EmailChanges) {
  for (let i = 0; i < ids.length; i += 100) {
    await callApi("PATCH", "/emails", { ids: ids.slice(i, i + 100), changes });
  }
}

export function refreshMails(queryClient: QueryClient) {
  for (const key of ["emails", "thread", "sidebar-counts"]) void queryClient.invalidateQueries({ queryKey: [key] });
}

/** After deleting forever, which is what frees up storage */
export function refreshAfterDeleting(queryClient: QueryClient) {
  refreshMails(queryClient);
  void queryClient.invalidateQueries({ queryKey: ["usage"] });
}

export const deleteForever = (ids: string[]) => callApi("POST", "/emails/delete", { ids });

export async function emptyFolder(folder: "trash" | "spam") {
  for (;;) {
    const { isDone } = await callApi<{ isDone: boolean }>("POST", "/emails/delete", { folder });
    if (isDone) return;
  }
}

export async function labelEmails(ids: string[], id: string, on: boolean) {
  for (let i = 0; i < ids.length; i += 100) {
    await callApi("PATCH", "/emails", { ids: ids.slice(i, i + 100), changes: { label: { id, on } } });
  }
}

const UPLOAD_PIECE = 5 * 1024 * 1024;

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error!);
    reader.readAsDataURL(blob);
  });

export async function uploadAttachment(file: File) {
  let id: string | undefined;
  for (let index = 0; ; index++) {
    const start = index * UPLOAD_PIECE;
    const data = await toBase64(file.slice(start, start + UPLOAD_PIECE));
    const { name, type, size } = file;
    const result = await callApi<{ id: string; isDone: boolean }>("POST", "/files", {
      id,
      name,
      type,
      size,
      index,
      data
    });
    if (result.isDone) return result.id;
    id = result.id;
  }
}

export const pendingSchedule = (mail: EmailSummary) =>
  mail.scheduled_at && Date.parse(mail.scheduled_at) > Date.now() ? mail.scheduled_at : null;

export const cancelScheduled = (id: string) => callApi<{ draftId: string }>("POST", "/cancel", { id });

export const getUsage = () => callApi<{ used: number; limit: number }>("GET", "/usage");

export const getConfig = () => callApi<ResendConfig>("GET", "/config");
