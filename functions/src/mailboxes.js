// Inboxes. Stored together in the settings row; the first one is the default inbox.
import { Query } from "node-appwrite";
import { DB, HttpError, bareAddress, getRowOrNull, stableId } from "./lib.js";

const MAX_MAILBOXES = 30;
const MAX_DOMAINS = 10;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const LOCAL_PART = /^(?=.{1,64}$)[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*$/i;

const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

export const readMailboxes = (row) => JSON.parse(row?.mailboxes || "[]");

export function publicConfig(row, userId) {
  return {
    domains: row?.domains ?? [],
    mailboxes: readMailboxes(row),
    hasApiKey: Boolean(row?.api_key),
    hasWebhookSecret: Boolean(row?.webhook_secret),
    webhookUrl: `${process.env.WEBHOOK_URL}?uid=${userId}`
  };
}

export function localPart(value) {
  const local = trimmed(value);
  if (local && !LOCAL_PART.test(local)) throw new HttpError(400, "badLocalPart");
  return local;
}

export function addDomain(domains, domain) {
  if (!DOMAIN.test(domain)) throw new HttpError(400, "badDomain");
  const next = [...new Set([...domains, domain])];
  if (next.length > MAX_DOMAINS) throw new HttpError(400, "tooManyDomains", MAX_DOMAINS);
  return next;
}

export function requireRoom(mailboxes) {
  if (mailboxes.length >= MAX_MAILBOXES) throw new HttpError(400, "tooManyMailboxes", MAX_MAILBOXES);
}

export function newMailbox(userId, domain, local = "", name = "") {
  return {
    // Derive the ID from the address, so recreating an inbox brings back the mail it had
    id: stableId(userId, "mailbox", local, domain).slice(0, 16),
    name: name || (local ? `${local}@${domain}` : domain).slice(0, 40),
    domain,
    local,
    senderLocal: "",
    senderName: "",
    signature: ""
  };
}

function findMailbox(mailboxes, value) {
  const [, local, domain] = bareAddress(value).match(/^(.*)@([^@]+)$/) ?? [];
  if (!domain) return null;
  const inDomain = mailboxes.filter((mailbox) => mailbox.domain === domain);
  return (
    inDomain.find((mailbox) => mailbox.local === local) ??
    inDomain.find((mailbox) => mailbox.local && mailbox.local === local.split("+")[0]) ??
    inDomain.find((mailbox) => !mailbox.local) ??
    null
  );
}

export const mailboxIds = (mailboxes, addresses) => [
  ...new Set(addresses.map((address) => findMailbox(mailboxes, address)?.id).filter(Boolean))
];

export function saveMailboxes(db, userId, mailboxes, data = {}) {
  return db.updateRow({
    databaseId: DB,
    tableId: "resend_configs",
    rowId: userId,
    data: { ...data, mailboxes: JSON.stringify(mailboxes) }
  });
}

export function storeConfig(db, userId, current, { mailboxes, ...data }) {
  const target = {
    databaseId: DB,
    tableId: "resend_configs",
    rowId: userId,
    data: { ...data, mailboxes: JSON.stringify(mailboxes), key_version: 1 }
  };
  return current ? db.updateRow(target) : db.createRow({ ...target, permissions: [] });
}

async function requireRow(db, userId) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (!row?.api_key) throw new HttpError(400, "addKeyFirst");
  return row;
}

export async function saveMailbox({ db, userId, body }) {
  const row = await requireRow(db, userId);
  const mailboxes = readMailboxes(row);
  const current = body.id ? mailboxes.find(({ id }) => id === body.id) : null;
  if (body.id && !current) throw new HttpError(404, "mailboxNotFound");

  const name = trimmed(body.name);
  const senderName = trimmed(body.senderName);
  const signature = typeof body.signature === "string" ? body.signature.trimEnd() : "";
  if (!name || name.length > 40) throw new HttpError(400, "badMailboxName");
  // Characters that separate parts of a From header could make it look like another address
  if (senderName.length > 78 || /[<>:;,"@\\\p{Cc}]/u.test(senderName)) {
    throw new HttpError(400, "badSenderName");
  }
  if (signature.length > 2000) throw new HttpError(400, "signatureTooLong");
  if (mailboxes.some((mailbox) => mailbox.id !== body.id && mailbox.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(400, "mailboxNameTaken");
  }

  let base = current;
  if (!base) {
    const domain = trimmed(body.domain).toLowerCase();
    const local = localPart(body.local).toLowerCase();
    if (!(row.domains ?? []).includes(domain)) throw new HttpError(400, "addDomainInSettings");
    base = newMailbox(userId, domain, local);
    if (mailboxes.some(({ id }) => id === base.id)) throw new HttpError(400, "addressTaken");
    requireRoom(mailboxes);
  }
  const saved = { ...base, name, senderName, signature, senderLocal: base.local ? "" : localPart(body.senderLocal) };
  const others = mailboxes.filter(({ id }) => id !== saved.id);
  let next = [...others, saved];
  if (body.isDefault) next = [saved, ...others];
  else if (current) next = mailboxes.map((mailbox) => (mailbox.id === saved.id ? saved : mailbox));
  return publicConfig(await saveMailboxes(db, userId, next), userId);
}

export async function deleteMailbox({ db, userId, body }) {
  const row = await requireRow(db, userId);
  const mailboxes = readMailboxes(row);
  const next = mailboxes.filter(({ id }) => id !== body.id);
  if (next.length === mailboxes.length) throw new HttpError(404, "mailboxNotFound");
  if (!next.length) throw new HttpError(400, "lastMailbox");
  return publicConfig(await saveMailboxes(db, userId, next), userId);
}

export async function assignMailboxes({ db, userId, body }) {
  const cursor = typeof body.cursor === "string" && /^\w{1,36}$/.test(body.cursor) ? body.cursor : null;
  const mailboxes = readMailboxes(await requireRow(db, userId));
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.select([
        "$id",
        "resend_id",
        "folder",
        "from_address",
        "to_addresses",
        "cc_addresses",
        "bcc_addresses",
        "delivered_to",
        "mailboxes"
      ]),
      Query.orderAsc("$id"),
      ...(cursor ? [Query.greaterThan("$id", cursor)] : []),
      Query.limit(100)
    ]
  });
  const changed = rows.flatMap((row) => {
    // Only the folder tells for imported emails
    const isSent = row.resend_id ? row.$id === stableId(userId, "sent", row.resend_id) : row.folder === "sent";
    const ids = mailboxIds(
      mailboxes,
      isSent
        ? [row.from_address]
        : [row.delivered_to, row.to_addresses, row.cc_addresses, row.bcc_addresses].flatMap((list) => list ?? [])
    );
    return ids.join() === (row.mailboxes ?? []).join() ? [] : [{ rowId: row.$id, data: { mailboxes: ids } }];
  });
  for (let i = 0; i < changed.length; i += 10) {
    await Promise.all(
      changed.slice(i, i + 10).map((change) => db.updateRow({ databaseId: DB, tableId: "emails", ...change }))
    );
  }
  return { cursor: rows.length === 100 ? rows.at(-1).$id : null, changed: changed.length };
}
