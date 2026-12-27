// API for signed-in users. Only "users" can execute it, so Appwrite has already verified x-appwrite-user-id.
import { createRecoveryCodes, deleteAccount, resetTwoStep } from "./account.js";
import { deleteDraft, deleteTemplate, saveDraft, saveTemplate } from "./drafts.js";
import { deleteUploads, uploadPiece } from "./files.js";
import { chainKey, createKey, readKeys, relockKey, requireCurrentKey } from "./keys.js";
import { sealEmail, sealFileInfo, sizeOf } from "./parts.js";
import { FILE_OVERHEAD, openFile } from "./seal.js";
import { limitRate, requireConfirmed } from "./guard.js";
import { byteSize, deleteFile, getUsage, withSpace } from "./usage.js";
import { deleteContact, saveContact } from "./contacts.js";
import { SENT_TAG, sentRowId } from "./deliveries.js";
import { importEmails } from "./import.js";
import { readVacation, saveVacation } from "./vacation.js";
import { unsubscribe } from "./unsubscribe.js";
import { deletePush, savePush, testPush } from "./push.js";
import { Permission, Query, Role } from "node-appwrite";
import {
  BUCKET, DB, HttpError, MAX_BODY_CHARS, MAX_FILE_BYTES, bareAddress, createOnce, decrypt, encrypt, fillMessageId,
  HIDDEN_FILE, getRowOrNull, isStatus, readOnly, resend, senderRowId, services,
  stableId
} from "./lib.js";
import { connectionStatus, enableReceiving, listDomains, saveKey, setupMailbox, verifyReceiving } from "./connect.js";
import {
  addDomain, assignMailboxes, deleteMailbox, localPart, newMailbox, publicConfig, readMailboxes, saveMailbox,
  saveMailboxes, storeConfig
} from "./mailboxes.js";
import { deleteFilter, deleteLabel, requireOwn, saveFilter, saveLabel } from "./rules.js";
import { say, toLang } from "./i18n.js";

const FOLDERS = ["inbox", "sent", "snoozed", "archive", "spam", "trash"];
const WEBHOOK_SECRET = /^whsec_[A-Za-z0-9+/]+={0,2}$/;

const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

function addresses(value, label) {
  const list = value ?? [];
  if (!Array.isArray(list) || list.length > 50 || list.some((v) => typeof v !== "string" || !v.includes("@") || v.length > 512)) {
    throw new HttpError(400, "badAddresses", label);
  }
  return list;
}

async function saveConfig({ db, userId, body }) {
  const current = await getRowOrNull(db, "resend_configs", userId);
  const domain = trimmed(body.domain).toLowerCase();
  const apiKey = trimmed(body.apiKey);
  const webhookSecret = trimmed(body.webhookSecret);
  const domains = domain || !current ? addDomain(current?.domains ?? [], domain) : current.domains;

  if (!apiKey && !current?.api_key) throw new HttpError(400, "enterResendKey");
  if (webhookSecret && !WEBHOOK_SECRET.test(webhookSecret)) {
    throw new HttpError(400, "badWebhookSecret");
  }

  const mailboxes = readMailboxes(current);
  if (domain && !mailboxes.some((mailbox) => mailbox.domain === domain)) mailboxes.push(newMailbox(userId, domain));
  const data = { domains, mailboxes };
  if (apiKey) data.api_key = encrypt(apiKey, userId);
  if (webhookSecret) data.webhook_secret = encrypt(webhookSecret, userId);

  return publicConfig(await storeConfig(db, userId, current, data), userId);
}

async function removeDomain({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  const domains = (row?.domains ?? []).filter((domain) => domain !== body.domain);
  if (!row || domains.length === row.domains.length) throw new HttpError(404, "domainNotFound");
  if (!domains.length) throw new HttpError(400, "lastDomain");
  const mailboxes = readMailboxes(row).filter((mailbox) => mailbox.domain !== body.domain);
  if (!mailboxes.length) mailboxes.push(newMailbox(userId, domains[0]));
  return publicConfig(await saveMailboxes(db, userId, mailboxes, { domains }), userId);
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

const send = (context) => {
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
async function cancelScheduled({ db, userId, body }) {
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

const MAX_SENDERS = 5000;

async function saveSenders({ db, userId, body }) {
  const { addresses: list, rule } = body;
  const valid = (value) => typeof value === "string" && value.length <= 320 && /^[^\s<>@]*@[^\s<>@]+\.[^\s<>@]+$/.test(value);
  if (!Array.isArray(list) || !list.length || list.length > 100 || !list.every(valid)) {
    throw new HttpError(400, "badSender");
  }
  if (rule !== null && rule !== "blocked" && rule !== "allowed") throw new HttpError(400, "badSenderRule");

  if (rule) {
    const { total } = await db.listRows({
      databaseId: DB,
      tableId: "senders",
      queries: [Query.equal("user_id", userId), Query.select(["$id"]), Query.limit(1)]
    });
    if (total >= MAX_SENDERS) throw new HttpError(400, "tooManySenders", MAX_SENDERS);
  }

  const unique = [...new Set(list.map(bareAddress))];
  for (let i = 0; i < unique.length; i += 10) {
    await Promise.all(
      unique.slice(i, i + 10).map(async (address) => {
        const target = { databaseId: DB, tableId: "senders", rowId: senderRowId(userId, address) };
        if (rule) {
          await db.upsertRow({ ...target, data: { user_id: userId, address, rule }, permissions: readOnly(userId) });
          return;
        }
        await db.deleteRow(target).catch((error) => {
          if (!isStatus(error, 404)) throw error;
        });
      })
    );
  }
  return { ok: true };
}

async function updateEmails({ db, userId, body }) {
  const { ids, changes } = body;
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || ids.some((id) => typeof id !== "string")) {
    throw new HttpError(400, "noEmailsChosen");
  }
  const data = {};
  for (const key of ["is_read", "is_starred"]) {
    if (typeof changes?.[key] === "boolean") data[key] = changes[key];
  }
  if (FOLDERS.includes(changes?.folder)) data.folder = changes.folder;
  if (changes?.snoozed_until === null) data.snoozed_until = null;
  else if (changes?.snoozed_until !== undefined) {
    const time = new Date(changes.snoozed_until).getTime();
    if (Number.isNaN(time)) throw new HttpError(400, "badChange");
    data.snoozed_until = new Date(time).toISOString();
  }
  const { id: labelId, on } = changes?.label ?? {};
  if (labelId !== undefined) {
    if (typeof on !== "boolean") throw new HttpError(400, "badChange");
    await requireOwn(db, "labels", userId, labelId, "labelNotFound");
  }
  const changesFor = (row) => {
    if (labelId === undefined) return data;
    const others = (row.labels ?? []).filter((id) => id !== labelId);
    return { ...data, labels: on ? [...others, labelId] : others };
  };
  if (!Object.keys(data).length && labelId === undefined) throw new HttpError(400, "badChange");

  for (let i = 0; i < ids.length; i += 50) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [
        Query.equal("$id", ids.slice(i, i + 50)),
        Query.equal("user_id", userId),
        Query.select(["$id", "labels"]),
        Query.limit(50)
      ]
    });
    for (let j = 0; j < rows.length; j += 10) {
      await Promise.all(
        rows.slice(j, j + 10).map((row) =>
          db.updateRow({ databaseId: DB, tableId: "emails", rowId: row.$id, data: changesFor(row) })
        )
      );
    }
  }
  return { ok: true };
}

async function deleteForever({ db, storage, userId, body }) {
  const { ids, folder } = body;
  const isAll = ids === undefined;
  if (isAll ? !["trash", "spam"].includes(folder) : !Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some((id) => typeof id !== "string")) {
    throw new HttpError(400, "noEmailsChosen");
  }
  const deadline = Date.now() + 15_000;
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [
        Query.equal("user_id", userId),
        Query.equal("folder", isAll ? folder : ["trash", "spam"]),
        ...(isAll ? [] : [Query.equal("$id", ids)]),
        Query.select(["$id"]),
        Query.limit(20)
      ]
    });
    if (!rows.length) return { isDone: true };
    await Promise.all(rows.map(({ $id }) => deleteEmail({ db, storage, userId }, $id)));
    if (Date.now() > deadline) return { isDone: false };
  }
}

// Delete the email row last, so that running this again cleans up after an interruption
async function deleteEmail({ db, storage, userId }, emailId) {
  for (const tableId of ["attachments", "deliveries"]) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId,
      queries: [Query.equal("email_id", emailId), Query.equal("user_id", userId), Query.limit(500)]
    });
    for (const row of rows) {
      await db.deleteRow({ databaseId: DB, tableId, rowId: row.$id });
      if (row.file_id && !(await isFileUsed(db, userId, row.file_id))) {
        await deleteFile({ db, storage }, row.file_id);
      }
    }
  }
  await db.deleteRow({ databaseId: DB, tableId: "emails", rowId: emailId }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });
}

/** A forwarded email or an unfinished draft may use the same file */
async function isFileUsed(db, userId, fileId) {
  const find = (tableId, query) =>
    db.listRows({ databaseId: DB, tableId, queries: [Query.equal("user_id", userId), query, Query.limit(1)], total: false });
  const found = await Promise.all([
    find("attachments", Query.equal("file_id", fileId)),
    find("drafts", Query.contains("attachments", fileId))
  ]);
  return found.some(({ rows }) => rows.length > 0);
}

const routes = {
  "GET /push": async () => ({ publicKey: process.env.VAPID_PUBLIC_KEY ?? "" }),
  "PUT /push": savePush,
  "POST /push/delete": deletePush,
  "POST /push/test": testPush,
  "GET /usage": getUsage,
  "POST /files": uploadPiece,
  "POST /files/delete": deleteUploads,
  "PUT /drafts": saveDraft,
  "POST /drafts/delete": deleteDraft,
  "PUT /templates": saveTemplate,
  "POST /templates/delete": deleteTemplate,
  "POST /account/delete": deleteAccount,
  "POST /account/recovery-codes": createRecoveryCodes,
  "POST /account/two-step/reset": resetTwoStep,
  "GET /keys": readKeys,
  "PUT /keys": createKey,
  "POST /keys/relock": relockKey,
  "POST /keys/chain": chainKey,
  "GET /config": async ({ db, userId }) =>
    publicConfig(await getRowOrNull(db, "resend_configs", userId), userId),
  "PUT /config": saveConfig,
  "GET /connect/status": connectionStatus,
  "POST /connect/status": connectionStatus,
  "PUT /connect/key": saveKey,
  "POST /connect/domains": listDomains,
  "POST /connect/receiving": enableReceiving,
  "POST /connect/verify": verifyReceiving,
  "POST /connect/remove": removeDomain,
  "POST /mailboxes/setup": setupMailbox,
  "PUT /mailboxes": saveMailbox,
  "POST /mailboxes/delete": deleteMailbox,
  "POST /mailboxes/assign": assignMailboxes,
  "POST /send": send,
  "POST /cancel": cancelScheduled,
  "PUT /senders": saveSenders,
  "PUT /contacts": saveContact,
  "POST /contacts/delete": deleteContact,
  "GET /vacation": async ({ db, userId }) => readVacation(await getRowOrNull(db, "resend_configs", userId)) ?? {},
  "PUT /vacation": saveVacation,
  "PUT /labels": saveLabel,
  "POST /labels/delete": deleteLabel,
  "PUT /filters": saveFilter,
  "POST /filters/delete": deleteFilter,
  "PATCH /emails": updateEmails,
  "POST /emails/delete": deleteForever,
  "POST /emails/import": importEmails,
  "POST /unsubscribe": unsubscribe
};

export default async ({ req, res, error }) => {
  const lang = toLang(req.headers["x-resender-lang"]);
  try {
    const userId = req.headers["x-appwrite-user-id"];
    if (!userId) throw new HttpError(401, "logIn");
    const name = `${req.method} ${req.path}`;
    const route = Object.hasOwn(routes, name) && routes[name];
    limitRate(userId, name);
    if (!route) throw new HttpError(404, "unknownRoute");

    let body = {};
    if (req.method !== "GET" && req.bodyText) {
      try {
        body = JSON.parse(req.bodyText) ?? {};
      } catch {
        throw new HttpError(400, "badRequest");
      }
    }

    const context = { ...services(req), userId, body, lang, error, key: req.headers["x-appwrite-key"] };
    await requireConfirmed(context, name);
    return res.json(await route(context));
  } catch (e) {
    if (e instanceof HttpError) return res.json({ error: say(lang, e.message, ...e.args) }, e.status);
    error(e.stack ?? String(e));
    return res.json({ error: say(lang, "serverError") }, 500);
  }
};
