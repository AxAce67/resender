// Labels and rules. Read with server privileges when mail arrives, so every write must go through this function.
import { ID, Query } from "node-appwrite";
import { DB, HttpError, getRowOrNull, isStatus, readOnly } from "./lib.js";
import { hasCondition, matchesFilter } from "./matching.js";
import { readMailboxes } from "./mailboxes.js";

const MAX_ROWS = 100;
const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

export async function listOwn(db, tableId, userId) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId,
    queries: [Query.equal("user_id", userId), Query.limit(MAX_ROWS)]
  });
  return rows;
}

export async function requireOwn(db, tableId, userId, id, message) {
  const row = typeof id === "string" && id ? await getRowOrNull(db, tableId, id) : null;
  if (row?.user_id !== userId) throw new HttpError(404, message);
  return row;
}

async function save(db, tableId, userId, id, data) {
  const target = { databaseId: DB, tableId, rowId: id || ID.unique() };
  const row = id
    ? await db.updateRow({ ...target, data })
    : await db.createRow({ ...target, data: { user_id: userId, ...data }, permissions: readOnly(userId) });
  return { id: row.$id };
}

export async function saveLabel({ db, userId, body }) {
  const name = trimmed(body.name);
  if (!name || name.length > 40) throw new HttpError(400, "badLabelName");
  if (!/^#[0-9a-f]{6}$/.test(body.color ?? "")) throw new HttpError(400, "badLabelColor");
  if (body.id) await requireOwn(db, "labels", userId, body.id, "labelNotFound");
  const labels = await listOwn(db, "labels", userId);
  if (labels.some((label) => label.$id !== body.id && label.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(400, "labelNameTaken");
  }
  if (!body.id && labels.length >= MAX_ROWS) throw new HttpError(400, "tooManyLabels", MAX_ROWS);
  return save(db, "labels", userId, body.id, { name, color: body.color });
}

// Delete the label row last, so that deleting again cleans up after an interruption.
export async function deleteLabel({ db, userId, body }) {
  const { $id: labelId } = await requireOwn(db, "labels", userId, body.id, "labelNotFound");
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [
        Query.equal("user_id", userId),
        Query.contains("labels", [labelId]),
        Query.select(["$id", "labels"]),
        Query.limit(20)
      ]
    });
    if (!rows.length) break;
    await Promise.all(
      rows.map((row) =>
        db.updateRow({
          databaseId: DB,
          tableId: "emails",
          rowId: row.$id,
          data: { labels: row.labels.filter((id) => id !== labelId) }
        })
      )
    );
  }
  for (const filter of await listOwn(db, "filters", userId)) {
    if (filter.label_id !== labelId) continue;
    const target = { databaseId: DB, tableId: "filters", rowId: filter.$id };
    if (hasAction({ ...filter, label_id: null })) await db.updateRow({ ...target, data: { label_id: null } });
    else await db.deleteRow(target);
  }
  await db.deleteRow({ databaseId: DB, tableId: "labels", rowId: labelId });
  return { ok: true };
}

const hasAction = (filter) =>
  Boolean(filter.label_id || filter.star || filter.archive || filter.trash || filter.mark_read);

export async function saveFilter({ db, userId, body }) {
  const data = {
    from_text: trimmed(body.from),
    to_text: trimmed(body.to),
    subject_text: trimmed(body.subject),
    body_text: trimmed(body.body),
    except_text: trimmed(body.except),
    mailbox_id: trimmed(body.mailboxId) || null,
    has_file: body.hasFile === true,
    label_id: body.labelId || null,
    star: body.star === true,
    archive: body.archive === true && body.trash !== true,
    trash: body.trash === true,
    mark_read: body.markRead === true
  };
  if (!hasCondition(data)) throw new HttpError(400, "noCondition");
  const texts = [data.from_text, data.to_text, data.subject_text, data.body_text, data.except_text];
  if (texts.some((text) => text.length > 200)) throw new HttpError(400, "conditionTooLong");
  if (!hasAction(data)) throw new HttpError(400, "noAction");
  if (data.mailbox_id) {
    const mailboxes = readMailboxes(await getRowOrNull(db, "resend_configs", userId));
    if (!mailboxes.some(({ id }) => id === data.mailbox_id)) throw new HttpError(404, "mailboxNotFound");
  }
  if (data.label_id) await requireOwn(db, "labels", userId, data.label_id, "labelNotFound");
  if (body.id) await requireOwn(db, "filters", userId, body.id, "ruleNotFound");
  else if ((await listOwn(db, "filters", userId)).length >= MAX_ROWS) {
    throw new HttpError(400, "tooManyRules", MAX_ROWS);
  }
  return save(db, "filters", userId, body.id, data);
}

export async function deleteFilter({ db, userId, body }) {
  const { $id } = await requireOwn(db, "filters", userId, body.id, "ruleNotFound");
  await db.deleteRow({ databaseId: DB, tableId: "filters", rowId: $id }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });
  return { ok: true };
}

export function applyFilters(filters, email) {
  const matched = filters.filter((filter) => matchesFilter(filter, email));
  return {
    folder: matched.some((filter) => filter.trash)
      ? "trash"
      : matched.some((filter) => filter.archive)
        ? "archive"
        : "inbox",
    is_read: matched.some((filter) => filter.mark_read),
    is_starred: matched.some((filter) => filter.star),
    labels: [...new Set(matched.map((filter) => filter.label_id).filter(Boolean))]
  };
}
