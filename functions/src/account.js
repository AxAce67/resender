// Deletes an account with everything stored for it. Safe to run again after an interruption.
import { Account, AppwriteException, Client, Permission, Query, Role } from "node-appwrite";
import { BUCKET, DB, HttpError, decrypt, getRowOrNull, isStatus } from "./lib.js";
import { deleteWebhook } from "./connect.js";
import { draftFiles } from "./usage.js";

const OWN_TABLES = [
  "drafts",
  "templates",
  "labels",
  "filters",
  "senders",
  "deliveries",
  "push_subscriptions",
  "emails"
];

const ignoreMissing = (error) => {
  if (!isStatus(error, 404)) throw error;
};

/** An open browser is not enough to delete everything, so ask Appwrite whether the password is right */
async function checkPassword(users, userId, password) {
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

async function deleteDraftFiles({ db, storage, userId }) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "drafts",
    queries: [Query.equal("user_id", userId), Query.select(["$id", "attachments"]), Query.limit(1000)]
  });
  for (const { fileId } of rows.flatMap(draftFiles)) {
    const file = await storage.getFile({ bucketId: BUCKET, fileId }).catch(() => null);
    if (!file?.$permissions.includes(Permission.read(Role.user(userId)))) continue;
    await storage.deleteFile({ bucketId: BUCKET, fileId }).catch(ignoreMissing);
  }
}

/** Returns false if there was not enough time */
async function deleteAttachments({ db, storage, userId }, deadline) {
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "attachments",
      queries: [Query.equal("user_id", userId), Query.select(["$id", "file_id"]), Query.limit(20)]
    });
    if (!rows.length) return true;
    await Promise.all(
      rows.map(async ({ $id, file_id }) => {
        if (file_id) await storage.deleteFile({ bucketId: BUCKET, fileId: file_id }).catch(ignoreMissing);
        await db.deleteRow({ databaseId: DB, tableId: "attachments", rowId: $id }).catch(ignoreMissing);
      })
    );
    if (Date.now() > deadline) return false;
  }
}

export async function deleteAccount(context) {
  const { db, users, userId, body, error } = context;
  const deadline = Date.now() + 15_000;
  await checkPassword(users, userId, body.password);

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

  if (!(await deleteAttachments(context, deadline))) return { isDone: false };
  await deleteDraftFiles(context);
  for (const tableId of OWN_TABLES) {
    await db.deleteRows({ databaseId: DB, tableId, queries: [Query.equal("user_id", userId)] });
  }
  await users.delete({ userId }).catch(ignoreMissing);
  return { isDone: true };
}
