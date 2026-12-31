import { Permission, Role } from "node-appwrite";
import { SENT_TAG, sentRowId } from "./deliveries.js";
import { say } from "./i18n.js";
import { requireCurrentKey } from "./keys.js";
import {
  BUCKET, DB, HIDDEN_FILE, HttpError, MAX_BODY_CHARS, MAX_FILE_BYTES, createOnce, decrypt,
  fillMessageId, getRowOrNull, isStatus, readOnly, resend, stableId, trimmed
} from "./lib.js";
import { localPart, readMailboxes } from "./mailboxes.js";
import { sealEmail, sealFileInfo, sizeOf } from "./parts.js";
import { FILE_OVERHEAD, openFile } from "./seal.js";
import { byteSize, withSpace } from "./usage.js";

function addresses(value, label) {
  const list = value ?? [];
  if (!Array.isArray(list) || list.length > 50 || list.some((v) => typeof v !== "string" || !v.includes("@") || v.length > 512)) {
    throw new HttpError(400, "badAddresses", label);
  }
  return list;
}

async function requireConfig(db, userId) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (!row?.api_key) throw new HttpError(400, "addKeyFirst");
  return { ...row, apiKey: decrypt(row.api_key, userId) };
}

/** The browser sends the keys of its encrypted files along. Files from before encryption have none */
async function loadAttachments(storage, userId, list) {
  const isFile = (file) =>
    typeof file?.id === "string" &&
    typeof file.name === "string" &&
    file.name.length <= 255 &&
    (file.key === null || (typeof file.key === "string" && /^[A-Za-z0-9+/]{43}=$/.test(file.key)));
  if (!Array.isArray(list) || list.length > 50 || !list.every(isFile)) throw new HttpError(400, "badAttachments");
  const stored = await Promise.all(
    list.map(async ({ id: fileId }) => {
      const file = await storage.getFile({ bucketId: BUCKET, fileId }).catch((error) => {
        if (isStatus(error, 404)) return null;
        throw error;
      });
      // This reads with server privileges, so check here that the file belongs to the user
      if (!file?.$permissions.includes(Permission.read(Role.user(userId)))) {
        throw new HttpError(400, "attachmentNotFound");
      }
      return file;
    })
  );
  const total = stored.reduce((sum, file) => sum + Number(file.sizeOriginal), 0);
  if (total > MAX_FILE_BYTES + list.length * FILE_OVERHEAD) throw new HttpError(400, "attachmentsTooLarge");
  return Promise.all(
    list.map(async ({ id, name, type, key, isInline }) => {
      let content = Buffer.from(await storage.getFileDownload({ bucketId: BUCKET, fileId: id }));
      if (key) {
        content = Buffer.from(
          await openFile(key, content).catch(() => {
            throw new HttpError(400, "attachmentNotFound");
          })
        );
      }
      return {
        id,
        name: name || "attachment",
        type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : "application/octet-stream",
        key,
        contentId: isInline ? id : null,
        content
      };
    })
  );
}

export const send = (context) => {
  const { text, html } = context.body;
  return withSpace(context.db, context.userId, byteSize(String(text ?? ""), String(html ?? "")), () => sendEmail(context));
};

async function sendEmail({ db, storage, users, userId, body, lang, error }) {
  const to = addresses(body.to, say(lang, "to"));
  const cc = addresses(body.cc, "Cc");
  const bcc = addresses(body.bcc, "Bcc");
  const requestId = trimmed(body.requestId);
  const fromLocal = localPart(body.fromLocal);
  const text = typeof body.text === "string" ? body.text : "";
  const html = typeof body.html === "string" ? body.html : "";
  if (text.length + html.length > MAX_BODY_CHARS) throw new HttpError(400, "bodyTooLong");
  const subject = trimmed(body.subject) || say(lang, "noSubject");
  if (!to.length) throw new HttpError(400, "noRecipient");
  if (!requestId) throw new HttpError(400, "noRequestId");

  let scheduledAt = null;
  if (body.scheduledAt) {
    const time = new Date(body.scheduledAt).getTime();
    if (!(time > Date.now())) throw new HttpError(400, "pastSchedule");
    if (body.files?.length) throw new HttpError(400, "noScheduledFiles");
    scheduledAt = new Date(time).toISOString();
  }

  const config = await requireConfig(db, userId);
  const mailbox = readMailboxes(config).find(({ id }) => id === body.mailboxId);
  if (!mailbox) throw new HttpError(400, "senderMailboxNotFound");
  let parent = null;
  if (body.replyToId) {
    parent = await getRowOrNull(db, "emails", String(body.replyToId));
    if (parent?.user_id !== userId) throw new HttpError(400, "parentNotFound");
    if (!parent.message_id && parent.resend_id) {
      parent.message_id = await fillMessageId(db, config.apiKey, parent).catch(() => null);
    }
  }
  const references = parent
    ? [...new Set([...(parent.references ?? []), parent.message_id].filter(Boolean))].slice(-20)
    : [];
  const files = Array.isArray(body.files ?? []) ? (body.files ?? []) : null;
  const attachments = await loadAttachments(
    storage,
    userId,
    files?.filter((file) => !file?.isInline || html.includes(`cid:${file.id}`))
  );
  const key = await requireCurrentKey(db, userId);
  const local =
    mailbox.local ||
    fromLocal ||
    mailbox.senderLocal ||
    (await users.get({ userId })).email.split("@")[0] ||
    "noreply";
  const address = `${local}@${mailbox.domain}`;
  const from = mailbox.senderName ? `${mailbox.senderName} <${address}>` : address;

  const headers = {};
  if (parent?.message_id) headers["In-Reply-To"] = parent.message_id;
  if (references.length) headers.References = references.join(" ");

  const sent = await resend(config.apiKey, "/emails", {
    method: "POST",
    // Keeps a retry after a dropped connection from sending the same email twice
    headers: { "Idempotency-Key": stableId(userId, requestId) },
    body: {
      from, to, cc, bcc, subject,
      text: text || " ",
      ...(html && { html }),
      headers,
      tags: [SENT_TAG],
      attachments: attachments.map(({ name, type, contentId, content }) => ({
        filename: name,
        content: content.toString("base64"),
        content_type: type,
        ...(contentId && { content_id: contentId })
      })),
      ...(scheduledAt && { scheduled_at: scheduledAt })
    }
  });
  if (!sent.ok) {
    throw new HttpError(sent.status >= 500 ? 502 : 400, "sendRefused", sent.data.message ?? sent.status);
  }

  // The email is already sent, even if something below fails. An error would invite a second send, so report it through "saved".
  try {
    const details = await resend(config.apiKey, `/emails/${sent.data.id}`).catch(() => null);
    const rowId = sentRowId(userId, sent.data.id);
    const date = new Date().toISOString();
    const content = await sealEmail(key, userId, rowId, { subject, text, html });
    await Promise.all(
      attachments.map(async (file) => {
        const infoId = stableId(rowId, file.id);
        const info = await sealFileInfo(key, userId, infoId, {
          filename: file.name,
          type: file.type,
          contentId: file.contentId,
          fileKey: file.key
        });
        await createOnce(() =>
          db.createRow({
            databaseId: DB,
            tableId: "attachments",
            rowId: infoId,
            data: {
              ...HIDDEN_FILE,
              ...info,
              user_id: userId,
              email_id: rowId,
              file_id: file.id,
              size: file.content.length
            },
            permissions: readOnly(userId)
          })
        );
      })
    );
    await createOnce(() =>
      db.createRow({
        databaseId: DB,
        tableId: "emails",
        rowId,
        data: {
          user_id: userId,
          resend_id: sent.data.id,
          message_id: (details?.ok && details.data.message_id) || null,
          thread_id: parent?.thread_id ?? rowId,
          in_reply_to: parent?.message_id ?? null,
          references,
          mailboxes: [mailbox.id],
          from_address: from,
          to_addresses: to,
          cc_addresses: cc,
          bcc_addresses: bcc,
          recipients: [...to, ...cc].join(", "),
          ...content,
          size: sizeOf(content),
          folder: "sent",
          is_read: true,
          has_attachments: attachments.some(({ contentId }) => !contentId),
          date,
          sorted_at: date,
          scheduled_at: scheduledAt
        },
        permissions: readOnly(userId)
      })
    );
    return { saved: true };
  } catch (e) {
    error(`Sent but not saved: ${e.message}`);
    return { saved: false };
  }
}

/** The browser has already made a draft from the email, because only it can read the text */
export async function cancelScheduled({ db, userId, body }) {
  const email = await getRowOrNull(db, "emails", String(body.id ?? ""));
  if (email?.user_id !== userId || !email.scheduled_at || !email.resend_id) {
    throw new HttpError(404, "scheduledNotFound");
  }
  const { apiKey } = await requireConfig(db, userId);
  const canceled = await resend(apiKey, `/emails/${email.resend_id}/cancel`, { method: "POST" });
  if (!canceled.ok) {
    const current = await resend(apiKey, `/emails/${email.resend_id}`);
    if (current.data.last_event !== "canceled") {
      throw new HttpError(400, "cancelFailed", canceled.data.message ?? canceled.status);
    }
  }

  await db.deleteRow({ databaseId: DB, tableId: "emails", rowId: email.$id });
  return { ok: true };
}
