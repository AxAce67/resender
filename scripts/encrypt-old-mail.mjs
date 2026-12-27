// Encrypts what was stored before encryption, for people who already have a key pair (made when they log in).
// Usage: node --env-file=.env.local scripts/encrypt-old-mail.mjs <seal|erase> [--write] [user ID]
//   seal   adds encrypted copies to emails and keeps the readable columns, so that the owner can check them first
//   erase  empties the readable columns of those emails, and replaces drafts, templates and files with encrypted ones.
//          Can't be undone. The daily cleanup deletes the old files, because nothing uses them any more
// Without --write it only counts. Both can be run again after an interruption.
import { Client, ID, Permission, Query, Role, Storage, TablesDB } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { getCurrentKey } from "../functions/src/keys.js";
import { BUCKET, DB, HIDDEN_FILE } from "../functions/src/lib.js";
import { sealContent, sealEmail, sealFileInfo, sizeOf } from "../functions/src/parts.js";
import {
  createFileKey,
  createKeyPair,
  importPrivateKey,
  openFile,
  openRow,
  rowContext,
  sealFile
} from "../functions/src/seal.js";

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
const [mode, ...rest] = process.argv.slice(2);
const isWriting = rest.includes("--write");
const onlyUser = rest.find((value) => !value.startsWith("--"));
if (!["seal", "erase"].includes(mode)) throw new Error("Choose seal or erase");

const client = new Client()
  .setEndpoint(VITE_APPWRITE_ENDPOINT)
  .setProject(VITE_APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);
const db = new TablesDB(client);
const storage = new Storage(client);

async function* eachRow(tableId, userId) {
  let cursor = null;
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId,
      queries: [
        Query.equal("user_id", userId),
        Query.orderAsc("$id"),
        Query.limit(100),
        ...(cursor ? [Query.cursorAfter(cursor)] : [])
      ],
      total: false
    });
    yield* rows;
    if (rows.length < 100) return;
    cursor = rows.at(-1).$id;
  }
}

const update = (tableId, rowId, data) => db.updateRow({ databaseId: DB, tableId, rowId, data });

const contents = {
  emails: ({ subject, text_body, html_body }) => ({ subject: subject ?? "", text: text_body, html: html_body }),
  drafts: (row, files) => ({
    kind: row.kind ?? "new",
    replyToId: row.reply_to_id ?? null,
    to: row.to ?? "",
    cc: row.cc ?? "",
    bcc: row.bcc ?? "",
    subject: row.subject ?? "",
    body: row.body ?? "",
    bodyHtml: files.rename(row.body_html ?? ""),
    scheduledAt: row.scheduled_at ?? "",
    mailboxId: row.mailbox_id ?? "",
    fromLocal: row.from_local ?? "",
    attachments: JSON.parse(row.attachments || "[]").map((file) => ({ ...file, ...files.find(file.fileId) }))
  }),
  templates: ({ name, subject, body, body_html }, files) => ({
    name,
    subject,
    body,
    body_html: body_html && files.rename(body_html)
  })
};
const seals = {
  emails: (key, row, content) => sealEmail(key, row.user_id, row.$id, content),
  drafts: (key, row, content) => sealContent(key, "drafts", row.user_id, row.$id, content),
  templates: (key, row, content) => sealContent(key, "templates", row.user_id, row.$id, content)
};
const readable = {
  emails: ["subject", "snippet", "text_body", "html_body", "search_text"],
  drafts: [
    "kind",
    "reply_to_id",
    "to",
    "cc",
    "bcc",
    "subject",
    "body",
    "body_html",
    "scheduled_at",
    "mailbox_id",
    "from_local"
  ],
  templates: ["subject", "body", "body_html"]
};

const types = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
const typeOf = (name) => types[name.split(".").at(-1).toLowerCase()] ?? "application/octet-stream";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Nobody but the owner can open the real copy, so prove with a key pair of our own that this content survives the trip
const trial = await createKeyPair();
const trialKey = await importPrivateKey(trial.privateKey);
async function check(tableId, row, content) {
  const copy = await seals[tableId]({ id: "trial", publicKey: trial.publicKey }, row, content);
  const read = await openRow(trialKey, rowContext(tableId, row.user_id, row.$id), copy);
  if (tableId !== "emails") return same(await read("body"), JSON.parse(JSON.stringify(content)));
  const [head, words, html] = [await read("head"), await read("words"), content.html ? await read("body") : null];
  return same([head.subject, words.text, html], [content.subject, content.text || null, content.html || null]);
}

/** A stored file is replaced by an encrypted one, which gets a new ID */
function createFiles(userId, count) {
  const done = new Map();
  async function replace(fileId, type) {
    if (!done.has(fileId)) {
      const bytes = new Uint8Array(await storage.getFileDownload({ bucketId: BUCKET, fileId }));
      const key = createFileKey();
      const sealed = await sealFile(key, bytes);
      const id = ID.unique();
      await db.createRow({
        databaseId: DB,
        tableId: "uploads",
        rowId: id,
        data: { user_id: userId, size: sealed.length },
        permissions: []
      });
      await storage.createFile({
        bucketId: BUCKET,
        fileId: id,
        file: InputFile.fromBuffer(Buffer.from(sealed), "file"),
        permissions: [Permission.read(Role.user(userId))]
      });
      const stored = new Uint8Array(await storage.getFileDownload({ bucketId: BUCKET, fileId: id }));
      if (!Buffer.from(await openFile(key, stored)).equals(Buffer.from(bytes)))
        throw new Error(`File ${fileId} differs`);
      done.set(fileId, { fileId: id, key, type, size: sealed.length });
      count("files");
    }
    return done.get(fileId);
  }
  return {
    replace,
    find: (id) => {
      const { size: _size, ...file } = done.get(id) ?? { fileId: id, key: null, type: "" };
      return file;
    },
    rename: (html) => [...done].reduce((text, [from, { fileId }]) => text.replaceAll(from, fileId), html)
  };
}

const isReadable = (tableId, row) => readable[tableId].some((name) => row[name] !== null);
const emptied = (tableId) => ({
  ...Object.fromEntries(readable[tableId].map((name) => [name, null])),
  ...(tableId === "templates" && { name: "-" })
});

async function sealRowOf(tableId, key, row, files, others = {}) {
  const content = contents[tableId](row, files);
  if (!(await check(tableId, row, content))) throw new Error(`${tableId}/${row.$id} differs`);
  const columns = await seals[tableId](key, row, content);
  await update(tableId, row.$id, { ...columns, ...others, size: sizeOf(columns) });
  const saved = await db.getRow({ databaseId: DB, tableId, rowId: row.$id });
  if (Object.entries(columns).some(([name, value]) => saved[name] !== value)) {
    throw new Error(`${tableId}/${row.$id} was not saved whole`);
  }
}

async function sealAll(userId, key, count) {
  for await (const row of eachRow("emails", userId)) {
    if (row.sealed_key) continue;
    count("emails");
    if (isWriting) await sealRowOf("emails", key, row);
  }
}

async function eraseAll(userId, key, count) {
  const files = createFiles(userId, count);
  // Before the attachments: a draft may use a file of an email, which has to stay until both are done
  for (const tableId of ["drafts", "templates"]) {
    for await (const row of eachRow(tableId, userId)) {
      if (row.sealed_key) continue;
      count(tableId);
      if (!isWriting) continue;
      const listed = tableId === "drafts" ? JSON.parse(row.attachments || "[]") : [];
      for (const { fileId, filename } of listed) await files.replace(fileId, typeOf(filename));
      const ids = listed.map(({ fileId }) => files.find(fileId).fileId);
      await sealRowOf(tableId, key, row, files, { ...emptied(tableId), attachments: JSON.stringify(ids) });
    }
  }
  for await (const row of eachRow("attachments", userId)) {
    if (row.sealed_key) continue;
    count("attachments");
    if (!isWriting) continue;
    const { filename, mime_type: type, content_id: contentId } = row;
    const file = row.file_id ? await files.replace(row.file_id, type) : null;
    await update("attachments", row.$id, {
      ...(await sealFileInfo(key, userId, row.$id, { filename, type, contentId, fileKey: file?.key ?? null })),
      ...HIDDEN_FILE,
      ...(file && { file_id: file.fileId, size: file.size })
    });
  }
  for await (const row of eachRow("emails", userId)) {
    if (!row.sealed_key) count("emails left alone, run seal first");
    else if (isReadable("emails", row)) {
      count("emails");
      if (isWriting) await update("emails", row.$id, emptied("emails"));
    }
  }
}

const { rows: owners } = await db.listRows({
  databaseId: DB,
  tableId: "keys",
  queries: [Query.equal("is_current", true), Query.select(["user_id"]), Query.limit(5000)],
  total: false
});
console.log(`${mode} in "${DB}"${isWriting ? "" : ", only counting"}`);
for (const userId of new Set(owners.map(({ user_id }) => user_id))) {
  if (onlyUser && userId !== onlyUser) continue;
  const counts = {};
  const count = (name) => (counts[name] = (counts[name] ?? 0) + 1);
  await (mode === "seal" ? sealAll : eraseAll)(userId, await getCurrentKey(db, userId), count);
  console.log(userId, counts);
}
