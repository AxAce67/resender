// Drafts and templates. The browser encrypts them and reads them directly, but saves them here, so that their size counts.
import { ID, Query } from "node-appwrite";
import { requireCurrentKey, takeSealed } from "./keys.js";
import { DB, HttpError, ROW_ID, getRowOrNull, isStatus, readOnly } from "./lib.js";
import { withDraftSpace } from "./usage.js";

// Clears what was stored before encryption
const EMPTY = {
  drafts: {
    kind: null,
    reply_to_id: null,
    to: null,
    cc: null,
    bcc: null,
    subject: null,
    body: null,
    body_html: null,
    scheduled_at: null,
    mailbox_id: null,
    from_local: null
  },
  templates: { name: "-", subject: null, body: null, body_html: null }
};

async function save({ db, userId, body }, tableId, { max, tooMany }) {
  const rowId = body.id ?? ID.unique();
  if (typeof rowId !== "string" || !ROW_ID.test(rowId)) throw new HttpError(400, "badRequest");
  // The daily cleanup keeps these files
  const files = body.files ?? [];
  if (!Array.isArray(files) || files.length > 200 || files.some((id) => typeof id !== "string" || !ROW_ID.test(id))) {
    throw new HttpError(400, "badAttachments");
  }
  const { columns, size } = takeSealed(body, await requireCurrentKey(db, userId), ["body"]);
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
  const write = () =>
    db.upsertRow({
      databaseId: DB,
      tableId,
      rowId,
      data: { ...EMPTY[tableId], ...columns, attachments: JSON.stringify(files), user_id: userId, size },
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

export const saveDraft = (context) => save(context, "drafts", { max: 1000, tooMany: "tooManyDrafts" });
export const saveTemplate = (context) => save(context, "templates", { max: 200, tooMany: "tooManyTemplates" });
export const deleteDraft = (context) => remove(context, "drafts");
export const deleteTemplate = (context) => remove(context, "templates");
