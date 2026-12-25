// The storage limit. Browsers cannot write to the database or the storage, so everything saved passes through here.
import { ID, Query } from "node-appwrite";
import { BUCKET, DB, HttpError, isStatus } from "./lib.js";

const PAGE = 5000;
// Lets people finish writing when the storage is full
const DRAFT_ROOM = 10 * 1024 * 1024;
const limitBytes = () => (Number(process.env.STORAGE_LIMIT_MB) || 500) * 1024 * 1024;

export const byteSize = (...texts) => texts.reduce((sum, text) => sum + Buffer.byteLength(text ?? ""), 0);

export async function listAll(db, tableId, userId, columns, limit = PAGE) {
  const all = [];
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId,
      queries: [
        Query.equal("user_id", userId),
        Query.select(["$id", ...columns]),
        Query.limit(limit),
        ...(all.length ? [Query.cursorAfter(all.at(-1).$id)] : [])
      ],
      total: false
    });
    all.push(...rows);
    if (rows.length < limit) return all;
  }
}

async function usedBytes(db, userId) {
  const [uploads, attachments, ...texts] = await Promise.all([
    listAll(db, "uploads", userId, ["size"]),
    listAll(db, "attachments", userId, ["file_id", "size"]),
    ...["emails", "drafts", "templates"].map((tableId) => listAll(db, tableId, userId, ["size"]))
  ]);
  // A file can be an upload and belong to several emails, but it is stored once
  const files = new Map(uploads.map(({ $id, size }) => [$id, size]));
  for (const { file_id, size } of attachments) if (file_id) files.set(file_id, size);
  return [...files.values(), ...texts.flat().map(({ size }) => size ?? 0)].reduce((sum, size) => sum + size, 0);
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
