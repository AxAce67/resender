// Contacts that the user saved. Like the other tables, the browser reads them directly but saves them here.
import { Query } from "node-appwrite";
import { DB, HttpError, bareAddress, getRowOrNull, isStatus, readOnly, stableId } from "./lib.js";

const MAX_CONTACTS = 2000;
const ADDRESS = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

/** Derived from the address, so an address can't be saved twice */
export const contactRowId = (userId, address) => stableId(userId, "contact", address);

const remove = (db, rowId) =>
  db.deleteRow({ databaseId: DB, tableId: "contacts", rowId }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });

export async function saveContact({ db, userId, body }) {
  const address = bareAddress(body.address ?? "");
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (address.length > 320 || !ADDRESS.test(address)) throw new HttpError(400, "badAddress");
  if (name.length > 100 || note.length > 500) throw new HttpError(400, "contactTooLong");

  const rowId = contactRowId(userId, address);
  const current = body.id ? await getRowOrNull(db, "contacts", String(body.id)) : null;
  if (body.id && current?.user_id !== userId) throw new HttpError(404, "contactNotFound");
  if (current?.$id !== rowId && (await getRowOrNull(db, "contacts", rowId))) throw new HttpError(400, "contactTaken");
  if (!current) {
    const { total } = await db.listRows({
      databaseId: DB,
      tableId: "contacts",
      queries: [Query.equal("user_id", userId), Query.select(["$id"]), Query.limit(1)]
    });
    if (total >= MAX_CONTACTS) throw new HttpError(400, "tooManyContacts", MAX_CONTACTS);
  }
  await db.upsertRow({
    databaseId: DB,
    tableId: "contacts",
    rowId,
    data: { user_id: userId, address, name, note },
    permissions: readOnly(userId)
  });
  if (current && current.$id !== rowId) await remove(db, current.$id);
  return { id: rowId };
}

export async function deleteContact({ db, userId, body }) {
  const row = await getRowOrNull(db, "contacts", String(body.id ?? ""));
  if (row?.user_id === userId) await remove(db, row.$id);
  return { ok: true };
}
