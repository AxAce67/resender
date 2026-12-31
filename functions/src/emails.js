import { Query } from "node-appwrite";
import { deleteUnusedFiles } from "./file-references.js";
import { DB, HttpError, isStatus } from "./lib.js";
import { requireOwn } from "./rules.js";

const FOLDERS = ["inbox", "sent", "snoozed", "archive", "spam", "trash"];

export async function updateEmails({ db, userId, body }) {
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

export async function deleteForever({ db, storage, userId, body }) {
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
    const files = await Promise.all(rows.map(({ $id }) => removeLinks(db, userId, $id)));
    await deleteUnusedFiles({ db, storage, userId }, files.flat());
    await Promise.all(rows.map(({ $id }) => removeRow(db, "emails", $id)));
    if (Date.now() > deadline) return { isDone: false };
  }
}

async function removeRow(db, tableId, rowId) {
  try {
    await db.deleteRow({ databaseId: DB, tableId, rowId });
  } catch (error) {
    if (!isStatus(error, 404)) throw error;
  }
}

// Delete the email last so an interrupted operation can be retried.
async function removeLinks(db, userId, emailId) {
  const files = [];
  for (const tableId of ["attachments", "deliveries"]) {
    for (;;) {
      const { rows } = await db.listRows({
        databaseId: DB,
        tableId,
        queries: [Query.equal("email_id", emailId), Query.equal("user_id", userId), Query.limit(500)],
        total: false
      });
      for (const row of rows) {
        await removeRow(db, tableId, row.$id);
        if (row.file_id) files.push(row.file_id);
      }
      if (rows.length < 500) break;
    }
  }
  return files;
}
