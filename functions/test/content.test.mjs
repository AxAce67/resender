import assert from "node:assert/strict";
import { test } from "node:test";
import { unsubscribeTarget } from "../../src/lib/unsubscribe-target.ts";
import { collectPages } from "../../src/lib/row-pages.ts";
import { readMbox, toMbox, unescapeFrom } from "../../src/lib/mbox.ts";
import { parseMail, toBinary, writeMail } from "../../src/lib/mime.ts";
import { readUnsubscribe, unsubscribe } from "../src/unsubscribe.js";

const mail = {
  messageId: "<sample@example.com>", inReplyTo: "<parent@example.com>", references: ["<parent@example.com>"],
  from: "テスト <test@example.com>", to: ["recipient@example.com"], cc: [], bcc: [], replyTo: [],
  subject: "日本語の件名 📬", date: "2025-01-01T10:00:00Z", gmailLabels: ["Inbox", "Opened"],
  text: "こんにちは\nFrom the team", html: '<p>こんにちは<img src="cid:photo"></p>',
  files: [
    { filename: "画像.png", type: "image/png", contentId: "photo", data: new Uint8Array([0, 128, 255]) },
    { filename: "資料.txt", type: "text/plain", contentId: null, data: new Uint8Array([65, 66]) }
  ]
};

test("MIME round trip preserves Unicode, replies, labels, inline and regular attachments", () => {
  const parsed = parseMail(writeMail(mail));
  for (const key of Object.keys(mail)) {
    if (key === "date") assert.equal(Date.parse(parsed.date), Date.parse(mail.date));
    else assert.deepEqual(parsed[key], mail[key], key);
  }
});

test("export keeps header values on one line except folded continuations", () => {
  const line = "first\r\nSecond: value";
  const raw = writeMail({ ...mail, subject: line, from: `Name <${line}>`, messageId: line, references: [line], inReplyTo: line });
  assert.doesNotMatch(raw, /\nSecond:/);
});

test("mbox preserves multiple emails and quoted From lines", async () => {
  const raw = ["One", "Two"].map((subject) => toMbox(writeMail({ ...mail, subject }), mail.date)).join("");
  const subjects = [];
  for await (const { bytes } of readMbox(new Blob([raw]))) subjects.push(parseMail(toBinary(bytes)).subject);
  assert.deepEqual(subjects, ["One", "Two"]);
  assert.equal(unescapeFrom(">From here\n>>From there"), "From here\n>From there");
});

test("one-click unsubscribe requires the complete header and a trusted message", async () => {
  const url = "https://news.example.com/remove";
  const read = (value) => readUnsubscribe({ "list-unsubscribe": `<${url}>`, "list-unsubscribe-post": value });
  assert.equal(read("List-Unsubscribe=One-Click").oneClick, true);
  assert.equal(read("not-one-click").oneClick, false);
  for (const extra of [{ spam_reason: "flag" }, { folder: "spam" }, { auth_result: "fail" }]) {
    const db = { getRow: async () => ({ user_id: "alice", unsubscribe: JSON.stringify({ url, oneClick: true }), ...extra }) };
    await assert.rejects(unsubscribe({ db, userId: "alice", body: { id: "mail" } }), { status: 400 });
  }
});

test("large exports and mailbox counts include rows beyond the first 500", async () => {
  const source = Array.from({ length: 1000 }, (_, i) => ({ $id: String(i) }));
  const pages = await collectPages(500, async (limit, cursor) => {
    const start = cursor ? Number(cursor) + 1 : 0;
    return { rows: source.slice(start, start + limit) };
  });
  assert.deepEqual(pages, source);
  await assert.rejects(collectPages(1, async () => ({ rows: source.slice(0, 1) })), /did not advance/);
});

test("malformed newsletter metadata cannot interrupt reading the message", () => {
  assert.equal(unsubscribeTarget("invalid"), null);
  for (const mailto of ["mailto:bad%ZZ@example.com", "mailto:a@example.com,b@example.com", "mailto:a@example.com?subject=x%0Ay"]) {
    assert.equal(unsubscribeTarget(JSON.stringify({ mailto })), null);
  }
  assert.deepEqual(unsubscribeTarget(JSON.stringify({ mailto: "mailto:u@example.com?subject=stop" })),
    { kind: "mail", to: "u@example.com", subject: "stop", body: "unsubscribe" });
  assert.equal(unsubscribeTarget(JSON.stringify({ url: "http://example.com", oneClick: true })), null);
});

test("mbox preserves long unbroken lines and separators across tiny chunks", async () => {
  const envelope = "From a@example.test Mon Jan 01 00:00:00 2024";
  const first = "Subject: Long\r\n\r\n" + "x".repeat(100_000) + "\n" + envelope + "\n\n";
  const second = "Subject: Next\n\n" + "y".repeat(1300);
  const data = new TextEncoder().encode(envelope + " ".repeat(1024) + "\n" + first + envelope + "\n" + second);
  for (const size of [73, 300, 4096]) {
    let offset = 0;
    const file = { stream: () => new globalThis.ReadableStream({
      pull(controller) {
        if (offset >= data.length) return controller.close();
        controller.enqueue(data.subarray(offset, offset + size));
        offset += size;
      }
    }) };
    const messages = [];
    for await (const { bytes } of readMbox(file)) messages.push(toBinary(bytes));
    assert.deepEqual(messages, [first, second]);
  }
});
