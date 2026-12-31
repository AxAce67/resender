import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBatches, finishDeletion } from "../../src/lib/mail-batches.ts";
import api from "../src/api.js";
import { deleteForever } from "../src/emails.js";
import { deleteUploads } from "../src/files.js";
import { clean } from "../src/clean.js";
import { getUsage } from "../src/usage.js";

// Only the operations used by deletion and quota checks. No Appwrite connection.
function fixture(tables) {
  const deleted = [];
  const db = {
    async getRow({ tableId, rowId }) {
      return tables[tableId].find((row) => row.$id === rowId);
    },
    async listRows({ tableId, queries }) {
      let rows = tables[tableId] ?? [];
      let limit = 25;
      for (const query of queries) {
        const { method, attribute, values } = JSON.parse(query);
        if (method === "equal") rows = rows.filter((row) => values.includes(row[attribute]));
        else if (method === "limit") limit = values[0];
        else if (method === "cursorAfter") {
          const index = rows.findIndex((row) => row.$id === values[0]);
          assert.ok(index >= 0);
          rows = rows.slice(index + 1);
        } else assert.equal(method, "select");
      }
      return { rows: rows.slice(0, limit) };
    },
    async deleteRow({ tableId, rowId }) {
      tables[tableId] = (tables[tableId] ?? []).filter((row) => row.$id !== rowId);
    }
  };
  const storage = { async deleteFile({ fileId }) { deleted.push(fileId); } };
  return { db, storage, deleted, userId: "alice" };
}

const owned = ($id) => ({ $id, user_id: "alice" });

test("discarding uploads respects ownership, shared files and both draft formats", async () => {
  const ids = ["loose", "shared", "draft", "legacy", "template", "foreign"];
  const tables = {
    uploads: [...ids.slice(0, -1).map(owned), { $id: "foreign", user_id: "bob" }],
    attachments: [{ file_id: "shared" }],
    drafts: [
      { ...owned("a"), attachments: '["draft"]' },
      { ...owned("b"), attachments: "invalid", body_html: '<img src="cid:legacy">' }
    ],
    templates: [{ ...owned("c"), attachments: '["template"]' }]
  };
  const context = fixture(tables);
  await deleteUploads({ ...context, body: { ids: [...ids, "loose"] } });
  assert.deepEqual(context.deleted, ["loose"]);
  assert.deepEqual(tables.uploads.map((row) => row.$id), ids.slice(1));
});

test("permanent deletion keeps template images and other users' mail", async () => {
  const tables = {
    emails: [
      { ...owned("a"), folder: "trash" },
      { ...owned("b"), folder: "inbox" },
      { $id: "c", user_id: "bob", folder: "spam" }
    ],
    attachments: ["image", "unused", "unused"].map((file_id, i) => ({
      ...owned(String(i)), email_id: "a", file_id
    })),
    templates: [{ ...owned("t"), body_html: '<img src="cid:image">' }]
  };
  const context = fixture(tables);
  assert.deepEqual(await deleteForever({ ...context, body: { ids: ["a", "b", "c"] } }), { isDone: true });
  assert.deepEqual(context.deleted, ["unused"]);
  assert.deepEqual(tables.emails.map((row) => row.$id), ["b", "c"]);
  assert.equal(tables.attachments.length, 0);
});

test("cleanup checks subsequent attachment and draft pages before deleting", async () => {
  const rows = Array.from({ length: 100 }, (_, i) => owned(String(i)));
  const context = fixture({
    attachments: [...rows.map((row) => ({ ...row, file_id: "first" })), { file_id: "last" }],
    drafts: [...rows, { ...owned("end"), attachments: '["saved"]' }]
  });
  const files = ["first", "last", "saved", "loose"].map(($id) => ({ $id, $permissions: ['read("user:alice")'] }));
  assert.equal(await clean(context, files, 0), 1);
  assert.deepEqual(context.deleted, ["loose"]);
});

test("failed reference lookup leaves storage intact", async () => {
  const context = fixture({ uploads: [owned("x")] });
  context.db.listRows = async () => { throw new Error("offline"); };
  await assert.rejects(deleteUploads({ ...context, body: { ids: ["x"] } }), /offline/);
  assert.deepEqual(context.deleted, []);
});

test("storage usage counts a shared upload once and skips other owners", async () => {
  const context = fixture({
    uploads: [{ ...owned("file"), size: 11 }],
    attachments: ["a", "b"].map((id) => ({ ...owned(id), file_id: "file", size: 10 })),
    emails: [{ ...owned("a"), size: 3 }, { user_id: "bob", size: 50 }]
  });
  assert.equal((await getUsage(context)).used, 13);
});

test("deletion retries an unfinished selection before committing it", async () => {
  const events = [];
  let pending = true;
  await applyBatches(Array.from({ length: 101 }, (_, i) => String(i)), (batch) =>
    finishDeletion(async () => {
      events.push("request " + batch.length);
      const isDone = !pending;
      pending = false;
      return { isDone };
    }), (batch) => events.push("commit " + batch.length));
  assert.deepEqual(events, ["request 100", "request 100", "commit 100", "request 1", "commit 1"]);
});

test("a failed batch does not hide the already confirmed changes", async () => {
  const ids = Array.from({ length: 201 }, (_, i) => String(i));
  const committed = [];
  await assert.rejects(applyBatches(ids, async (batch) => {
    if (batch[0] === "100") throw new Error("offline");
  }, (batch) => committed.push(...batch)), /offline/);
  assert.deepEqual(committed, ids.slice(0, 100));
});

test("quota includes later pages and a late upload lookup cannot override the attachment size", async () => {
  const context = fixture({
    uploads: [{ ...owned("file"), size: 11 }],
    attachments: [{ ...owned("link"), file_id: "file", size: 10 }],
    emails: Array.from({ length: 10001 }, (_, i) => ({ ...owned(String(i)), size: 2 })),
    drafts: [{ ...owned("draft"), size: 5 }],
    templates: [{ ...owned("template"), size: 6 }]
  });
  const list = context.db.listRows;
  context.db.listRows = async (request) => {
    if (request.tableId === "uploads") await new Promise((resolve) => setTimeout(resolve, 0));
    return list(request);
  };
  assert.equal((await getUsage(context)).used, 20023);
});

test("the API rejects unsigned, unknown and malformed requests before contacting Appwrite", async () => {
  const res = { json: (_, status) => status };
  const request = (headers, path, bodyText) => api({ req: { method: "POST", headers, path, bodyText }, res });
  const user = { "x-appwrite-user-id": "alice" };
  assert.equal(await request({}, "/send"), 401);
  assert.equal(await request(user, "/missing"), 404);
  assert.equal(await request(user, "/send", "{"), 400);
});
