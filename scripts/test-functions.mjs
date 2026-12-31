// The wake-up job visits the whole database. Always give it a new, disposable database.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client, TablesDB, Storage } from "node-appwrite";

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!VITE_APPWRITE_ENDPOINT || !VITE_APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  throw new Error("Set the Appwrite connection values in .env.local");
}
const client = new Client().setEndpoint(VITE_APPWRITE_ENDPOINT).setProject(VITE_APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY);
const db = new TablesDB(client);
const storage = new Storage(client);
const databaseId = "qa_" + randomBytes(10).toString("hex");
const bucketId = databaseId + "_files";
const run = (...args) => execFileSync(process.execPath, args, {
  env: { ...process.env, MAIL_DATABASE: databaseId },
  stdio: "inherit"
});

// Only remove resources whose creation succeeded in this run.
console.log("Creating temporary database", databaseId);
await db.create({ databaseId, name: databaseId });
try {
  await storage.createBucket({ bucketId, name: bucketId, permissions: [], fileSecurity: true, maximumFileSize: 25 * 1024 * 1024 });
  try {
    run("scripts/appwrite-schema.mjs");
    run("--test", "functions/test/functions.test.mjs");
  } finally {
    await storage.deleteBucket({ bucketId });
  }
} finally {
  await db.delete({ databaseId });
}
console.log("Removed temporary bucket and database", databaseId);
