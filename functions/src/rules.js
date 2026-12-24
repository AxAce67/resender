// Labels and rules. Read with server privileges when mail arrives, so every write must go through this function.
import { ID, Query } from "node-appwrite";
import { DB, HttpError, getRowOrNull, isStatus, readOnly } from "./lib.js";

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
  if (!name || name.length > 40) throw new HttpError(400, "ラベル名は1〜40文字で入力してください。");
  if (!/^#[0-9a-f]{6}$/.test(body.color ?? "")) throw new HttpError(400, "ラベルの色が正しくありません。");
  if (body.id) await requireOwn(db, "labels", userId, body.id, "ラベルが見つかりません。");
  const labels = await listOwn(db, "labels", userId);
  if (labels.some((label) => label.$id !== body.id && label.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(400, "同じ名前のラベルがあります。");
  }
  if (!body.id && labels.length >= MAX_ROWS) throw new HttpError(400, `ラベルは${MAX_ROWS}個まで作れます。`);
  return save(db, "labels", userId, body.id, { name, color: body.color });
}

// Delete the label row last, so that deleting again cleans up after an interruption.
export async function deleteLabel({ db, userId, body }) {
  const { $id: labelId } = await requireOwn(db, "labels", userId, body.id, "ラベルが見つかりません。");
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
    if (filter.archive || filter.mark_read) await db.updateRow({ ...target, data: { label_id: null } });
    else await db.deleteRow(target);
  }
  await db.deleteRow({ databaseId: DB, tableId: "labels", rowId: labelId });
  return { ok: true };
}

export async function saveFilter({ db, userId, body }) {
  const data = {
    from_text: trimmed(body.from),
    to_text: trimmed(body.to),
    subject_text: trimmed(body.subject),
    label_id: body.labelId || null,
    archive: body.archive === true,
    mark_read: body.markRead === true
  };
  const conditions = [data.from_text, data.to_text, data.subject_text];
  if (!conditions.some(Boolean)) throw new HttpError(400, "条件を1つ以上入力してください。");
  if (conditions.some((text) => text.length > 200)) throw new HttpError(400, "条件は200文字以内で入力してください。");
  if (!data.label_id && !data.archive && !data.mark_read) throw new HttpError(400, "動作を1つ以上選んでください。");
  if (data.label_id) await requireOwn(db, "labels", userId, data.label_id, "ラベルが見つかりません。");
  if (body.id) await requireOwn(db, "filters", userId, body.id, "自動振り分けが見つかりません。");
  else if ((await listOwn(db, "filters", userId)).length >= MAX_ROWS) {
    throw new HttpError(400, `自動振り分けは${MAX_ROWS}件まで作れます。`);
  }
  return save(db, "filters", userId, body.id, data);
}

export async function deleteFilter({ db, userId, body }) {
  const { $id } = await requireOwn(db, "filters", userId, body.id, "自動振り分けが見つかりません。");
  await db.deleteRow({ databaseId: DB, tableId: "filters", rowId: $id }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });
  return { ok: true };
}

export async function applyFilterToExisting({ db, userId, body }) {
  const filter = await requireOwn(db, "filters", userId, body.id, "自動振り分けが見つかりません。");
  const cursor = typeof body.cursor === "string" && /^\w{1,36}$/.test(body.cursor) ? body.cursor : null;
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("folder", ["inbox", "archive"]),
      Query.select(["$id", "folder", "is_read", "labels", "from_address", "to_addresses", "cc_addresses", "subject"]),
      Query.orderAsc("$id"),
      ...(cursor ? [Query.greaterThan("$id", cursor)] : []),
      Query.limit(100)
    ]
  });
  const changed = rows.flatMap((row) => {
    const email = { from: row.from_address, to: row.to_addresses, cc: row.cc_addresses, subject: row.subject };
    if (!matches(filter, email)) return [];
    const labels = row.labels ?? [];
    const data = {
      ...(filter.archive && row.folder === "inbox" && { folder: "archive" }),
      ...(filter.mark_read && !row.is_read && { is_read: true }),
      ...(filter.label_id && !labels.includes(filter.label_id) && { labels: [...labels, filter.label_id] })
    };
    return Object.keys(data).length ? [{ rowId: row.$id, data }] : [];
  });
  for (let i = 0; i < changed.length; i += 10) {
    await Promise.all(
      changed.slice(i, i + 10).map((change) => db.updateRow({ databaseId: DB, tableId: "emails", ...change }))
    );
  }
  return { cursor: rows.length === 100 ? rows.at(-1).$id : null, changed: changed.length };
}

const has = (text, value) =>
  !text ||
  String(value ?? "")
    .toLowerCase()
    .includes(text.toLowerCase());
const matches = (filter, email) =>
  Boolean(filter.from_text || filter.to_text || filter.subject_text) &&
  has(filter.from_text, email.from) &&
  has(filter.to_text, [...(email.to ?? []), ...(email.cc ?? [])].join(", ")) &&
  has(filter.subject_text, email.subject);

export function applyFilters(filters, email) {
  const matched = filters.filter((filter) => matches(filter, email));
  return {
    folder: matched.some((filter) => filter.archive) ? "archive" : "inbox",
    is_read: matched.some((filter) => filter.mark_read),
    labels: [...new Set(matched.map((filter) => filter.label_id).filter(Boolean))]
  };
}
