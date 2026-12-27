// Saves emails read from a file of another service. The browser takes the file apart, encrypts it and uploads attachments first.
import {
  DB,
  HIDDEN_FILE,
  HttpError,
  bareAddress,
  createOnce,
  findByMessageIds,
  getRowOrNull,
  readOnly,
  stableId
} from "./lib.js";
import { requireCurrentKey, takeSealed } from "./keys.js";
import { mailboxIds, readMailboxes } from "./mailboxes.js";
import { listOwn } from "./rules.js";
import { withSpace } from "./usage.js";

const FOLDERS = ["inbox", "archive", "sent", "trash", "spam"];
const MAX_EMAILS = 20;
const MAX_FILES = 100;
const MAX_LINE = 16_000;

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");
const messageId = (value) => (/^<[^<>\s]{1,996}>$/.test(value) ? value : null);
const addresses = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((value) => typeof value === "string" && value.trim())
    .slice(0, 500)
    .map((value) => (value.length <= 512 ? value : bareAddress(value).slice(0, 512)));

function dateOf(value) {
  const time = Date.parse(value);
  const isUsable = time > 0 && time <= Date.now();
  return new Date(isUsable ? time : Date.now()).toISOString();
}

async function readFiles({ db, userId, key }, list) {
  if (!Array.isArray(list ?? []) || list?.length > MAX_FILES) throw new HttpError(400, "badAttachments");
  return Promise.all(
    (list ?? []).map(async (file) => {
      const claim = file.fileId ? await getRowOrNull(db, "uploads", String(file.fileId)) : null;
      // This writes with server privileges, so check here that the file belongs to the user
      if (file.fileId && claim?.user_id !== userId) throw new HttpError(400, "attachmentNotFound");
      return {
        file_id: claim?.$id ?? null,
        ...HIDDEN_FILE,
        ...takeSealed(file, key, ["head"]).columns,
        size: claim?.size ?? (Number.isInteger(file.size) && file.size > 0 ? Math.min(file.size, 2 ** 31) : 0)
      };
    })
  );
}

async function save(context, email) {
  const { db, userId, key, mailboxes, labelIds } = context;
  const { columns, size } = takeSealed(email, key, ["head", "words"], ["body"]);
  const id = messageId(email.messageId);
  const from = addresses([email.from])[0] ?? "(不明)";
  const [to, cc, bcc, replyTo] = [email.to, email.cc, email.bcc, email.replyTo].map(addresses);
  const date = dateOf(email.date);
  // Importing the same file again must not create a second copy. An email without an ID has a digest of its content
  if (!id && !/^[0-9a-f]{36}$/.test(email.digest)) throw new HttpError(400, "badRequest");
  const rowId = stableId(userId, "imported", id ?? email.digest);
  const existing = id ? await findByMessageIds(db, userId, [id]) : await getRowOrNull(db, "emails", rowId);
  if (existing) return false;

  const inReplyTo = messageId(email.inReplyTo);
  const references = (Array.isArray(email.references) ? email.references : []).map(messageId).filter(Boolean);
  const candidates = [...new Set([inReplyTo, ...references.toReversed()].filter(Boolean))].slice(0, 50);
  const parent = candidates.length ? await findByMessageIds(db, userId, candidates) : null;
  // Emails of a conversation come in any order, so without a parent they meet under the ID of the first one
  const root = references[0] ?? inReplyTo ?? id;
  const threadId = parent?.thread_id ?? (root ? stableId(userId, "imported-thread", root) : rowId);

  const files = await readFiles(context, email.files);
  const folder = FOLDERS.includes(email.folder) ? email.folder : "archive";
  await Promise.all(
    files.map((file, index) =>
      createOnce(() =>
        db.createRow({
          databaseId: DB,
          tableId: "attachments",
          rowId: stableId(rowId, index),
          data: { user_id: userId, email_id: rowId, ...file },
          permissions: readOnly(userId)
        })
      )
    )
  );
  await createOnce(() =>
    db.createRow({
      databaseId: DB,
      tableId: "emails",
      rowId,
      data: {
        user_id: userId,
        message_id: id,
        thread_id: threadId,
        in_reply_to: inReplyTo,
        references: references.slice(-20),
        from_address: from,
        to_addresses: to,
        cc_addresses: cc,
        bcc_addresses: bcc,
        reply_to: replyTo,
        mailboxes: mailboxIds(mailboxes, folder === "sent" ? [from] : [...to, ...cc, ...bcc]),
        recipients: [...to, ...cc].join(", ").slice(0, MAX_LINE),
        ...columns,
        size,
        folder,
        is_read: email.isRead !== false,
        is_starred: email.isStarred === true,
        labels: (Array.isArray(email.labels) ? email.labels : []).filter((label) => labelIds.has(label)),
        has_attachments: email.hasFile === true,
        date,
        sorted_at: date
      },
      permissions: readOnly(userId)
    })
  );
  return true;
}

export async function importEmails({ db, userId, body }) {
  const { emails } = body;
  if (!Array.isArray(emails) || !emails.length || emails.length > MAX_EMAILS || emails.some((email) => !email)) {
    throw new HttpError(400, "badRequest");
  }
  const [config, labels, key] = await Promise.all([
    getRowOrNull(db, "resend_configs", userId),
    listOwn(db, "labels", userId),
    requireCurrentKey(db, userId)
  ]);
  const context = {
    db,
    userId,
    key,
    mailboxes: readMailboxes(config),
    labelIds: new Set(labels.map(({ $id }) => $id))
  };
  const size = emails.reduce((sum, email) => sum + takeSealed(email, key, ["head", "words"], ["body"]).size, 0);
  const added = await withSpace(db, userId, size, async () => {
    const results = [];
    // One by one, because an email may answer the one before it
    for (const email of emails) results.push(await save(context, email));
    return results;
  });
  return { added };
}
