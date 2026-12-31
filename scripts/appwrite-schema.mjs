// Adds missing schema objects, reconciles permissions and allows room for encrypted files.
// Usage: npm run appwrite:schema
import { MAX_FILE_BYTES } from "../functions/src/lib.js";
import { FILE_OVERHEAD } from "../functions/src/seal.js";
import { AppwriteException, Client, Storage, TablesDB } from "node-appwrite";

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!VITE_APPWRITE_ENDPOINT || !VITE_APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  throw new Error("Set the Appwrite connection values in .env.local");
}

const client = new Client()
  .setEndpoint(VITE_APPWRITE_ENDPOINT)
  .setProject(VITE_APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);
const db = new TablesDB(client);
const storage = new Storage(client);
const databaseId = process.env.MAIL_DATABASE || "mail";
const bucketId = databaseId === "mail" ? "attachments" : `${databaseId}_files`;

const varchar = (key, size, opts = {}) => ({ method: "createVarcharColumn", key, size, required: false, ...opts });
const text = (key) => ({ method: "createTextColumn", key, required: false });
const mediumtext = (key) => ({ method: "createMediumtextColumn", key, required: false });
const datetime = (key, opts = {}) => ({ method: "createDatetimeColumn", key, required: false, ...opts });
const bool = (key) => ({ method: "createBooleanColumn", key, required: false, xdefault: false });
const required = { required: true };
// What only the owner can open. See functions/src/seal.js
const sealed = (...parts) => [
  text("sealed_key"),
  varchar("key_id", 36),
  ...parts.map((part) => mediumtext(`sealed_${part}`))
];
const array = { array: true };

const tables = [
  {
    tableId: "rate_windows",
    name: "Request counters",
    rowSecurity: false,
    columns: [{ method: "createIntegerColumn", key: "calls", required: true, min: 0 }],
    indexes: []
  },
  {
    // One row per key pair. The private key is locked with the password and the recovery code, which the server never sees
    tableId: "keys",
    name: "Keys",
    rowSecurity: false,
    columns: [
      varchar("user_id", 36, required),
      varchar("public_key", 128, required),
      varchar("by_password", 512),
      varchar("by_recovery", 512),
      // An older private key, locked with the pair that came after it
      text("by_next"),
      bool("is_current")
    ],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    // Row ID = user ID. No permissions are set, so only the server, with its API key, can read or write it.
    tableId: "resend_configs",
    name: "Resend configs",
    rowSecurity: false,
    columns: [
      text("api_key"),
      text("webhook_secret"),
      { method: "createIntegerColumn", key: "key_version", required: false, xdefault: 1 },
      varchar("domains", 253, array),
      mediumtext("mailboxes"),
      mediumtext("vacation")
    ],
    indexes: []
  },
  {
    // Only the server creates rows. The owner gets read / update / delete on each row.
    tableId: "emails",
    name: "Emails",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("resend_id", 64),
      varchar("message_id", 998),
      varchar("thread_id", 36),
      varchar("in_reply_to", 998),
      varchar("references", 998, array),
      varchar("from_address", 512, required),
      varchar("to_addresses", 512, array),
      varchar("cc_addresses", 512, array),
      varchar("bcc_addresses", 512, array),
      // The actual delivery address (received_for). With Bcc or forwarding, "to" does not show your address
      varchar("delivered_to", 512, array),
      varchar("mailboxes", 16, array),
      // Where the sender wants replies to go, if not to from_address
      varchar("reply_to", 512, array),
      text("subject"),
      varchar("snippet", 256),
      mediumtext("text_body"),
      mediumtext("html_body"),
      // The words of an email that has only HTML, so that search finds it
      mediumtext("search_text"),
      varchar("folder", 36, required),
      bool("is_read"),
      bool("is_starred"),
      bool("has_attachments"),
      datetime("date", required),
      datetime("sorted_at", required),
      datetime("scheduled_at"),
      datetime("snoozed_until"),
      varchar("auth_result", 20),
      varchar("labels", 36, array),
      varchar("delivery", 16),
      // To and Cc joined into one string, because arrays can't be searched by substring
      text("recipients"),
      text("unsubscribe"),
      varchar("spam_reason", 40),
      ...sealed("head", "words", "body"),
      // Bytes of the sealed parts, for the storage limit
      { method: "createIntegerColumn", key: "size", required: false, min: 0 }
    ],
    indexes: [
      { key: "user_folder_sorted", columns: ["user_id", "folder", "sorted_at"], orders: ["asc", "asc", "desc"] },
      { key: "user_starred_sorted", columns: ["user_id", "is_starred", "sorted_at"], orders: ["asc", "asc", "desc"] },
      { key: "folder_snoozed", columns: ["folder", "snoozed_until"], orders: ["asc", "asc"] },
      { key: "user_thread", columns: ["user_id", "thread_id"], orders: ["asc", "asc"] },
      { key: "user_message", columns: ["user_id", "message_id"], orders: ["asc", "asc"], lengths: [36, 255] }
    ]
  },
  {
    tableId: "labels",
    name: "Labels",
    rowSecurity: true,
    columns: [varchar("user_id", 36, required), varchar("name", 40, required), varchar("color", 7, required)],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    tableId: "filters",
    name: "Filters",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("from_text", 200),
      varchar("to_text", 200),
      varchar("subject_text", 200),
      varchar("body_text", 200),
      varchar("except_text", 200),
      varchar("mailbox_id", 16),
      bool("has_file"),
      varchar("label_id", 36),
      bool("star"),
      bool("archive"),
      bool("trash"),
      bool("mark_read")
    ],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    // Per-sender decisions. Read with server privileges when mail arrives, so only the server may write them.
    tableId: "senders",
    name: "Senders",
    rowSecurity: true,
    columns: [varchar("user_id", 36, required), varchar("address", 320, required), varchar("rule", 16, required)],
    indexes: [{ key: "user_rule", columns: ["user_id", "rule"], orders: ["asc", "asc"] }]
  },
  {
    tableId: "contacts",
    name: "Contacts",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("address", 320, required),
      varchar("name", 100),
      varchar("note", 500)
    ],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    // When an automatic reply last went to someone. The row ID stands for the address. Accessed only by the server
    tableId: "auto_replies",
    name: "Automatic replies",
    rowSecurity: false,
    columns: [varchar("user_id", 36, required), datetime("sent_at", required)],
    indexes: [{ key: "user_sent", columns: ["user_id", "sent_at"], orders: ["asc", "desc"] }]
  },
  {
    tableId: "drafts",
    name: "Drafts",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("kind", 16),
      varchar("reply_to_id", 36),
      text("to"),
      text("cc"),
      text("bcc"),
      text("subject"),
      mediumtext("body"),
      mediumtext("body_html"),
      text("attachments"),
      varchar("scheduled_at", 32),
      varchar("mailbox_id", 16),
      varchar("from_local", 64),
      ...sealed("body"),
      { method: "createIntegerColumn", key: "size", required: false, min: 0 }
    ],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    tableId: "templates",
    name: "Templates",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("name", 60, required),
      text("subject"),
      mediumtext("body"),
      mediumtext("body_html"),
      // IDs of the files that the text uses, for the daily cleanup
      text("attachments"),
      ...sealed("body"),
      { method: "createIntegerColumn", key: "size", required: false, min: 0 }
    ],
    indexes: [{ key: "user_name", columns: ["user_id", "name"], orders: ["asc", "asc"] }]
  },
  {
    tableId: "deliveries",
    name: "Deliveries",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("email_id", 36, required),
      varchar("address", 320, required),
      varchar("status", 16, required),
      varchar("reason", 32),
      varchar("detail", 1000)
    ],
    indexes: [
      { key: "email", columns: ["email_id"], orders: ["asc"] },
      { key: "user", columns: ["user_id"], orders: ["asc"] }
    ]
  },
  {
    // Where to send push notifications while the page is closed. One row per browser, accessed only by the server
    tableId: "push_subscriptions",
    name: "Push subscriptions",
    rowSecurity: false,
    columns: [
      varchar("user_id", 36, required),
      text("endpoint"),
      varchar("p256dh", 128, required),
      varchar("auth", 64, required),
      varchar("lang", 8)
    ],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    // Files uploaded by the user (the row ID is the file ID), and space held while something is being saved
    tableId: "uploads",
    name: "Uploads",
    rowSecurity: true,
    columns: [varchar("user_id", 36, required), { method: "createIntegerColumn", key: "size", required: true, min: 0 }],
    indexes: [{ key: "user", columns: ["user_id"], orders: ["asc"] }]
  },
  {
    tableId: "attachments",
    name: "Attachments",
    rowSecurity: true,
    columns: [
      varchar("user_id", 36, required),
      varchar("email_id", 36, required),
      varchar("file_id", 36),
      varchar("filename", 512, required),
      varchar("mime_type", 255, required),
      { method: "createIntegerColumn", key: "size", required: true, min: 0 },
      varchar("content_id", 255),
      ...sealed("head")
    ],
    indexes: [
      { key: "user", columns: ["user_id"], orders: ["asc"] },
      { key: "email", columns: ["email_id"], orders: ["asc"] },
      { key: "file", columns: ["file_id"], orders: ["asc"] }
    ]
  }
];

async function ensure(label, get, create) {
  try {
    return await get();
  } catch (error) {
    if (!(error instanceof AppwriteException) || error.code !== 404) throw error;
    console.log(`Created: ${label}`);
    return create();
  }
}

async function waitUntilReady(tableId, list, kind) {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const items = (await list())[kind];
    const failed = items.filter((item) => ["failed", "stuck"].includes(item.status));
    if (failed.length) {
      throw new Error(`${tableId}: failed to create: ${failed.map((f) => `${f.key} ${f.error ?? ""}`).join(", ")}`);
    }
    if (items.every((item) => item.status === "available")) return;
    if (Date.now() > deadline) throw new Error(`${tableId}: ${kind} not ready within 60 seconds`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

await ensure(
  `database ${databaseId}`,
  () => db.get({ databaseId }),
  () => db.create({ databaseId, name: databaseId === "mail" ? "Mail" : databaseId })
);

for (const { tableId, name, rowSecurity, columns, indexes } of tables) {
  const target = { databaseId, tableId };
  const table = await ensure(
    `table ${tableId}`,
    () => db.getTable(target),
    () => db.createTable({ ...target, name, rowSecurity, permissions: [] })
  );
  // Only the server may create rows. Older versions let the browser do it
  if (table.$permissions.length || table.rowSecurity !== rowSecurity) {
    await db.updateTable({ ...target, name, rowSecurity, permissions: [] });
    console.log(`Closed: table ${tableId}`);
  }

  for (const { method, ...column } of columns) {
    await ensure(
      `  column ${tableId}.${column.key}`,
      () => db.getColumn({ ...target, key: column.key }),
      () => db[method]({ ...target, ...column })
    );
  }
  await waitUntilReady(tableId, () => db.listColumns(target), "columns");

  for (const index of indexes) {
    await ensure(
      `  index ${tableId}.${index.key}`,
      () => db.getIndex({ ...target, key: index.key }),
      () => db.createIndex({ ...target, type: "key", ...index })
    );
  }
  await waitUntilReady(tableId, () => db.listIndexes(target), "indexes");
}

const storedLimit = MAX_FILE_BYTES + FILE_OVERHEAD;
const bucket = {
  bucketId,
  name: databaseId === "mail" ? "Attachments" : bucketId,
  permissions: [],
  fileSecurity: true
};
const { $permissions, ...current } = await ensure(
  "bucket attachments",
  () => storage.getBucket({ bucketId }),
  () => storage.createBucket({ ...bucket, maximumFileSize: storedLimit })
);
// Only migrate the old default. Keep any custom limits set by the operator.
const oldLimit = current.maximumFileSize === MAX_FILE_BYTES;
if ($permissions.length || !current.fileSecurity || oldLimit) {
  const { enabled, maximumFileSize, allowedFileExtensions, compression, encryption, antivirus } = current;
  await storage.updateBucket({
    ...bucket,
    enabled,
    maximumFileSize: oldLimit ? storedLimit : maximumFileSize,
    allowedFileExtensions,
    compression,
    encryption,
    antivirus
  });
  console.log("Updated: bucket attachments");
}
console.log("Done: the schema is up to date");
