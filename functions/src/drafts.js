// Drafts and templates. The browser reads them directly but saves them here, so that their size counts.
import { ID, Query } from "node-appwrite";
import { DB, HttpError, MAX_BODY_CHARS, getRowOrNull, isStatus, readOnly } from "./lib.js";
import { byteSize, withDraftSpace } from "./usage.js";

const MAX_LINE = 16_000;
const ROW_ID = /^[a-zA-Z0-9][\w.-]{0,35}$/;

function text(value, max = MAX_LINE) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new HttpError(400, "badRequest");
  if (value.length > max) throw new HttpError(400, "bodyTooLong");
  return value;
}

async function save({ db, userId }, tableId, rowId, values, { max, tooMany }) {
  if (typeof rowId !== "string" || !ROW_ID.test(rowId)) throw new HttpError(400, "badRequest");
  const current = await getRowOrNull(db, tableId, rowId);
  if (current && current.user_id !== userId) throw new HttpError(404, "badRequest");
  if (!current) {
    const { total } = await db.listRows({
      databaseId: DB,
      tableId,
      queries: [Query.equal("user_id", userId), Query.select(["$id"]), Query.limit(1)]
    });
    if (total >= max) throw new HttpError(400, tooMany, max);
  }
  const size = byteSize(...Object.values(values));
  const write = () =>
    db.upsertRow({
      databaseId: DB,
      tableId,
      rowId,
      data: { ...values, user_id: userId, size },
      permissions: readOnly(userId)
    });
  const growth = size - (current?.size ?? 0);
  if (growth > 0) await withDraftSpace(db, userId, growth, write);
  else await write();
  return { id: rowId };
}

async function remove({ db, userId, body }, tableId) {
  const row = await getRowOrNull(db, tableId, String(body.id ?? ""));
  if (row?.user_id === userId) {
    await db.deleteRow({ databaseId: DB, tableId, rowId: row.$id }).catch((error) => {
      if (!isStatus(error, 404)) throw error;
    });
  }
  return { ok: true };
}

export async function saveDraft(context) {
  const { body } = context;
  if (body.attachments !== undefined && !Array.isArray(body.attachments)) throw new HttpError(400, "badAttachments");
  const values = {
    kind: text(body.kind, 16) || "new",
    reply_to_id: text(body.reply_to_id, 36) || null,
    to: text(body.to),
    cc: text(body.cc),
    bcc: text(body.bcc),
    subject: text(body.subject),
    body: text(body.body, MAX_BODY_CHARS),
    body_html: text(body.body_html, MAX_BODY_CHARS) || null,
    scheduled_at: text(body.scheduled_at, 32),
    mailbox_id: text(body.mailbox_id, 16) || null,
    from_local: text(body.from_local, 64),
    attachments: text(JSON.stringify(body.attachments ?? []))
  };
  return save(context, "drafts", body.id, values, { max: 1000, tooMany: "tooManyDrafts" });
}

export async function saveTemplate(context) {
  const { body } = context;
  const name = text(body.name, 60).trim();
  if (!name) throw new HttpError(400, "badRequest");
  const values = {
    name,
    subject: text(body.subject),
    body: text(body.body, MAX_BODY_CHARS),
    body_html: text(body.body_html, MAX_BODY_CHARS) || null
  };
  return save(context, "templates", body.id ?? ID.unique(), values, { max: 200, tooMany: "tooManyTemplates" });
}

export const deleteDraft = (context) => remove(context, "drafts");
export const deleteTemplate = (context) => remove(context, "templates");
