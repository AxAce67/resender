// Receives Resend webhooks. Anyone can call it, so only requests with a valid signature are processed.
// Returns 5xx on failure. Resend retries, and IDs are stable, so nothing is stored twice.
import { createHmac, timingSafeEqual } from "node:crypto";
import { Query } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import {
  BUCKET,
  DB,
  HttpError,
  MAX_FILE_BYTES,
  bareAddress,
  createOnce,
  decrypt,
  fillMessageId,
  findByMessageIds,
  getRowOrNull,
  makeSnippet,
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
import { readUnsubscribe } from "./unsubscribe.js";
import { say } from "./i18n.js";
import { byteSize, withSpace } from "./usage.js";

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

const messageIds = (value) => value.match(/<[^<>\s]+>/g) ?? [];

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

async function saveAttachment({ db, storage }, userId, rowId, attachment) {
  const id = stableId(rowId, attachment.id);
  if (await getRowOrNull(db, "attachments", id)) return;

  const filename = (attachment.filename || "attachment").slice(0, 200);
  const size = Number(attachment.size) || 0;
  // Keep only the name of a file over the size limit
  const canStore = size <= MAX_FILE_BYTES;
  if (canStore) {
    const response = await fetch(attachment.download_url);
    if (!response.ok) throw new Error(`Attachment download returned ${response.status}`);
    const content = Buffer.from(await response.arrayBuffer());
    await createOnce(() =>
      storage.createFile({
        bucketId: BUCKET,
        fileId: id,
        file: InputFile.fromBuffer(content, filename),
        permissions: readOnly(userId)
      })
    );
  }
  await createOnce(() =>
    db.createRow({
      databaseId: DB,
      tableId: "attachments",
      rowId: id,
      data: {
        user_id: userId,
        email_id: rowId,
        file_id: canStore ? id : null,
        filename,
        mime_type: (attachment.content_type || "application/octet-stream").slice(0, 255),
        size,
        content_id: attachment.content_disposition === "inline" ? attachment.content_id?.slice(0, 255) || null : null
      },
      permissions: readOnly(userId)
    })
  );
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

export default async ({ req, res, log, error }) => {
  if (req.method !== "POST") return res.json({ error: "Method not allowed" }, 405);
  try {
    const { db, storage } = services(req);
    const userId = req.query?.uid ?? "";
    const config = /^[a-zA-Z0-9][\w.-]{0,35}$/.test(userId) ? await getRowOrNull(db, "resend_configs", userId) : null;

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
    const threadId = await findThreadId(db, userId, apiKey, candidates);

    let attachments = [];
    if (email.attachments?.length) {
      attachments = (await fetchJson(apiKey, `${path}/attachments?limit=100`)).data ?? [];
    }

    const authResult = email.authentication?.dmarc ?? null;
    const from = senderOf(email);
    const unsubscribe = readUnsubscribe(email.headers);
    const { folder, spam_reason } = await chooseFolder(db, userId, email, from);
    const sorted =
      folder === "inbox"
        ? applyFilters(await listOwn(db, "filters", userId), { ...email, from })
        : { folder, is_read: false, labels: [] };
    const date = email.created_at ?? new Date().toISOString();
    const sizes = attachments.map((item) => Number(item.size) || 0).filter((bytes) => bytes <= MAX_FILE_BYTES);
    const save = async () => {
      for (const attachment of attachments) await saveAttachment({ db, storage }, userId, rowId, attachment);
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
            message_id: email.message_id || null,
            thread_id: threadId ?? rowId,
            in_reply_to: inReplyTo,
            references,
            from_address: from,
            to_addresses: email.to ?? [],
            cc_addresses: email.cc ?? [],
            bcc_addresses: email.bcc ?? [],
            delivered_to: email.received_for ?? [],
            mailboxes: mailboxIds(
              readMailboxes(config),
              [email.received_for, email.to, email.cc, email.bcc].flatMap((list) => list ?? [])
            ),
            recipients: [email.to, email.cc].flatMap((list) => list ?? []).join(", "),
            subject: email.subject ?? "",
            snippet: makeSnippet(email.text, email.html),
            text_body: email.text || null,
            html_body: email.html || null,
            size: byteSize(email.text, email.html),
            ...sorted,
            auth_result: authResult,
            spam_reason,
            unsubscribe: unsubscribe && JSON.stringify(unsubscribe),
            has_attachments: attachments.some((a) => a.content_disposition !== "inline"),
            date,
            sorted_at: date
          },
          permissions: readOnly(userId)
        })
      );
      return true;
    };
    const total = sizes.reduce((sum, bytes) => sum + bytes, byteSize(email.text, email.html));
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
