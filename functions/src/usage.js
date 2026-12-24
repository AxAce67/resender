// How much storage each user takes up, and which files are still needed
import { Query } from "node-appwrite";
import { DB, HttpError } from "./lib.js";

const PAGE = 5000;
export const limitBytes = () => (Number(process.env.STORAGE_LIMIT_MB) || 500) * 1024 * 1024;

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

/** Drafts are written by the browser, so their content can be anything */
export function draftFiles(draft) {
  try {
    return JSON.parse(draft.attachments || "[]").filter((item) => typeof item?.fileId === "string");
  } catch {
    return [];
  }
}

export async function usedBytes(db, userId) {
  const [emails, attachments, drafts] = await Promise.all([
    listAll(db, "emails", userId, ["size"]),
    listAll(db, "attachments", userId, ["file_id", "size"]),
    listAll(db, "drafts", userId, ["attachments"])
  ]);
  // A forwarded file belongs to several emails but is stored once
  const files = new Map(drafts.flatMap(draftFiles).map(({ fileId, size }) => [fileId, Math.max(0, Number(size) || 0)]));
  for (const { file_id, size } of attachments) if (file_id) files.set(file_id, size);
  return [...emails.map(({ size }) => size ?? 0), ...files.values()].reduce((sum, size) => sum + size, 0);
}

export const isFull = async (db, userId) => (await usedBytes(db, userId)) >= limitBytes();

export async function requireSpace(db, userId) {
  if (await isFull(db, userId)) throw new HttpError(400, "storageFull");
}

export const getUsage = async ({ db, userId }) => ({ used: await usedBytes(db, userId), limit: limitBytes() });
