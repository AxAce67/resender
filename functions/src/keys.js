// Each person's key pairs. The private keys arrive locked, and the server can't open them. See seal.js
import { Query } from "node-appwrite";
import { checkPassword } from "./account.js";
import { sizeOf } from "./parts.js";
import { DB, HttpError, ROW_ID, getRowOrNull, isStatus } from "./lib.js";

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const isBase64 = (value, max) => typeof value === "string" && value.length <= max && BASE64.test(value);

export async function listKeys(db, userId) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "keys",
    queries: [Query.equal("user_id", userId), Query.orderDesc("$createdAt"), Query.limit(100)]
  });
  return rows;
}

/** The newest one wins if saving a new pair was interrupted halfway. null: nothing is encrypted for this person yet */
export async function getCurrentKey(db, userId) {
  const row = (await listKeys(db, userId)).find((key) => key.is_current);
  return row ? { id: row.$id, publicKey: row.public_key } : null;
}

/** For anything that can only be saved encrypted */
export async function requireCurrentKey(db, userId) {
  const key = await getCurrentKey(db, userId);
  if (!key) throw new HttpError(409, "keysChanged");
  return key;
}

const MAX_SEALED = 8 * 1024 * 1024;

/** What the browser encrypted. The server can only check that it looks right and was made for the current key */
export function takeSealed(body, key, required, optional = []) {
  if (body?.key_id !== key.id) throw new HttpError(409, "keysChanged");
  const columns = { key_id: key.id };
  for (const name of ["key", ...required, ...optional]) {
    const value = body[`sealed_${name}`];
    if (value === undefined && optional.includes(name)) continue;
    if (!isBase64(value, name === "key" ? 512 : MAX_SEALED)) throw new HttpError(400, "badRequest");
    columns[`sealed_${name}`] = value;
  }
  return { columns, size: sizeOf(columns) };
}

export async function readKeys({ db, userId }) {
  const rows = await listKeys(db, userId);
  const current = rows.find((row) => row.is_current);
  return {
    keys: rows.map((row) => ({
      id: row.$id,
      publicKey: row.public_key,
      byPassword: row.by_password,
      byRecovery: row.by_recovery,
      byNext: row.by_next,
      isCurrent: row === current
    }))
  };
}

/** The first pair, or a new one for someone who can't open the old one any more */
export async function createKey({ db, users, userId, body }) {
  const { id, publicKey, byPassword, byRecovery = null, replaces = null } = body;
  if (
    typeof id !== "string" ||
    !ROW_ID.test(id) ||
    !isBase64(publicKey, 128) ||
    !isBase64(byPassword, 512) ||
    // Making a recovery key can wait
    !(byRecovery === null || isBase64(byRecovery, 512))
  ) {
    throw new HttpError(400, "badRequest");
  }
  const rows = await listKeys(db, userId);
  const current = rows.find((row) => row.is_current);
  if (current?.$id === id) return { ok: true };
  if ((current?.$id ?? null) !== replaces) throw new HttpError(409, "keysChanged");
  if (current) await checkPassword(users, userId, body.password);
  await db
    .createRow({
      databaseId: DB,
      tableId: "keys",
      rowId: id,
      data: {
        user_id: userId,
        public_key: publicKey,
        by_password: byPassword,
        by_recovery: byRecovery,
        is_current: true
      },
      permissions: []
    })
    .catch((error) => {
      throw isStatus(error, 409) ? new HttpError(409, "keysChanged") : error;
    });
  for (const row of rows.filter(({ is_current }) => is_current)) {
    await db.updateRow({ databaseId: DB, tableId: "keys", rowId: row.$id, data: { is_current: false } });
  }
  return { ok: true };
}

async function requireKey({ db, userId, body }) {
  const row = typeof body.id === "string" ? await getRowOrNull(db, "keys", body.id) : null;
  if (row?.user_id !== userId) throw new HttpError(404, "keyNotFound");
  return row;
}

/** After the password changed, or for a new recovery key */
export async function relockKey(context) {
  const { db, users, userId, body } = context;
  const data = {};
  if (body.byPassword !== undefined) data.by_password = body.byPassword;
  if (body.byRecovery !== undefined) data.by_recovery = body.byRecovery;
  const values = Object.values(data);
  if (!values.length || !values.every((value) => isBase64(value, 512))) throw new HttpError(400, "badRequest");
  const row = await requireKey(context);
  if (!row.is_current) throw new HttpError(409, "keysChanged");
  await checkPassword(users, userId, body.password);
  await db.updateRow({ databaseId: DB, tableId: "keys", rowId: row.$id, data });
  return { ok: true };
}

/** Lets the current key open an older one, so that the password and the recovery key only have to open the current one */
export async function chainKey(context) {
  const { byNext } = context.body;
  if (typeof byNext !== "string" || !byNext || byNext.length > 4000) throw new HttpError(400, "badRequest");
  const row = await requireKey(context);
  if (row.is_current) throw new HttpError(409, "keysChanged");
  // Never overwritten, so nobody with an open browser can lock the owner out
  if (row.by_next) return { ok: true };
  await context.db.updateRow({ databaseId: DB, tableId: "keys", rowId: row.$id, data: { by_next: byNext } });
  return { ok: true };
}
