import { test, expect } from "@playwright/test";
import { getUsage } from "../functions/src/usage.js";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/scale") return route.fulfill({ contentType: "text/html", body: "<title>Scale</title>" });
    return route.continue();
  });
});

test("switching accounts during a sync ignores the previous response", async ({ page }) => {
  await page.goto("/scale");
  const result = await page.evaluate(async () => {
    const { db } = await import("/src/lib/appwrite.ts");
    const store = await import("/src/lib/mail-store.ts");
    const started = Promise.withResolvers();
    const delayed = Promise.withResolvers();
    let calls = 0;
    db.listRows = async () => {
      calls++;
      if (calls === 1) return { rows: [{ $id: "old", $updatedAt: "v1" }] };
      if (calls === 2) {
        started.resolve();
        return delayed.promise;
      }
      return { rows: [{ $id: "new", $updatedAt: "v1", text_body: "new mail" }] };
    };
    const first = store.readAllStored("first");
    await started.promise;
    await store.startMailStore("second");
    delayed.resolve({ rows: [{ $id: "old", $updatedAt: "v1", text_body: "old mail" }] });
    return { previous: await first, current: (await store.readStored()).map(m => m.$id) };
  });
  expect(result).toEqual({ previous: [], current: ["new"] });
});

test("a damaged pack does not invalidate the other encrypted packs", async ({ page }) => {
  await page.goto("/scale");
  const result = await page.evaluate(async () => {
    const { readPacks, writePack, deletePacks } = await import("/src/lib/pack-storage.ts");
    await readPacks("sample");
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value) {
      if (this.name === "packs" && value.id === 1) value.data = new ArrayBuffer(0);
      return put.call(this, value);
    };
    for (let i = 0; i < 3; i++) await writePack(i, ["mail" + i]);
    const restored = await readPacks("sample");
    await deletePacks();
    return [...restored.values()];
  });
  expect(result).toEqual([["mail0"], ["mail2"]]);
});

test("logging out during a device key save cannot restore the keys", async ({ page }) => {
  await page.goto("/scale");
  const restored = await page.evaluate(async () => {
    const { saveDeviceKeys, readDeviceKeys } = await import("/src/lib/device-keys.ts");
    const { forgetKeys } = await import("/src/lib/keys.ts");
    const pending = saveDeviceKeys("sample", [{ id: "sample", privateKey: "fixture" }]);
    await Promise.all([pending, forgetKeys()]);
    return readDeviceKeys("sample");
  });
  expect(restored).toEqual([]);
});

for (const count of [10000, 50000, 100000]) {
  test(`${count} messages`, async ({ page }) => {
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const metrics = async () => Object.fromEntries((await session.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
    for (const cold of [true, false]) {
      await page.goto("/scale");
      await page.evaluate(async ({ count, cold }) => {
        const { db } = await import("/src/lib/appwrite.ts");
        const store = await import("/src/lib/mail-store.ts");
        const { searchEmails } = await import("/src/lib/mail.ts");
        const { readSearch } = await import("/src/lib/search.ts");
        const { createKeyPair, rowContext, sealRow } = await import("/functions/src/seal.js");
        const { saveDeviceKeys } = await import("/src/lib/device-keys.ts");
        const { openKeys } = await import("/src/lib/keys.ts");
        const sealed = [];
        if (cold) {
          const pair = await createKeyPair();
          await saveDeviceKeys("scale", [{ ...pair, id: "key", isCurrent: true }]);
          for (let i = 0; i < count; i += 100) {
            const rows = await Promise.all(Array.from({ length: 100 }, (_, j) => {
              const id = String(i+j);
              return sealRow(pair.publicKey, rowContext("emails", "scale", id), {
                head: { subject: "会議 " + id, snippet: "予定のお知らせ" },
                words: { text: "今週の予定についてご連絡します。".repeat(12) + (Number(id) % 1000 ? "" : "請求書") }
              });
            }));
            sealed.push(...rows);
          }
        }
        await openKeys("scale");
        const stats = { calls: 0, details: 0, notifications: 0, writes: 0 };
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === "packs") this.transaction.addEventListener("complete", () => stats.writes++);
          return put.apply(this, args);
        };
        store.onStoreChange(() => stats.notifications++);
        db.listRows = async ({ queries }) => {
          stats.calls++;
          const query = queries.map(q => JSON.parse(q));
          const ids = query.find(q => q.attribute === "$id")?.values;
          if (ids) {
            stats.details++;
            if (!cold) throw Error("Cache miss after reload");
            return { rows: ids.map($id => ({
              $id, $updatedAt: "v1", key_id: "key", ...sealed[$id],
              sorted_at: new Date(1800000000000 - Number($id)*1000).toISOString(),
              from_address: "sender@example.test", to_addresses: ["recipient@example.test"], folder: "inbox"
            })) };
          }
          const cursor = query.find(q => q.method === "cursorAfter")?.values[0];
          const start = cursor == null ? 0 : Number(cursor)+1;
          const limit = query.find(q => q.method === "limit").values[0];
          return { rows: Array.from({ length: Math.min(limit, count-start) }, (_, i) => ({ $id: String(start+i), $updatedAt: "v1" })) };
        };
        Object.assign(window, { stats, store, search: q => searchEmails("scale", readSearch(new URLSearchParams({ q })), null, 200) });
      }, { count, cold });
      const before = await metrics();
      const result = await page.evaluate(async () => {
        const start = performance.now();
        await window.store.startMailStore("scale");
        const syncMs = Math.round(performance.now()-start);
        const times = [];
        for (let i = 0; i < 7; i++) {
          const t = performance.now();
          const hits = await window.search("請求書");
          times.push(performance.now()-t);
          window.stats.hits = hits.map(m => m.$id);
        }
        return { syncMs, firstSearchMs: Math.round(times[0]), searchMs: Math.round(times.sort((a,b) => a-b)[3]) };
      });
      const after = await metrics();
      if (cold) await page.waitForFunction(n => window.stats.writes >= n, Math.ceil(count/250));
      else await page.waitForTimeout(3500);
      const { hits, ...stats } = await page.evaluate(() => window.stats);
      expect(stats.writes).toBe(cold ? Math.ceil(count/250) : 0);
      expect(hits).toEqual(Array.from({length: count/1000}, (_, i) => String(i*1000)));
      console.log({ count, cold, ...stats, ...result, taskMs: Math.round(1000*(after.TaskDuration-before.TaskDuration)), heapMiB: Math.round(after.JSHeapUsedSize/1048576) });
    }
    let calls = 0;
    const db = { listRows: async ({ tableId, queries }) => {
      calls++;
      const parsed = queries.map(q => JSON.parse(q));
      const cursor = parsed.find(q => q.method === "cursorAfter")?.values[0];
      const limit = parsed.find(q => q.method === "limit").values[0];
      const start = cursor == null ? 0 : Number(cursor)+1;
      return { rows: Array.from({ length: tableId === "emails" ? Math.min(limit,count-start) : 0 }, (_, i) => ({ $id: String(start+i), size: 1024 })) };
    }};
    expect((await getUsage({ db, userId: "scale" })).used).toBe(count*1024);
    expect(calls).toBe(count / 10000 + 5);
    console.log({ count, quotaCalls: calls });
  });
}

test("encrypted export and reimport preserve archived mail, metadata and binary attachments", async ({ page }) => {
  await page.goto("/scale");
  const result = await page.evaluate(async () => {
    const backend = await import("/src/lib/appwrite.ts");
    const { createKeyPair, openFile, sealFile, createFileKey } = await import("/functions/src/seal.js");
    const { sealEmail, sealFileInfo, makeStableId } = await import("/functions/src/parts.js");
    const { saveDeviceKeys } = await import("/src/lib/device-keys.ts");
    const { openKeys } = await import("/src/lib/keys.ts");
    const { exportMail, importMail } = await import("/src/lib/transfer.ts");
    const { getTransfer } = await import("/src/lib/transfer-state.ts");
    const { openEmail, openAttachment } = await import("/src/lib/open-rows.ts");
    const { fileInfo } = await import("/src/lib/files.ts");
    const key = { ...await createKeyPair(), id: "key", isCurrent: true };
    await saveDeviceKeys("owner", [key]);
    await openKeys("owner");
    const payload = { subject: "保存した件名", text: "こんにちは\nFrom test", html: "<p>こんにちは</p>" };
    const mail = {
      $id: "original", message_id: "<unique@example.test>", from_address: "me@example.test",
      to_addresses: ["recipient@example.test"], is_read: false, is_starred: true, labels: ["label"],
      date: "2025-01-01T10:00:00Z", folder: "archive", ...await sealEmail(key, "owner", "original", payload)
    };
    const fileKey = createFileKey();
    const bytes = await sealFile(fileKey, new Uint8Array([0, 33, 255]));
    const attachment = {
      $id: "file", email_id: "original", file_id: "download",
      ...await sealFileInfo(key, "owner", "file", { filename: "添付.bin", type: "application/octet-stream", fileKey })
    };
    const tables = {
      emails: [mail, { $id: "unavailable", folder: "inbox", isLocked: true }, { folder: "trash" }],
      attachments: [attachment, { $id: "missing", email_id: "original", file_id: null }],
      labels: [{ $id: "label", name: "仕事" }]
    };
    const imported = [];
    const uploads = [];
    backend.replaceBackend({
      account: { createJWT: async () => ({ jwt: "fixture" }) },
      storage: { getFileDownload: () => "/local-attachment" },
      db: { listRows: async ({ tableId }) => ({ rows: tables[tableId], total: tables[tableId].length }) },
      runFunction: async (_, method, path, body) => {
        if (path === "/files") {
          uploads.push(body.data);
          return { id: "upload", isDone: true };
        }
        if (path !== "/emails/import") throw Error("Unexpected request");
        imported.push(...body.emails);
        return { added: body.emails.map(() => true) };
      }
    });
    window.fetch = async () => new Response(bytes);
    let archive;
    URL.createObjectURL = blob => { archive = blob; return "blob:fixture"; };
    HTMLAnchorElement.prototype.click = () => {};
    await exportMail("owner");
    const exported = getTransfer();
    if (!archive) throw Error(JSON.stringify(exported));
    tables.emails = [];
    const file = new File([archive], "backup.mbox");
    await importMail("owner", ["example.test"], [file, file], () => {});
    if (!imported.length) throw Error(JSON.stringify(getTransfer()));
    const restored = imported[0];
    const $id = await makeStableId("owner", "imported", restored.messageId);
    const opened = await openEmail({ ...restored, $id });
    const info = await openAttachment({ ...restored.files[0], $id: await makeStableId($id, 0), file_id: "upload" });
    const content = await openFile(fileInfo("upload").key, Uint8Array.from(atob(uploads[0]), c => c.charCodeAt(0)));
    return {
      exported, transfer: getTransfer(), uploads: uploads.length, filename: info.filename, content: [...content],
      subject: opened.subject, text: opened.text_body, html: opened.html_body, folder: restored.folder,
      read: restored.isRead, starred: restored.isStarred, labels: restored.labels
    };
  });
  expect(result).toMatchObject({
    exported: { done: 1, skipped: 1, failed: 1, error: null },
    transfer: { done: 1, skipped: 1, error: null }, uploads: 1, filename: "添付.bin", content: [0, 33, 255],
    subject: "保存した件名", text: "こんにちは\nFrom test", html: "<p>こんにちは</p>",
    folder: "archive", read: false, starred: true, labels: ["label"]
  });
});

test("canceling an export while awaiting the last page prevents a download", async ({ page }) => {
  await page.goto("/scale");
  const result = await page.evaluate(async () => {
    const { db } = await import("/src/lib/appwrite.ts");
    const { exportMail } = await import("/src/lib/transfer.ts");
    const { getTransfer, stopTransfer } = await import("/src/lib/transfer-state.ts");
    let downloaded = false;
    HTMLAnchorElement.prototype.click = () => { downloaded = true; };
    db.listRows = async ({ tableId }) => {
      if (tableId === "emails") {
        stopTransfer();
        return { rows: [{ $id: "sample", folder: "inbox", date: "2025-01-01", from_address: "a@example.test" }], total: 1 };
      }
      return { rows: [] };
    };
    await exportMail("owner");
    return { downloaded, canceled: getTransfer().isCanceled, done: getTransfer().done };
  });
  expect(result).toEqual({ downloaded: false, canceled: true, done: 0 });
});
