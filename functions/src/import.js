// Saves emails read from a file of another service. The browser takes the file apart and uploads attachments first.
import {
  DB,
  HttpError,
  bareAddress,
  createOnce,
  findByMessageIds,
  getRowOrNull,
  htmlToText,
  makeSnippet,
  readOnly,
  stableId
} from "./lib.js";
import { mailboxIds, readMailboxes } from "./mailboxes.js";
import { listOwn } from "./rules.js";
import { byteSize, withSpace } from "./usage.js";

const FOLDERS = ["inbox", "archive", "sent", "trash", "spam"];
const MAX_EMAILS = 20;
const MAX_FILES = 100;
const MAX_BODY = 4 * 1024 * 1024;
const MAX_LINE = 16_000;
const MAX_SEARCH = 100_000;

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

async function readFiles(db, userId, list) {
  if (!Array.isArray(list ?? []) || list?.length > MAX_FILES) throw new HttpError(400, "badAttachments");
  return Promise.all(
    (list ?? []).map(async (file) => {
      const claim = file.fileId ? await getRowOrNull(db, "uploads", String(file.fileId)) : null;
      // This writes with server privileges, so check here that the file belongs to the user
      if (file.fileId && claim?.user_id !== userId) throw new HttpError(400, "attachmentNotFound");
      return {
        file_id: claim?.$id ?? null,
        filename: text(file.filename, 200) || "attachment",
        mime_type: text(file.type, 255) || "application/octet-stream",
        size: claim?.size ?? (Number.isInteger(file.size) && file.size > 0 ? Math.min(file.size, 2 ** 31) : 0),
        content_id: text(file.contentId, 255) || null
      };
    })
  );
}

async function save({ db, userId, mailboxes, labelIds }, email) {
  const id = messageId(email.messageId);
  const from = addresses([email.from])[0] ?? "(不明)";
  const [to, cc, bcc, replyTo] = [email.to, email.cc, email.bcc, email.replyTo].map(addresses);
  const subject = text(email.subject, MAX_LINE);
  const body = text(email.text, MAX_BODY);
  const html = text(email.html, MAX_BODY);
  const date = dateOf(email.date);
  // Importing the same file again must not create a second copy
  const rowId = stableId(userId, "imported", id ?? [from, to, subject, date, body.slice(0, 1000)]);
  const existing = id ? await findByMessageIds(db, userId, [id]) : await getRowOrNull(db, "emails", rowId);
  if (existing) return false;

  const inReplyTo = messageId(email.inReplyTo);
  const references = (Array.isArray(email.references) ? email.references : []).map(messageId).filter(Boolean);
  const candidates = [...new Set([inReplyTo, ...references.toReversed()].filter(Boolean))].slice(0, 50);
  const parent = candidates.length ? await findByMessageIds(db, userId, candidates) : null;
  // Emails of a conversation come in any order, so without a parent they meet under the ID of the first one
  const root = references[0] ?? inReplyTo ?? id;
  const threadId = parent?.thread_id ?? (root ? stableId(userId, "imported-thread", root) : rowId);

  const files = await readFiles(db, userId, email.files);
  const folder = FOLDERS.includes(email.folder) ? email.folder : "archive";
  const searchText = body || !html ? null : htmlToText(html).replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH);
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
        subject,
        snippet: makeSnippet(body, html),
        text_body: body || null,
        html_body: html || null,
        search_text: searchText,
        size: byteSize(body, html, searchText),
        folder,
        is_read: email.isRead !== false,
        is_starred: email.isStarred === true,
        labels: (Array.isArray(email.labels) ? email.labels : []).filter((label) => labelIds.has(label)),
        has_attachments: files.some((file) => !file.content_id),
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
  const [config, labels] = await Promise.all([
    getRowOrNull(db, "resend_configs", userId),
    listOwn(db, "labels", userId)
  ]);
  const context = {
    db,
    userId,
    mailboxes: readMailboxes(config),
    labelIds: new Set(labels.map(({ $id }) => $id))
  };
  const size = byteSize(...emails.flatMap(({ text, html }) => [text, html].map((value) => String(value ?? ""))));
  const added = await withSpace(db, userId, size, async () => {
    const results = [];
    // One by one, because an email may answer the one before it
    for (const email of emails) results.push(await save(context, email));
    return results;
  });
  return { added };
}
