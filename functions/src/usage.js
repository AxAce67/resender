// The storage limit. Browsers cannot write to the database or the storage, so everything saved passes through here.
import { ID, Query } from "node-appwrite";
import { BUCKET, DB, HttpError, isStatus } from "./lib.js";

const PAGE = 5000;
// Only IDs and sizes. Keep attachment and file-reference scans on their smaller pages.
const TEXT_PAGE = 10_000;
// Lets people finish writing when the storage is full
const DRAFT_ROOM = 10 * 1024 * 1024;
const limitBytes = () => (Number(process.env.STORAGE_LIMIT_MB) || 500) * 1024 * 1024;

export const byteSize = (...texts) => texts.reduce((sum, text) => sum + Buffer.byteLength(text ?? ""), 0);

export async function* rowPages(db, tableId, filters, columns, limit = PAGE) {
  let cursor;
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId,
      queries: [
        ...filters,
        Query.select(["$id", ...columns]),
        Query.limit(limit),
        ...(cursor ? [Query.cursorAfter(cursor)] : [])
      ],
      total: false
    });
    yield rows;
    if (rows.length < limit) return;
    const next = rows.at(-1).$id;
    if (!next || next === cursor) throw new Error("Pagination did not advance");
    cursor = next;
  }
}

async function usedBytes(db, userId) {
  const filters = [Query.equal("user_id", userId)];
  // Keep only the sizes of unique files. Text rows can be summed one page at a time.
  const files = new Map();
  async function countUploads() {
    for await (const rows of rowPages(db, "uploads", filters, ["size"])) {
      for (const { $id, size } of rows) if (!files.has($id)) files.set($id, size);
    }
  }
  async function countAttachments() {
    for await (const rows of rowPages(db, "attachments", filters, ["file_id", "size"])) {
      // Attachment size takes precedence regardless of which query finishes first.
      for (const { file_id, size } of rows) if (file_id) files.set(file_id, size);
    }
  }
  async function textSize(tableId) {
    let total = 0;
    for await (const rows of rowPages(db, tableId, filters, ["size"], TEXT_PAGE)) {
      for (const row of rows) total += row.size ?? 0;
    }
    return total;
  }
  const [emails, drafts, templates] = await Promise.all([
    textSize("emails"), textSize("drafts"), textSize("templates"), countUploads(), countAttachments()
  ]);
  let total = emails + drafts + templates;
  for (const size of files.values()) total += size;
  return total;
}

export const getUsage = async ({ db, userId }) => ({ used: await usedBytes(db, userId), limit: limitBytes() });

export const release = (db, id) =>
  db.deleteRow({ databaseId: DB, tableId: "uploads", rowId: id }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });

/** Writes the claim before counting, so requests made at the same time see each other and can't exceed the limit together */
export async function reserve(db, userId, id, size, extra = 0) {
  await db.createRow({
    databaseId: DB,
    tableId: "uploads",
    rowId: id,
    data: { user_id: userId, size },
    permissions: []
  });
  let isOver = true;
  try {
    isOver = (await usedBytes(db, userId)) > limitBytes() + extra;
  } finally {
    if (isOver) await release(db, id);
  }
  if (isOver) throw new HttpError(400, "storageFull");
}

/** Holds the space while something is being saved, until the saved rows count by themselves */
export async function withSpace(db, userId, size, work, extra) {
  const id = ID.unique();
  await reserve(db, userId, id, size, extra);
  try {
    return await work();
  } finally {
    await release(db, id).catch(() => {});
  }
}

export const withDraftSpace = (db, userId, size, work) => withSpace(db, userId, size, work, DRAFT_ROOM);

export async function deleteFile({ db, storage }, fileId) {
  await storage.deleteFile({ bucketId: BUCKET, fileId }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });
  await release(db, fileId);
}
