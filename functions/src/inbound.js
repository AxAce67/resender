// Receives Resend webhooks. Anyone can call it, so only requests with a valid signature are processed.
// Returns 5xx on failure. Resend retries, and IDs are stable, so nothing is stored twice.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ID, Query } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import {
  BUCKET,
  DB,
  HIDDEN_FILE,
  HttpError,
  MAX_FILE_BYTES,
  bareAddress,
  createOnce,
  decrypt,
  fillMessageId,
  findByMessageIds,
  getRowOrNull,
  isStatus,
  readOnly,
  resend,
  senderRowId,
  services,
  stableId
} from "./lib.js";
import { DELIVERY_EVENTS, recordDelivery } from "./deliveries.js";
import { header, senderOf } from "./headers.js";
import { sendPush } from "./push.js";
import { mailboxIds, readMailboxes } from "./mailboxes.js";
import { applyFilters, listOwn } from "./rules.js";
import { judge } from "./spam.js";
import { replyWhileAway } from "./vacation.js";
import { readUnsubscribe } from "./unsubscribe.js";
import { say } from "./i18n.js";
import { getCurrentKey } from "./keys.js";
import { makeSnippet, sealEmail, sealFileInfo, searchTextOf, sizeOf } from "./parts.js";
import { createFileKey, sealFile } from "./seal.js";
import { byteSize, deleteFile, withSpace } from "./usage.js";

const TOLERANCE_SECONDS = 5 * 60;
const MAX_HTML_CHARS = 4 * 1024 * 1024;

function verifySignature(rawBody, headers, secret, now = Date.now()) {
  const id = headers["svix-id"];
  const timestamp = headers["svix-timestamp"];
  const signatures = headers["svix-signature"];
  if (!id || !timestamp || !signatures) return false;
  if (!(Math.abs(now / 1000 - Number(timestamp)) <= TOLERANCE_SECONDS)) return false;

  const expected = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64"))
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest();
  return signatures.split(" ").some((entry) => {
    const [version, value] = entry.split(",", 2);
    const actual = Buffer.from(value ?? "", "base64");
    return version === "v1" && actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}

// Values longer than their column would make every retry fail, and the email would never arrive
const MAX_ADDRESS = 512;
const MAX_ID = 998;
const MAX_LINE = 16_000;
const messageIds = (value) => (value.match(/<[^<>\s]+>/g) ?? []).filter((id) => id.length <= MAX_ID);
const fit = (address) => (address.length <= MAX_ADDRESS ? address : bareAddress(address).slice(0, MAX_ADDRESS));
const addressList = (list) => (list ?? []).map((address) => fit(String(address)));

async function fetchJson(apiKey, path) {
  const result = await resend(apiKey, path);
  if (!result.ok) throw new Error(`Resend GET ${path.split("?")[0]} returned ${result.status}`);
  return result.data;
}

async function fillSentMessageIds(db, userId, apiKey) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("folder", ["sent", "archive", "trash"]),
      Query.isNull("message_id"),
      Query.isNotNull("resend_id"),
      Query.orderDesc("date"),
      Query.select(["$id", "resend_id"]),
      Query.limit(10)
    ]
  });
  await Promise.all(rows.map((row) => fillMessageId(db, apiKey, row)));
}

async function findThreadId(db, userId, apiKey, candidates) {
  if (!candidates.length) return null;
  let parent = await findByMessageIds(db, userId, candidates);
  if (!parent) {
    await fillSentMessageIds(db, userId, apiKey);
    parent = await findByMessageIds(db, userId, candidates);
  }
  return parent?.thread_id ?? null;
}

// Reserve and store the same number of bytes, even if the response omits Content-Length.
async function downloadAttachment(url, size) {
  const target = new URL(url);
  if (target.protocol !== "https:" || target.username || target.password) throw new Error("Invalid attachment URL");
  const response = await fetch(target.href, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !response.body) throw new Error(`Attachment download returned ${response.status}`);
  const content = Buffer.alloc(size);
  let offset = 0;
  for await (const chunk of response.body) {
    if (offset + chunk.length > size) throw new Error("Attachment exceeds declared size");
    content.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset !== size) throw new Error("Incomplete attachment");
  return content;
}

async function saveAttachment({ db, storage, key }, userId, rowId, attachment) {
  const id = stableId(rowId, attachment.id);
  if (await getRowOrNull(db, "attachments", id)) return;

  const filename = (attachment.filename || "attachment").slice(0, 200);
  const type = (attachment.content_type || "application/octet-stream").slice(0, 255);
  const contentId = attachment.content_disposition === "inline" ? attachment.content_id?.slice(0, 255) || null : null;
  const size = Number(attachment.size) || 0;
  // Keep only the name of a file over the size limit
  const canStore = size <= MAX_FILE_BYTES;
  const fileKey = key && canStore ? createFileKey() : null;
  // Each attempt stores its own file, because the same event can arrive twice at once and every attempt has another key
  const fileId = canStore ? ID.unique() : null;
  if (canStore) {
    const content = await downloadAttachment(attachment.download_url, size);
    await storage.createFile({
      bucketId: BUCKET,
      fileId,
      file: fileKey
        ? InputFile.fromBuffer(Buffer.from(await sealFile(fileKey, content)), "file")
        : InputFile.fromBuffer(content, filename),
      permissions: readOnly(userId)
    });
  }
  const info = key
    ? { ...HIDDEN_FILE, ...(await sealFileInfo(key, userId, id, { filename, type, contentId, fileKey })) }
    : { filename, mime_type: type, content_id: contentId };
  try {
    await db.createRow({
      databaseId: DB,
      tableId: "attachments",
      rowId: id,
      data: { user_id: userId, email_id: rowId, file_id: fileId, size, ...info },
      permissions: readOnly(userId)
    });
  } catch (error) {
    if (!isStatus(error, 409)) throw error;
    if (fileId) await deleteFile({ db, storage }, fileId);
  }
}

/** Someone who hasn't logged in since encryption was added has no key yet, so their mail is stored as before */
async function contentColumns(key, userId, rowId, mail) {
  if (key) {
    const sealed = await sealEmail(key, userId, rowId, mail);
    return { ...sealed, size: sizeOf(sealed) };
  }
  const { subject, text, html } = mail;
  const search = searchTextOf(text, html);
  return {
    subject,
    snippet: makeSnippet(text, html),
    text_body: text || null,
    html_body: html || null,
    search_text: search,
    size: byteSize(text, html, search)
  };
}

async function chooseFolder(db, userId, email, from) {
  const address = bareAddress(from);
  for (const target of [address, address.replace(/^.*@/, "@")]) {
    const sender = await getRowOrNull(db, "senders", senderRowId(userId, target));
    if (sender) return { folder: sender.rule === "blocked" ? "spam" : "inbox", spam_reason: null };
  }
  const { isSpam, reason } = await judge(db, userId, email, from);
  return { folder: isSpam ? "spam" : "inbox", spam_reason: reason };
}

/** For monitoring: whether this function runs and can read the database */
async function checkHealth({ db }, res, error) {
  try {
    await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [Query.select(["$id"]), Query.limit(1)],
      total: false
    });
    return res.json({ healthy: true });
  } catch (e) {
    error(`Health check: ${e.message}`);
    return res.json({ healthy: false }, 503);
  }
}

export default async ({ req, res, log, error }) => {
  if (req.method === "GET") return checkHealth(services(req), res, error);
  if (req.method !== "POST") return res.json({ error: "Method not allowed" }, 405);
  try {
    const { db, storage } = services(req);
    const userId = req.query?.uid ?? "";
    const config = await getRowOrNull(db, "resend_configs", userId);

    // Don't tell "not configured" from "bad signature", so outsiders can't find out which users exist
    if (
      !config?.webhook_secret ||
      !config.api_key ||
      !verifySignature(req.bodyText, req.headers, decrypt(config.webhook_secret, userId))
    ) {
      return res.json({ error: "Invalid signature" }, 401);
    }

    const event = JSON.parse(req.bodyText);
    if (DELIVERY_EVENTS.includes(event.type)) {
      const result = await recordDelivery(db, userId, event, error);
      return res.json(result, result.retry ? 503 : 200);
    }
    if (event.type !== "email.received" || !event.data?.email_id) return res.json({ ignored: true });

    const emailId = String(event.data.email_id);
    const rowId = stableId(userId, "received", emailId);
    if (await getRowOrNull(db, "emails", rowId)) return res.json({ duplicate: true });

    const apiKey = decrypt(config.api_key, userId);
    const path = `/emails/receiving/${encodeURIComponent(emailId)}`;
    let email = await fetchJson(apiKey, path);
    if ((email.html?.length ?? 0) > MAX_HTML_CHARS) {
      // If embedded images make the email too large, fetch it again without them
      email = await fetchJson(apiKey, `${path}?html_format=cid`);
    }

    const inReplyTo = messageIds(header(email.headers, "in-reply-to"))[0] ?? null;
    const references = messageIds(header(email.headers, "references")).slice(-20);
    const candidates = [...new Set([inReplyTo, ...references.toReversed()].filter(Boolean))];
    const from = senderOf(email);
    // Mail to oneself has the same ID as the sent copy, and belongs in its conversation
    if (config.domains?.includes(bareAddress(from).split("@")[1]))
      candidates.push(...messageIds(email.message_id ?? ""));
    const threadId = await findThreadId(db, userId, apiKey, candidates);

    let attachments = [];
    if (email.attachments?.length) {
      attachments = (await fetchJson(apiKey, `${path}/attachments?limit=100`)).data ?? [];
    }

    const authResult = email.authentication?.dmarc ?? null;
    const unsubscribe = readUnsubscribe(email.headers);
    const { folder, spam_reason } = await chooseFolder(db, userId, email, from);
    const mailboxes = mailboxIds(
      readMailboxes(config),
      [email.received_for, email.to, email.cc, email.bcc].flatMap((list) => list ?? [])
    );
    const hasFile = attachments.some((a) => a.content_disposition !== "inline");
    const sorted =
      folder === "inbox"
        ? applyFilters(await listOwn(db, "filters", userId), {
            from,
            to: email.to,
            cc: email.cc,
            subject: email.subject,
            mailboxes,
            hasFile,
            body: email.text || searchTextOf(email.text, email.html)
          })
        : { folder, is_read: false, labels: [] };
    const date = email.created_at ?? new Date().toISOString();
    const sizes = attachments.map((item) => Number(item.size));
    if (sizes.some((size) => !Number.isSafeInteger(size) || size < 0)) throw new Error("Invalid attachment size");
    const key = await getCurrentKey(db, userId);
    const content = await contentColumns(key, userId, rowId, {
      subject: (email.subject ?? "").slice(0, MAX_LINE),
      text: email.text || "",
      html: email.html || ""
    });
    const save = async () => {
      for (const attachment of attachments) await saveAttachment({ db, storage, key }, userId, rowId, attachment);
      // The account may have been deleted in the meantime
      if (!(await getRowOrNull(db, "resend_configs", userId))) return false;
      // Save the email last: if it exists, its attachments are complete.
      await createOnce(() =>
        db.createRow({
          databaseId: DB,
          tableId: "emails",
          rowId,
          data: {
            user_id: userId,
            resend_id: emailId,
            message_id: email.message_id?.length <= MAX_ID ? email.message_id || null : null,
            thread_id: threadId ?? rowId,
            in_reply_to: inReplyTo,
            references,
            from_address: fit(from),
            to_addresses: addressList(email.to),
            cc_addresses: addressList(email.cc),
            bcc_addresses: addressList(email.bcc),
            delivered_to: addressList(email.received_for),
            reply_to: addressList(email.reply_to),
            mailboxes,
            recipients: [email.to, email.cc]
              .flatMap((list) => list ?? [])
              .join(", ")
              .slice(0, MAX_LINE),
            ...content,
            ...sorted,
            auth_result: authResult,
            spam_reason,
            unsubscribe: unsubscribe && JSON.stringify(unsubscribe),
            has_attachments: hasFile,
            date,
            sorted_at: date
          },
          permissions: readOnly(userId)
        })
      );
      return true;
    };
    const total = sizes.reduce((sum, bytes) => sum + (bytes <= MAX_FILE_BYTES ? bytes : 0), content.size);
    if (!(await withSpace(db, userId, total, save))) return res.json({ ignored: true });
    log(`Saved ${rowId}`);
    if (sorted.folder === "inbox" && !sorted.is_read) {
      await sendPush(
        db,
        userId,
        (lang) => ({
          title: from.match(/^"?(.+?)"?\s*<[^<>]*>$/)?.[1] ?? from,
          body: email.subject || say(lang, "noSubject"),
          url: `/inbox?${new URLSearchParams({ open: threadId ?? rowId })}`,
          tag: rowId
        }),
        error
      );
    }
    if (folder === "inbox" && !spam_reason && sorted.folder !== "trash") {
      // The email is saved, so a failure here must not make Resend deliver it again
      await replyWhileAway({ db, userId, config, apiKey, email, from, emailId }).catch((e) =>
        error(`Automatic reply: ${e.message}`)
      );
    }
    return res.json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError && e.message === "storageFull") {
      // Resend tries again for several hours, so the email arrives if the user makes room
      log("Not saved: the storage is full");
      return res.json({ error: "Storage is full" }, 503);
    }
    error(e.stack ?? String(e));
    return res.json({ error: "Temporary failure" }, 500);
  }
};
