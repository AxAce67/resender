// Uploads from the browser, already encrypted. Appwrite takes files in 5 MB pieces, and so does this.
import { ID, Permission, Query, Role } from "node-appwrite";
import { BUCKET, DB, HttpError, MAX_FILE_BYTES, getRowOrNull } from "./lib.js";
import { FILE_OVERHEAD } from "./seal.js";
import { deleteFile, reserve } from "./usage.js";

const PIECE = 5 * 1024 * 1024;

async function storePiece(key, userId, id, { size, start }, content) {
  const form = new FormData();
  form.set("fileId", id);
  form.set("file", new Blob([content]), "file");
  form.set("permissions[]", Permission.read(Role.user(userId)));
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT.replace(/^http:/, "https:");
  const response = await fetch(`${endpoint}/storage/buckets/${BUCKET}/files`, {
    method: "POST",
    headers: {
      "x-appwrite-project": process.env.APPWRITE_FUNCTION_PROJECT_ID,
      "x-appwrite-key": key,
      ...(size > PIECE && { "content-range": `bytes ${start}-${start + content.length - 1}/${size}` }),
      ...(start && { "x-appwrite-id": id })
    },
    body: form
  });
  if (!response.ok) {
    const { type: reason, message } = await response.json().catch(() => ({}));
    throw new Error(`Appwrite refused the upload: ${response.status} ${reason ?? ""} ${message ?? ""}`);
  }
}

export async function uploadPiece({ db, storage, userId, body, key }) {
  const { id, size, index } = body;
  const isFirst = index === 0;
  if (
    typeof body.data !== "string" ||
    !Number.isInteger(size) ||
    size < 1 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index * PIECE >= size ||
    (!isFirst && typeof id !== "string")
  ) {
    throw new HttpError(400, "badUpload");
  }
  if (size > MAX_FILE_BYTES + FILE_OVERHEAD) throw new HttpError(400, "attachmentsTooLarge");
  const start = index * PIECE;
  const content = Buffer.from(body.data, "base64");
  if (content.length !== Math.min(PIECE, size - start)) throw new HttpError(400, "badUpload");

  const fileId = isFirst ? ID.unique() : id;
  if (isFirst) await reserve(db, userId, fileId, size);
  else {
    const claim = await getRowOrNull(db, "uploads", fileId);
    if (claim?.user_id !== userId || claim.size !== size) throw new HttpError(400, "badUpload");
  }
  try {
    await storePiece(key, userId, fileId, { size, start }, content);
  } catch (error) {
    await deleteFile({ db, storage }, fileId).catch(() => {});
    throw error;
  }
  return { id: fileId, isDone: start + content.length === size };
}

/** For uploads that are no longer wanted. Files that belong to an email stay */
export async function deleteUploads({ db, storage, userId, body }) {
  const { ids } = body;
  if (!Array.isArray(ids) || ids.length > 50 || ids.some((id) => typeof id !== "string")) {
    throw new HttpError(400, "badAttachments");
  }
  for (const id of new Set(ids)) {
    if ((await getRowOrNull(db, "uploads", id))?.user_id !== userId) continue;
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "attachments",
      queries: [Query.equal("file_id", id), Query.limit(1)],
      total: false
    });
    if (!rows.length) await deleteFile({ db, storage }, id);
  }
  return { ok: true };
}
