import { Query } from "node-appwrite";
import { deleteFile, rowPages } from "./usage.js";

const PAGE = 100;

// Check every page. Many forwarded messages can reference the same file.
export async function findUnused(db, files) {
  const unused = new Set(files.map(({ id }) => id));
  for (let i = 0; i < files.length; i += PAGE) {
    const ids = files.slice(i, i + PAGE).map(({ id }) => id);
    const filters = [Query.equal("file_id", ids)];
    for await (const rows of rowPages(db, "attachments", filters, ["file_id"], PAGE)) {
      for (const row of rows) unused.delete(row.file_id);
      if (ids.every((id) => !unused.has(id))) break;
    }
  }

  const byOwner = new Map();
  for (const { id, owners } of files) {
    if (!unused.has(id)) continue;
    for (const userId of owners) {
      if (!byOwner.has(userId)) byOwner.set(userId, new Set());
      byOwner.get(userId).add(id);
    }
  }
  for (const [userId, ids] of byOwner) {
    for (const table of ["drafts", "templates"]) {
      if (!ids.size) break;
      const filters = [Query.equal("user_id", userId)];
      for await (const rows of rowPages(db, table, filters, ["attachments", "body_html"], PAGE)) {
        // Encrypted rows list IDs. Older rows may only mention the file in HTML or malformed JSON.
        for (const { attachments, body_html } of rows) {
          for (const id of ids) {
            if (attachments?.includes(id) || body_html?.includes(id)) {
              unused.delete(id);
              ids.delete(id);
            }
          }
        }
        if (!ids.size) break;
      }
    }
  }
  return unused;
}

// The caller verifies ownership via the upload claim or the email's attachment rows.
export async function deleteUnusedFiles({ db, storage, userId }, ids) {
  const files = [...new Set(ids)].map((id) => ({ id, owners: [userId] }));
  for (const id of await findUnused(db, files)) await deleteFile({ db, storage }, id);
}
