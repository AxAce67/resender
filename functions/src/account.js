// Deletes an account with everything stored for it. Safe to run again after an interruption.
import { Account, AppwriteException, Client, Query } from "node-appwrite";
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

/** An open browser is not enough to delete everything, so ask Appwrite whether the password is right */
export async function checkPassword(users, userId, password) {
  if (typeof password !== "string" || !password) throw new HttpError(400, "wrongPassword");
  const { email } = await users.get({ userId });
  const guest = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT.replace(/^http:/, "https:"))
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID);
  try {
    const session = await new Account(guest).createEmailPasswordSession({ email, password });
    await users.deleteSession({ userId, sessionId: session.$id });
  } catch (error) {
    if (!(error instanceof AppwriteException)) throw error;
    if (error.code === 429) throw new HttpError(429, "tooManyTries");
    if (error.code === 400 || error.code === 401) throw new HttpError(400, "wrongPassword");
    throw error;
  }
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
