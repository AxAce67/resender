import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { AppwriteException, Client, Permission, Query, Role, Storage, TablesDB, Users } from "node-appwrite";

// Another name gives a separate place for tests, without touching real mail
export const DB = process.env.MAIL_DATABASE || "mail";
export const BUCKET = DB === "mail" ? "attachments" : `${DB}_files`;
/** Marks accounts made on the sign-up page. Only these are deleted when the address is never confirmed */
export const SIGNUP_LABEL = "signup";
export const MAX_BODY_CHARS = 2_000_000;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export class HttpError extends Error {
  constructor(status, key, ...args) {
    super(key);
    this.status = status;
    this.args = args;
  }
}

export function services(req) {
  const client = new Client()
    // Appwrite may pass an http:// endpoint, but the SDK refuses the redirect, so always use https
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT.replace(/^http:/, "https:"))
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers["x-appwrite-key"] ?? "");
  return { db: new TablesDB(client), storage: new Storage(client), users: new Users(client) };
}

export const isStatus = (error, code) => error instanceof AppwriteException && error.code === code;

export const ROW_ID = /^[a-zA-Z0-9][\w.-]{0,35}$/;

export async function getRowOrNull(db, tableId, rowId) {
  if (!ROW_ID.test(rowId)) return null;
  try {
    return await db.getRow({ databaseId: DB, tableId, rowId });
  } catch (error) {
    if (isStatus(error, 404)) return null;
    throw error;
  }
}

// The same input always gives the same ID, so a retried webhook is not stored twice.
export const stableId = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 36);

export async function createOnce(create) {
  try {
    await create();
  } catch (error) {
    if (!isStatus(error, 409)) throw error;
  }
}

// --- Encryption (AES-256-GCM). Bound to the user ID, so ciphertext moved to another user's row cannot be decrypted ---

function encryptionKey() {
  const key = Buffer.from(process.env.RESEND_CONFIG_ENC_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("RESEND_CONFIG_ENC_KEY must be 32 bytes in base64");
  return key;
}

export function encrypt(plain, userId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv).setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, data, cipher.getAuthTag()]
    .map((part) => (typeof part === "string" ? part : part.toString("base64")))
    .join(":");
}

export function decrypt(value, userId) {
  const [version, iv, data, tag] = value.split(":");
  if (version !== "v1" || !tag) throw new Error("Unknown ciphertext format");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"))
    .setAAD(Buffer.from(userId))
    .setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function resend(apiKey, path, { method = "GET", body, headers } = {}) {
  // After a dropped connection we can't know whether Resend got the request. Retry only what is safe to repeat
  const isRepeatable = method === "GET" || Boolean(headers?.["Idempotency-Key"]);
  const request = () =>
    fetch(`https://api.resend.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...headers },
      body: body && JSON.stringify(body)
    }).catch(() => null);
  let response = await request();
  if (response ? response.status === 429 : isRepeatable) {
    await wait(1100);
    response = await request();
  }
  if (!response) return { ok: false, status: 503, data: { message: { key: "resendUnreachable" } } };
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

/** Takes the address out of "Name <address>", ignoring a fake address written in the name */
export const bareAddress = (value) =>
  (String(value).match(/<([^<>]*)>\s*$/)?.[1] ?? String(value)).trim().toLowerCase();
export const senderRowId = (userId, address) => stableId(userId, "sender", address);

export const readOnly = (userId) => [Permission.read(Role.user(userId))];

export function htmlToText(html) {
  const entities = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name) => entities[name]);
}

export const makeSnippet = (text, html) =>
  Array.from((text || htmlToText(html ?? "")).replace(/\s+/g, " ").trim())
    .slice(0, 200)
    .join("");

export async function fillMessageId(db, apiKey, { $id, resend_id }) {
  const { ok, data } = await resend(apiKey, `/emails/${resend_id}`);
  if (!ok || !data.message_id) return null;
  await db.updateRow({ databaseId: DB, tableId: "emails", rowId: $id, data: { message_id: data.message_id } });
  return data.message_id;
}

export async function findByMessageIds(db, userId, messageIds) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("message_id", messageIds),
      Query.select(["$id", "thread_id", "message_id"]),
      Query.limit(100)
    ]
  });
  return messageIds.map((id) => rows.find((row) => row.message_id === id)).find(Boolean) ?? null;
}
