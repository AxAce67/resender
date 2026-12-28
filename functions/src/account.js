// Deletes an account with everything stored for it. Safe to run again after an interruption.
import { argon2Verify } from "hash-wasm";
import { AppwriteException, Query } from "node-appwrite";
import { DB, HttpError, decrypt, getRowOrNull, isStatus } from "./lib.js";
import { deleteWebhook } from "./connect.js";
import { deleteFile } from "./usage.js";

const OWN_TABLES = [
  "drafts",
  "templates",
  "labels",
  "filters",
  "senders",
  "contacts",
  "auto_replies",
  "deliveries",
  "push_subscriptions",
  "emails",
  "keys"
];

const ignoreMissing = (error) => {
  if (!isStatus(error, 404)) throw error;
};

const TRIES = 10;
const TRIES_WINDOW = 60 * 60_000;
// In memory, like the limits in guard.js
const tries = new Map();

function countTry(userId, now = Date.now()) {
  if (tries.size > 5000) {
    for (const [id, { start }] of tries) if (now - start >= TRIES_WINDOW) tries.delete(id);
  }
  const last = tries.get(userId);
  const current = last && now - last.start < TRIES_WINDOW ? last : { start: now, count: 0 };
  tries.set(userId, current);
  current.count += 1;
  if (current.count > TRIES) throw new HttpError(429, "tooManyTries");
}

/**
 * An open browser is not enough to delete everything, so check the password.
 * Logging in to check it would send a login alert, and could push out the oldest login
 */
export async function checkPassword(users, userId, password) {
  if (typeof password !== "string" || !password) throw new HttpError(400, "wrongPassword");
  countTry(userId);
  const { hash, password: stored } = await users.get({ userId });
  if (hash !== "argon2" || !stored) throw new Error(`Can't check a password stored as ${hash}`);
  if (!(await argon2Verify({ password, hash: stored }))) throw new HttpError(400, "wrongPassword");
  tries.delete(userId);
}

/** Returns false if there was not enough time */
async function deleteFiles({ db, storage, userId }, deadline) {
  for (const [tableId, fileIdOf] of [
    ["attachments", (row) => row.file_id],
    ["uploads", (row) => row.$id]
  ]) {
    for (;;) {
      const { rows } = await db.listRows({
        databaseId: DB,
        tableId,
        queries: [Query.equal("user_id", userId), Query.limit(20)]
      });
      if (!rows.length) break;
      await Promise.all(
        rows.map(async (row) => {
          if (fileIdOf(row)) await deleteFile({ db, storage }, fileIdOf(row));
          await db.deleteRow({ databaseId: DB, tableId, rowId: row.$id }).catch(ignoreMissing);
        })
      );
      if (Date.now() > deadline) return false;
    }
  }
  return true;
}

export async function deleteAccount(context) {
  await checkPassword(context.users, context.userId, context.body.password);
  return { isDone: await removeUser(context) };
}

/** Returns false if there was not enough time */
export async function removeUser(context) {
  const { db, users, userId, error } = context;
  const deadline = Date.now() + 15_000;

  // Without the settings, no new mail is accepted while the rest is being deleted
  const config = await getRowOrNull(db, "resend_configs", userId);
  if (config) {
    if (config.api_key) {
      await deleteWebhook(decrypt(config.api_key, userId), userId).catch((e) =>
        error(`Could not delete the webhook at Resend: ${e.message}`)
      );
    }
    await db.deleteRow({ databaseId: DB, tableId: "resend_configs", rowId: userId }).catch(ignoreMissing);
  }

  if (!(await deleteFiles(context, deadline))) return false;
  for (const tableId of OWN_TABLES) {
    await db.deleteRows({ databaseId: DB, tableId, queries: [Query.equal("user_id", userId)] });
  }
  await users.delete({ userId }).catch(ignoreMissing);
  return true;
}

async function requireOff(users, userId) {
  const { mfa } = await users.get({ userId });
  if (mfa) throw new HttpError(400, "twoStepOn");
}

/** Forgets the app of a setup that was interrupted, which the browser can't do without a code from it */
export async function resetTwoStep({ users, userId }) {
  await requireOff(users, userId);
  await users.deleteMFAAuthenticator({ userId, type: "totp" }).catch(ignoreMissing);
  return { ok: true };
}

/**
 * Codes for when the phone is lost. Appwrite keeps the old ones after two-step login is turned off,
 * and lets the browser replace them only after a fresh code, which isn't possible during setup.
 */
export async function createRecoveryCodes({ users, userId }) {
  await requireOff(users, userId);
  const { recoveryCodes } = await users.createMFARecoveryCodes({ userId }).catch((error) => {
    if (!(error instanceof AppwriteException) || error.code !== 409) throw error;
    return users.updateMFARecoveryCodes({ userId });
  });
  return { recoveryCodes };
}
