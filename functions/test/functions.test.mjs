// Resend, Turnstile and Push are simulated. Appwrite uses temporary storage and users.
// Temporary users and their data are deleted at the end. Run: npm run test:functions
import { readFileSync, readdirSync } from "node:fs";
import { en } from "../src/locales/en.js";
import * as seal from "../src/seal.js";
import { checkPassword } from "../src/account.js";
import { matchesFilter } from "../src/matching.js";
import { makeStableId, sealContent, sealEmail, sealFileInfo } from "../src/parts.js";
import { ja } from "../src/locales/ja.js";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { Client, ID, Permission, Query, Role, Storage, TablesDB, Users } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { generateVAPIDKeys } from "web-push";

const { VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
Object.assign(process.env, {
  APPWRITE_FUNCTION_API_ENDPOINT: VITE_APPWRITE_ENDPOINT,
  APPWRITE_FUNCTION_PROJECT_ID: VITE_APPWRITE_PROJECT_ID,
  RESEND_CONFIG_ENC_KEY: randomBytes(32).toString("base64"),
  WEBHOOK_URL: "https://app.example.com/webhooks/resend"
});
// The tests expect the default limit
delete process.env.STORAGE_LIMIT_MB;
const { publicKey, privateKey } = generateVAPIDKeys();
Object.assign(process.env, { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey });

const turnstile = (token) => ({
  success: token !== "bot",
  action: token === "other-page" ? "login" : "signup",
  hostname: token === "other-site" ? "evil.example" : "app.example.com"
});
const resendMock = new Map();
const calls = [];
const realFetch = globalThis.fetch;
// How many times the connection drops, per recipient
const dropped = new Map();
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input));
  if (url.hostname === "challenges.cloudflare.com") return Response.json(turnstile(init.body.get("response")));
  if (url.hostname !== "api.resend.com" && url.hostname !== "files.example.com") return realFetch(input, init);
  const key = `${init?.method ?? "GET"} ${url.pathname}`;
  calls.push({ key, init });
  if (dropped.get(key) > 0) {
    dropped.set(key, dropped.get(key) - 1);
    throw new TypeError("fetch failed");
  }
  const [status, body] = resendMock.get(key) ?? [404, { message: "not mocked" }];
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
};

const { default: api } = await import("../src/api.js");
const { default: inbound } = await import("../src/inbound.js");
const { default: wake } = await import("../src/wake.js");
// Only findUnused and clean are called, with files made here. The handler itself would go through every real file
const { clean, cleanRateWindows, deleteUnconfirmed, releaseAbandoned } = await import("../src/clean.js");
const { limitRate, enforceSharedLimit } = await import("../src/guard.js");
const { default: signup } = await import("../src/signup.js");
const { transport } = await import("../src/push.js");
const { transport: web, isPublicAddress, readUnsubscribe } = await import("../src/unsubscribe.js");
const { inspect } = await import("../src/spam.js");
// Records what would be sent instead of calling the push service
const pushes = [];
let pushStatus = 201;
transport.send = async (subscription, payload) => {
  pushes.push({ endpoint: subscription.endpoint, ...JSON.parse(payload) });
  if (pushStatus >= 400) throw Object.assign(new Error("push"), { statusCode: pushStatus });
};

const client = new Client()
  .setEndpoint(VITE_APPWRITE_ENDPOINT)
  .setProject(VITE_APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);
const db = new TablesDB(client);
const storage = new Storage(client);
const users = new Users(client);
const databaseId = process.env.MAIL_DATABASE;
assert.match(databaseId ?? "", /^qa_[a-f0-9]{20}$/, "Run npm run test:functions to isolate the test data");
const bucketId = `${databaseId}_files`;
const secret = `whsec_${randomBytes(24).toString("base64")}`;
let alice;
let bob;

async function run(handler, { method, path = "/", body, userId, headers = {}, query = {} }) {
  const errors = [];
  let result;
  await handler({
    req: {
      method,
      path,
      query,
      bodyText: typeof body === "string" ? body : body === undefined ? "" : JSON.stringify(body),
      headers: {
        "x-appwrite-key": APPWRITE_API_KEY,
        ...(userId && { "x-appwrite-user-id": userId }),
        ...headers
      }
    },
    res: { json: (data, status = 200) => (result = { status, data }) },
    log: () => {},
    error: (message) => errors.push(message)
  });
  return { ...result, errors };
}
const call = (userId, route, body) => {
  const [method, path] = route.split(" ");
  return run(api, { method, path, body, userId });
};

function webhook(emailId, { signWith = secret, age = 0, tamper = false, uid = alice, event } = {}) {
  const body = JSON.stringify(event ?? { type: "email.received", data: { email_id: emailId } });
  const id = "msg_test";
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  const signature = createHmac("sha256", Buffer.from(signWith.slice(6), "base64"))
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return run(inbound, {
    method: "POST",
    body: tamper ? body.replace("email_id", "email_id ") : body,
    query: { uid },
    headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,xxxx v1,${signature}` }
  });
}

const allEvents = ["received", "delivered", "delivery_delayed", "bounced", "failed", "suppressed", "complained"].map(
  (name) => `email.${name}`
);
const boxOf = async (userId, index = 0) => (await call(userId, "GET /config")).data.mailboxes[index];

const list = async (tableId, userId, ...queries) =>
  (await db.listRows({ databaseId, tableId, queries: [Query.equal("user_id", userId), Query.limit(100), ...queries] }))
    .rows;

const keys = new Map();
async function giveKey(userId) {
  const { publicKey, privateKey } = await seal.createKeyPair();
  const id = ID.unique();
  const saved = await call(userId, "PUT /keys", { id, publicKey, byPassword: "eA==", byRecovery: "eA==" });
  assert.equal(saved.status, 200, saved.errors.join());
  keys.set(userId, { id, publicKey, privateKey: await seal.importPrivateKey(privateKey) });
}
/** Like list, with what the browser would open. Nothing readable may be left in the row itself */
async function listOpen(tableId, userId, ...queries) {
  const rows = await list(tableId, userId, ...queries);
  return Promise.all(
    rows.map(async (row) => {
      if (!row.sealed_key) return row;
      for (const name of ["subject", "snippet", "text_body", "html_body", "search_text", "content_id", "body"]) {
        assert.equal(row[name] ?? null, null, name);
      }
      const { id, privateKey } = keys.get(userId);
      assert.equal(row.key_id, id);
      const open = await seal.openRow(privateKey, seal.rowContext(tableId, userId, row.$id), row);
      if (tableId !== "emails") return { ...row, ...(await open(row.sealed_head ? "head" : "body")) };
      const { text, search } = await open("words");
      const html_body = row.sealed_body ? await open("body") : null;
      return { ...row, ...(await open("head")), text_body: text, search_text: search, html_body };
    })
  );
}

before(async () => {
  [alice, bob] = await Promise.all(
    ["alice", "bob"].map(async (name) => {
      const userId = ID.unique();
      await users.create({ userId, email: `${name}-${userId}@example.com`, password: ID.unique() + ID.unique() });
      await users.updateEmailVerification({ userId, emailVerification: true });
      return userId;
    })
  );
  await Promise.all([alice, bob].map(giveKey));
});

after(async () => {
  for (const userId of [alice, bob].filter(Boolean)) {
    for (const attachment of await list("attachments", userId)) {
      if (attachment.file_id) await storage.deleteFile({ bucketId, fileId: attachment.file_id }).catch(() => {});
      await db.deleteRow({ databaseId, tableId: "attachments", rowId: attachment.$id });
    }
    for (const email of await list("emails", userId)) {
      await db.deleteRow({ databaseId, tableId: "emails", rowId: email.$id });
    }
    for (const tableId of ["labels", "filters", "deliveries", "push_subscriptions", "templates", "uploads", "keys"]) {
      for (const row of await list(tableId, userId)) await db.deleteRow({ databaseId, tableId, rowId: row.$id });
    }
    for (const sender of await list("senders", userId)) {
      await db.deleteRow({ databaseId, tableId: "senders", rowId: sender.$id });
    }
    for (const draft of await list("drafts", userId)) {
      await db.deleteRow({ databaseId, tableId: "drafts", rowId: draft.$id });
    }
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: userId }).catch(() => {});
    await users.delete({ userId });
  }
});

test("languages", async (t) => {
  await t.test("both languages have the same texts, and every key exists", () => {
    const kinds = (texts) => Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, typeof text]));
    assert.deepEqual(kinds(en), kinds(ja));
    const folder = new URL("../src/", import.meta.url);
    const source = readdirSync(folder)
      .filter((name) => name.endsWith(".js"))
      .map((name) => readFileSync(new URL(name, folder), "utf8"))
      .join("\n");
    const used = [
      ...source.matchAll(
        /(?:HttpError\([^"]*?|say\((?:row\.)?lang, |message: \{ key: |requireOwn\([^"]*"\w+", [^"]*)"(\w+)"/g
      )
    ];
    assert.ok(used.length > 60);
    for (const [, key] of used) assert.ok(key in ja, key);
  });

  await t.test("errors follow the language of the request", async () => {
    const ask = async (lang) =>
      (
        await run(api, {
          method: "PUT",
          path: "/labels",
          userId: alice,
          body: {},
          headers: { "x-resender-lang": lang }
        })
      ).data.error;
    assert.equal(await ask("en"), en.badLabelName);
    assert.equal(await ask("ja"), ja.badLabelName);
    assert.equal(await ask("constructor"), ja.badLabelName);
  });
});

test("settings", async (t) => {
  await t.test("rejects signed-out requests", async () => {
    assert.equal((await call(undefined, "GET /config")).status, 401);
  });
  await t.test("requires an API key the first time", async () => {
    assert.equal((await call(alice, "PUT /config", { domain: "example.com" })).status, 400);
  });
  await t.test("encrypts values and never returns them", async () => {
    const saved = await call(alice, "PUT /config", {
      domain: "Mail.Example.com",
      apiKey: "re_secret",
      webhookSecret: secret
    });
    assert.equal(saved.status, 200, saved.errors.join());
    assert.deepEqual(saved.data, {
      domains: ["mail.example.com"],
      mailboxes: [
        {
          id: saved.data.mailboxes[0].id,
          name: "mail.example.com",
          domain: "mail.example.com",
          local: "",
          senderLocal: "",
          senderName: "",
          signature: ""
        }
      ],
      hasApiKey: true,
      hasWebhookSecret: true,
      webhookUrl: `https://app.example.com/webhooks/resend?uid=${alice}`
    });
    const row = await db.getRow({ databaseId, tableId: "resend_configs", rowId: alice });
    assert.ok(!JSON.stringify(row).includes("re_secret"));
    assert.deepEqual(row.$permissions, []);
  });
  await t.test("keeps the key and secret when saved with blank fields", async () => {
    const saved = await call(alice, "PUT /config", { apiKey: "", webhookSecret: "" });
    assert.deepEqual(saved.data.domains, ["mail.example.com"]);
    assert.equal(saved.data.mailboxes.length, 1);
    assert.ok(saved.data.hasApiKey && saved.data.hasWebhookSecret);
  });
});

test("connecting to Resend", async (t) => {
  const status = async () => (await call(alice, "GET /connect/status")).data;
  const domain = { id: "d1", name: "mail.example.com", status: "verified", capabilities: { receiving: "disabled" } };
  const spf = { record: "SPF", type: "MX", name: "send.mail", value: "feedback.example", status: "verified" };
  const endpoint = `https://app.example.com/webhooks/resend?uid=${alice}`;
  const sentTo = (key) => calls.filter((c) => c.key === key);

  await t.test("recognizes the state of a key", async () => {
    assert.deepEqual((await call(bob, "GET /connect/status")).data, { key: "missing" });
    resendMock.set("GET /domains", [401, { name: "restricted_api_key" }]);
    assert.deepEqual(await status(), { key: "restricted" });
    assert.equal((await call(alice, "POST /connect/domains", { apiKey: "re_x" })).data.restricted, true);
    resendMock.set("GET /domains", [400, { name: "validation_error" }]);
    assert.deepEqual(await status(), { key: "invalid" });
    assert.equal((await call(alice, "POST /connect/domains", { apiKey: "re_x" })).status, 400);
    resendMock.set("GET /domains", [500, {}]);
    assert.deepEqual(await status(), { key: "unreachable" });
    assert.equal((await call(bob, "POST /connect/domains", {})).status, 400);
    assert.equal((await call(bob, "POST /connect/domains", { apiKey: "re_x\r\nX: y" })).status, 400);
  });
  await t.test("lists domains for a key being entered", async () => {
    resendMock.set("GET /domains", [200, { data: [domain, { id: "d2", name: "new.example.com", status: "pending" }] }]);
    const { data } = await call(bob, "POST /connect/domains", { apiKey: "re_new" });
    assert.deepEqual(data.domains, [
      { name: "mail.example.com", isReady: true },
      { name: "new.example.com", isReady: false }
    ]);
    assert.equal(sentTo("GET /domains").at(-1).init.headers.Authorization, "Bearer re_new");
  });
  await t.test("turns on receiving in one step and stores the secret", async () => {
    resendMock.set("GET /domains/d1", [200, { ...domain, records: [spf] }]);
    resendMock.set("GET /webhooks", [200, { data: [] }]);
    const before = await status();
    const [first] = before.domains;
    assert.deepEqual([first.state, first.receiving, before.webhook, first.mx], ["ready", false, false, null]);
    assert.equal((await call(alice, "POST /connect/receiving", { domain: "new.example.com" })).status, 400);

    const created = `whsec_${randomBytes(24).toString("base64")}`;
    resendMock.set("POST /webhooks", [201, { id: "w1", signing_secret: created }]);
    resendMock.set("PATCH /domains/d1", [200, { id: "d1" }]);
    const enabled = await call(alice, "POST /connect/receiving", { domain: domain.name });
    assert.equal(enabled.status, 200, enabled.errors.join());
    assert.ok(!JSON.stringify(enabled.data).includes(created));
    assert.deepEqual(JSON.parse(sentTo("POST /webhooks")[0].init.body), { endpoint, events: allEvents });
    assert.deepEqual(JSON.parse(sentTo("PATCH /domains/d1")[0].init.body), { capabilities: { receiving: "enabled" } });
    assert.equal((await webhook("none", { signWith: created })).status, 500);
    assert.equal((await webhook("none")).status, 401);
  });
  await t.test("reuses an existing webhook and re-enables a stopped one", async () => {
    resendMock.set("GET /webhooks", [
      200,
      { data: [{ id: "w1", endpoint, status: "disabled", events: ["email.sent"] }] }
    ]);
    resendMock.set("PATCH /webhooks/w1", [200, { id: "w1" }]);
    resendMock.set("GET /webhooks/w1", [200, { id: "w1", signing_secret: secret }]);
    const mx = {
      record: "Receiving",
      type: "MX",
      name: "mail",
      value: "inbound.example",
      priority: 9,
      status: "pending"
    };
    const receiving = { ...domain, status: "partially_verified", capabilities: { receiving: "enabled" } };
    resendMock.set("GET /domains/d1", [200, { ...receiving, records: [spf, mx] }]);
    await call(alice, "POST /connect/receiving", { domain: domain.name });
    assert.equal(sentTo("POST /webhooks").length, 1);
    assert.equal(sentTo("PATCH /domains/d1").length, 1);
    assert.deepEqual(JSON.parse(sentTo("PATCH /webhooks/w1")[0].init.body), {
      events: ["email.sent", ...allEvents],
      status: "enabled"
    });
    resendMock.set("GET /webhooks", [200, { data: [{ id: "w1", endpoint, status: "enabled", events: allEvents }] }]);
    const waiting = await status();
    assert.deepEqual([waiting.domains[0].state, waiting.webhook], ["ready", true]);
    assert.deepEqual(waiting.domains[0].mx, { name: "mail", value: "inbound.example", priority: 9, isVerified: false });

    resendMock.set("POST /domains/d1/verify", [200, { id: "d1" }]);
    assert.equal((await call(alice, "POST /connect/verify", { domain: domain.name })).status, 200);
    resendMock.set("GET /domains/d1", [200, { ...receiving, records: [spf, { ...mx, status: "verified" }] }]);
    assert.equal(
      (await call(alice, "POST /connect/verify", { domain: domain.name })).data.domains[0].mx.isVerified,
      true
    );
    assert.equal(sentTo("POST /domains/d1/verify").length, 1);
  });
  await t.test("sets up everything from the domain to receiving from just an address", async () => {
    const setup = (body) => call(bob, "POST /mailboxes/setup", body);
    const count = (key) => sentTo(key).length;
    resendMock.set("GET /domains", [200, { data: [] }]);
    resendMock.set("POST /domains", [201, { id: "d9" }]);
    resendMock.set("GET /webhooks", [200, { data: [] }]);
    resendMock.set("POST /webhooks", [201, { id: "w9", signing_secret: secret }]);
    for (const address of ["shop", "a b@example.com", "shop@localhost", ".x@example.com"]) {
      assert.equal((await setup({ apiKey: "re_bob", address })).status, 400, address);
    }
    assert.equal((await setup({ address: "shop@new.example.com" })).status, 400);

    // If existing mail could stop working, warn without changing anything
    const asked = (await setup({ apiKey: "re_bob", address: "me@gmail.com" })).data;
    assert.ok(asked.conflict.servers.length > 0);
    assert.ok(asked.conflict.suggestion.endsWith(".gmail.com"));
    assert.equal(count("POST /domains"), 0);
    assert.equal((await call(bob, "GET /config")).data.hasApiKey, false);

    const hooks = count("POST /webhooks");
    const first = await setup({ apiKey: "re_bob", address: "Shop@New.example.com" });
    assert.equal(first.status, 200, first.errors.join());
    assert.deepEqual(JSON.parse(sentTo("POST /domains")[0].init.body), {
      name: "new.example.com",
      capabilities: { sending: "enabled", receiving: "enabled" }
    });
    assert.equal(count("POST /webhooks"), hooks + 1);
    const { config, mailboxId, isNewDomain } = first.data;
    assert.deepEqual(
      [config.domains, config.hasApiKey, config.hasWebhookSecret, isNewDomain],
      [["new.example.com"], true, true, true]
    );
    assert.deepEqual([config.mailboxes[0].id, config.mailboxes[0].local], [mailboxId, "shop"]);
    assert.ok(!JSON.stringify(first.data).includes(secret));

    // A second inbox on the same domain, or a retry with the same address, does not touch Resend
    const before = calls.length;
    const rest = await setup({ address: "info@new.example.com", takesRest: true });
    assert.deepEqual([rest.data.config.mailboxes[1].local, rest.data.config.mailboxes[1].senderLocal], ["", "info"]);
    const again = await setup({ address: "shop@new.example.com" });
    assert.deepEqual(
      [again.data.mailboxId, again.data.config.mailboxes.length, again.data.isNewDomain],
      [mailboxId, 2, false]
    );
    assert.equal(calls.length, before);

    // After confirming, a domain that is used for other mail can be chosen
    assert.equal((await setup({ address: "me@gmail.com", confirmed: true })).data.isNewDomain, true);
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: bob });
  });
  await t.test("saves the key first and continues later", async () => {
    const save = (apiKey) => call(bob, "PUT /connect/key", { apiKey });
    resendMock.set("GET /domains", [400, { name: "validation_error" }]);
    assert.equal((await save("re_bad")).status, 400);
    assert.equal((await save("")).status, 400);
    assert.equal((await call(bob, "GET /config")).data.hasApiKey, false);
    resendMock.set("GET /domains", [200, { data: [{ id: "d2", name: "old.example.com", status: "pending" }] }]);
    const saved = await save("re_first");
    assert.deepEqual([saved.data.hasApiKey, saved.data.domains, saved.data.mailboxes], [true, [], []]);
    assert.ok(!JSON.stringify(saved.data).includes("re_first"));
    // The saved key can read the available domains
    assert.equal((await call(bob, "POST /connect/domains", {})).data.domains[0].name, "old.example.com");
    assert.equal(sentTo("GET /domains").at(-1).init.headers.Authorization, "Bearer re_first");
    // Other pages still work when there is no inbox yet
    assert.deepEqual((await call(bob, "GET /connect/status")).data.domains, []);
    assert.equal((await call(bob, "POST /send", { to: ["a@example.com"], subject: "x", text: "x" })).status, 400);
  });
  await t.test("explains why a domain can't be added and saves nothing", async () => {
    const setup = () => call(bob, "POST /mailboxes/setup", { address: "shop@new.example.com" });
    const refuse = (status, message) => resendMock.set("POST /domains", [status, { message }]);
    refuse(403, "The `new.example.com` domain has been registered already.");
    assert.deepEqual((await setup()).data.refusal, { reason: "registered", domain: "new.example.com" });
    refuse(403, "You have reached the domain limit for your plan. Upgrade to add more domains.");
    assert.equal((await setup()).data.refusal.reason, "limit");
    refuse(422, "Something else");
    const other = await setup();
    assert.equal(other.status, 400);
    assert.match(other.data.error, /Something else/);
    refuse(429, "Too many requests. Please limit the number of requests per second for this domain.");
    assert.equal((await setup()).status, 400);
    assert.deepEqual((await call(bob, "GET /config")).data.mailboxes, []);
    resendMock.set("POST /domains", [201, { id: "d9" }]);
  });
  await t.test("replaces the inbox when its address is changed", async () => {
    const setup = (body) => call(bob, "POST /mailboxes/setup", body);
    const first = (await setup({ address: "shpo@wrong.example.com" })).data;
    await call(bob, "PUT /mailboxes", { ...first.config.mailboxes[0], senderName: "山田", signature: "--" });
    const fixed = (await setup({ address: "shop@new.example.com", replaces: first.mailboxId })).data;
    assert.deepEqual([fixed.config.domains, fixed.isNewDomain], [["new.example.com"], true]);
    const { name, senderName, signature } = fixed.config.mailboxes[0];
    assert.deepEqual(
      [fixed.config.mailboxes.length, name, senderName, signature],
      [1, "shop@new.example.com", "山田", "--"]
    );
    assert.equal(fixed.config.mailboxes[0].id, fixed.mailboxId);
    // Keeps a custom name, and keeps domains that other inboxes use
    const second = (await setup({ address: "info@new.example.com" })).data;
    await call(bob, "PUT /mailboxes", { ...second.config.mailboxes[1], name: "窓口" });
    const moved = (await setup({ address: "help@new.example.com", replaces: second.mailboxId })).data.config;
    assert.deepEqual(
      [moved.domains, moved.mailboxes.map((item) => item.name)],
      [["new.example.com"], ["shop@new.example.com", "窓口"]]
    );
    // The same address changes nothing, and it can't collide with another inbox
    const [shop, help] = moved.mailboxes;
    assert.deepEqual((await setup({ address: "help@new.example.com", replaces: help.id })).data.config, moved);
    assert.equal((await setup({ address: "shop@new.example.com", replaces: help.id })).status, 400);
    assert.equal((await setup({ address: "x@new.example.com", replaces: "nope" })).status, 404);
    assert.equal(
      (await setup({ address: "all@new.example.com", replaces: shop.id, takesRest: true })).data.config.mailboxes[0]
        .senderLocal,
      "all"
    );
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: bob });
  });
  await t.test("creates only the inbox for a sending-only key, without changing Resend", async () => {
    resendMock.set("GET /domains", [401, { name: "restricted_api_key" }]);
    const before = sentTo("POST /domains").length;
    const { data } = await call(bob, "POST /mailboxes/setup", { apiKey: "re_send", address: "a@new.example.com" });
    assert.deepEqual(
      [data.config.hasApiKey, data.config.hasWebhookSecret, data.config.mailboxes.length],
      [true, false, 1]
    );
    assert.equal(sentTo("POST /domains").length, before);
  });
  await t.test("returns all DNS records, and does not treat a receive-only domain as able to send", async () => {
    const records = [
      { record: "SPF", type: "TXT", name: "send.new", value: '"v=spf1 include:amazonses.com ~all"', status: "pending" },
      { record: "DKIM", type: "TXT", name: "resend._domainkey.new", value: "p=abc", status: "failed" },
      { record: "Receiving", type: "MX", name: "new", value: "inbound.example", priority: 10, status: "verified" },
      { record: "Tracking", type: "CNAME", name: "links", value: "x.example", status: "not_started" }
    ];
    const details = {
      id: "d9",
      name: "new.example.com",
      status: "partially_verified",
      capabilities: { receiving: "enabled" }
    };
    resendMock.set("GET /domains", [200, { data: [details] }]);
    resendMock.set("GET /domains/d9", [200, { ...details, records }]);
    const only = async () => (await call(bob, "POST /connect/status", { domain: "new.example.com" })).data.domains;
    const [found] = await only();
    assert.equal(found.state, "unverified");
    assert.deepEqual(
      found.records.map(({ purpose, value, status }) => [purpose, value, status]),
      [
        ["send", "v=spf1 include:amazonses.com ~all", "pending"],
        ["send", "p=abc", "failed"],
        ["receive", "inbound.example", "verified"]
      ]
    );
    resendMock.set("GET /domains/d9", [
      200,
      { ...details, records: records.map((item) => ({ ...item, status: "verified" })) }
    ]);
    assert.equal((await only())[0].state, "ready");
    assert.deepEqual((await call(bob, "POST /connect/status", { domain: "nope.example" })).data.domains, []);
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: bob });
  });
  await t.test("warns about a domain that is used for other mail", async () => {
    await call(bob, "PUT /config", { domain: "gmail.com", apiKey: "re_bob" });
    resendMock.set("GET /domains", [200, { data: [{ ...domain, name: "gmail.com" }] }]);
    resendMock.set("GET /domains/d1", [200, { ...domain, name: "gmail.com", records: [spf] }]);
    const [{ otherServers }] = (await call(bob, "GET /connect/status")).data.domains;
    // Returns the DNS provider, which decides the instructions to show
    const [{ dns }] = (await call(bob, "POST /connect/status", { domain: "gmail.com" })).data.domains;
    assert.equal(dns.zone, "gmail.com");
    assert.match(dns.server, /google\.com$/);
    assert.ok(
      otherServers.some((name) => name.endsWith("google.com")),
      otherServers.join()
    );
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: bob });
  });
});

test("receiving", async (t) => {
  resendMock.set("GET /emails/receiving/in-1", [
    200,
    {
      from: "Carol <carol@example.org>",
      to: ["me@mail.example.com"],
      cc: [],
      bcc: [],
      created_at: "2026-12-01T00:00:00.000Z",
      subject: "こんにちは",
      html: "<style>p{}</style><p>HTML&amp;だけ</p>",
      text: null,
      headers: {},
      message_id: "<in-1@example.org>",
      attachments: [{ id: "att-1" }]
    }
  ]);
  resendMock.set("GET /emails/receiving/in-1/attachments", [
    200,
    {
      data: [
        {
          id: "att-1",
          filename: "メモ.txt",
          size: 5,
          content_type: "text/plain",
          content_disposition: "attachment",
          download_url: "https://files.example.com/att-1"
        }
      ]
    }
  ]);

  await t.test("rejects bad, old and tampered signatures and users without settings", async () => {
    const other = `whsec_${randomBytes(24).toString("base64")}`;
    assert.equal((await webhook("in-1", { signWith: other })).status, 401);
    assert.equal((await webhook("in-1", { age: 3600 })).status, 401);
    assert.equal((await webhook("in-1", { tamper: true })).status, 401);
    assert.equal((await webhook("in-1", { uid: bob })).status, 401);
    assert.equal((await list("emails", alice)).length, 0);
  });
  await t.test("returns 5xx on failure and leaves no email without a body", async () => {
    assert.equal((await webhook("missing")).status, 500);
    resendMock.set("GET /att-1", [503, "down"]);
    assert.equal((await webhook("in-1")).status, 500);
    assert.equal((await list("emails", alice)).length, 0);
  });
  await t.test("does not store truncated or oversized downloads", async () => {
    for (const content of ["abcd", "abcdef"]) {
      resendMock.set("GET /att-1", [200, content]);
      assert.equal((await webhook("in-1")).status, 500);
      assert.equal((await list("attachments", alice)).length, 0);
      assert.equal((await list("emails", alice)).length, 0);
    }
  });
  await t.test("stores the body and attachments on retry, without duplicates", async () => {
    resendMock.set("GET /att-1", [200, "hello"]);
    const first = await webhook("in-1");
    assert.equal(first.status, 200, first.errors.join());
    assert.equal((await webhook("in-1")).data.duplicate, true);
    const [email, ...rest] = await listOpen("emails", alice);
    assert.equal(rest.length, 0);
    assert.equal(email.snippet, "HTML&だけ");
    assert.equal(email.thread_id, email.$id);
    assert.equal(email.has_attachments, true);
    assert.deepEqual(email.$permissions, [Permission.read(Role.user(alice))]);
    const [attachment] = await listOpen("attachments", alice);
    const stored = Buffer.from(await storage.getFileDownload({ bucketId, fileId: attachment.file_id }));
    assert.ok(!stored.includes("hello"));
    assert.equal(Buffer.from(await seal.openFile(attachment.fileKey, stored)).toString(), "hello");
    assert.equal((await storage.getFile({ bucketId, fileId: attachment.file_id })).name, "file");
    assert.equal(attachment.filename, "メモ.txt");
  });
  await t.test("keeps where to reply, makes HTML-only text searchable, and survives overlong values", async () => {
    const [plain] = await listOpen("emails", alice);
    assert.deepEqual([plain.reply_to, plain.search_text], [[], "HTML&だけ"]);
    const long = "x".repeat(1200);
    resendMock.set("GET /emails/receiving/long", [
      200,
      {
        from: "shop@example.org",
        reply_to: ["Support <support@example.org>"],
        to: [`"${long}" <me@mail.example.com>`],
        cc: [],
        bcc: [],
        created_at: "2026-12-01T00:00:00.000Z",
        subject: "s".repeat(20_000),
        html: `<p>${"word ".repeat(100)}needle</p>`,
        text: null,
        headers: { references: `<${long}@x> <ok@x>` },
        message_id: `<${long}@x>`,
        attachments: []
      }
    ]);
    const result = await webhook("long");
    assert.equal(result.status, 200, result.errors.join());
    const [email] = await listOpen("emails", alice, Query.equal("resend_id", "long"));
    assert.match(email.search_text, /needle/);
    assert.equal(email.subject.length, 16_000);
    assert.deepEqual(email.reply_to, ["Support <support@example.org>"]);
    assert.deepEqual(email.to_addresses, ["me@mail.example.com"]);
    assert.deepEqual([email.message_id, email.references], [null, ["<ok@x>"]]);
    assert.ok(!email.snippet.includes("needle"));
    await db.deleteRow({ databaseId, tableId: "emails", rowId: email.$id });
  });
});

test("sending", async (t) => {
  const [original] = await list("emails", alice);
  const mailboxId = (await boxOf(alice)).id;
  const message = { to: ["carol@example.org"], subject: "Re: こんにちは", text: "返事です", mailboxId };

  await t.test("rejects invalid input", async () => {
    const bad = (extra) => call(alice, "POST /send", { ...message, requestId: "x", ...extra });
    assert.equal((await bad({ to: [] })).status, 400);
    assert.equal((await bad({ scheduledAt: "2020-01-01T00:00:00Z" })).status, 400);
    assert.equal((await call(bob, "POST /send", { ...message, requestId: "x" })).status, 400);
  });
  await t.test("returns the reason when Resend fails and keeps nothing in sent", async () => {
    resendMock.set("POST /emails", [422, { message: "Invalid `to` field" }]);
    const result = await call(alice, "POST /send", { ...message, requestId: "fail" });
    assert.equal(result.status, 400);
    assert.match(result.data.error, /Invalid `to`/);
    assert.equal((await list("emails", alice, Query.equal("folder", "sent"))).length, 0);
  });

  const fileKey = seal.createFileKey();
  const store = async (bytes) => {
    const id = ID.unique();
    await storage.createFile({
      bucketId,
      fileId: id,
      file: InputFile.fromBuffer(Buffer.from(bytes), "file"),
      permissions: [Permission.read(Role.user(alice))]
    });
    return id;
  };
  const file = {
    id: await store(await seal.sealFile(fileKey, Buffer.from("file!"))),
    name: "メモ.txt",
    type: "text/plain",
    key: fileKey
  };
  const older = { id: await store("older"), name: "older.txt", type: "bad type", key: null };

  await t.test("rejects replying to another user's email and attaching another user's file", async () => {
    await call(bob, "PUT /config", { domain: "bob.example.com", apiKey: "re_bob" });
    const bobs = (await boxOf(bob)).id;
    const byBob = (extra) => call(bob, "POST /send", { ...message, mailboxId: bobs, requestId: "bob", ...extra });
    resendMock.set("POST /emails", [200, { id: "should-not-happen" }]);
    assert.equal((await byBob({ replyToId: original.$id })).status, 400);
    assert.equal((await byBob({ files: [file] })).status, 400);
    for (const bad of ["x", [null], [{ ...file, key: "short" }], [{ ...file, key: seal.createFileKey() }]]) {
      assert.equal((await call(alice, "POST /send", { ...message, requestId: "f", files: bad })).status, 400);
    }
    assert.match((await byBob({ mailboxId })).data.error, /受信箱が見つかりません/);
    assert.equal((await list("emails", bob)).length, 0);
  });
  await t.test("sets reply headers, attachments and the thread correctly", async () => {
    resendMock.set("POST /emails", [200, { id: "out-1" }]);
    resendMock.set("GET /emails/out-1", [200, { message_id: null }]);
    const result = await call(alice, "POST /send", {
      ...message,
      requestId: "r1",
      replyToId: original.$id,
      files: [file, older]
    });
    assert.deepEqual(result.data, { saved: true }, result.errors.join());
    const { init } = calls.findLast((c) => c.key === "POST /emails");
    const sent = JSON.parse(init.body);
    assert.equal(sent.headers["In-Reply-To"], "<in-1@example.org>");
    assert.deepEqual(
      sent.attachments.map((item) => [item.filename, item.content_type, atob(item.content)]),
      [
        ["メモ.txt", "text/plain", "file!"],
        ["older.txt", "application/octet-stream", "older"]
      ]
    );
    assert.match(sent.from, /@mail\.example\.com$/);
    assert.ok(init.headers["Idempotency-Key"]);
    const [row] = await listOpen("emails", alice, Query.equal("folder", "sent"));
    assert.equal(row.thread_id, original.$id);
    assert.deepEqual([row.subject, row.text_body, row.html_body], [message.subject, message.text, null]);
    const kept = await listOpen("attachments", alice, Query.equal("email_id", row.$id));
    assert.deepEqual(kept.map((item) => [item.filename, item.fileKey, item.size]).sort(), [
      ["older.txt", null, 5],
      ["メモ.txt", fileKey, 5]
    ]);
  });
  await t.test("fills in Message-IDs on a schedule, however many emails were sent", async () => {
    const ids = Array.from({ length: 13 }, (_, i) => `bulk-${i}`);
    const make = (id, data) =>
      db.createRow({
        databaseId,
        tableId: "emails",
        rowId: ID.unique(),
        data: {
          user_id: alice,
          resend_id: id,
          from_address: "me@mail.example.com",
          folder: "sent",
          date: new Date().toISOString(),
          sorted_at: new Date().toISOString(),
          ...data
        }
      });
    const rows = await Promise.all([
      ...ids.map((id) => make(id)),
      make("bulk-later", { scheduled_at: new Date(Date.now() + 3_600_000).toISOString() }),
      make("bulk-due", { scheduled_at: new Date(Date.now() - 60_000).toISOString() })
    ]);
    for (const id of [...ids, "bulk-later", "bulk-due"]) {
      resendMock.set(`GET /emails/${id}`, [200, { message_id: `<${id}@ses.example>` }]);
    }
    resendMock.set("GET /emails/bulk-0", [200, { message_id: null }]);
    const result = await run(wake, { method: "POST" });
    assert.deepEqual(result.errors, []);
    const saved = await list("emails", alice, Query.startsWith("resend_id", "bulk-"));
    assert.deepEqual(
      saved
        .filter((row) => !row.message_id)
        .map((row) => row.resend_id)
        .sort(),
      ["bulk-0", "bulk-later"]
    );

    // Replying to your own email before its ID is filled in still sets the reply headers
    resendMock.set("GET /emails/bulk-0", [200, { message_id: "<bulk-0@ses.example>" }]);
    resendMock.set("POST /emails", [200, { id: "bulk-reply" }]);
    resendMock.set("GET /emails/bulk-reply", [200, { message_id: "<bulk-reply@ses.example>" }]);
    const reply = await call(alice, "POST /send", { ...message, requestId: "bulk", replyToId: rows[0].$id });
    assert.deepEqual(reply.data, { saved: true }, reply.errors.join());
    const sent = JSON.parse(calls.findLast((c) => c.key === "POST /emails").init.body);
    assert.equal(sent.headers["In-Reply-To"], "<bulk-0@ses.example>");
    for (const row of await list("emails", alice, Query.startsWith("resend_id", "bulk-"))) {
      await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
    }
  });
  await t.test("fills in a Message-ID decided after sending and threads the reply", async () => {
    resendMock.set("GET /emails/out-1", [200, { message_id: "<out-1@ses.example>" }]);
    resendMock.set("GET /emails/receiving/in-2", [
      200,
      {
        from: "carol@example.org",
        to: ["me@mail.example.com"],
        subject: "別の件名",
        text: "了解です",
        headers: { "In-Reply-To": "<out-1@ses.example>" },
        message_id: "<in-2@example.org>"
      }
    ]);
    const result = await webhook("in-2");
    assert.equal(result.status, 200, result.errors.join());
    assert.equal((await list("emails", alice, Query.equal("thread_id", original.$id))).length, 3);
  });
  await t.test("puts mail to oneself in the conversation of the sent copy", async () => {
    const receive = async (id, from) => {
      resendMock.set(`GET /emails/receiving/${id}`, [
        200,
        { from, to: ["me@mail.example.com"], subject: "s", text: "t", headers: {}, message_id: "<out-1@ses.example>" }
      ]);
      const result = await webhook(id);
      assert.equal(result.status, 200, result.errors.join());
      const [row] = await list("emails", alice, Query.equal("resend_id", id));
      await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
      return row;
    };
    assert.equal((await receive("self-1", "Me <me@mail.example.com>")).thread_id, original.$id);
    const forged = await receive("self-2", "carol@example.org");
    assert.equal(forged.thread_id, forged.$id);
  });
});

test("the inbound function answers health checks without telling anything else", async () => {
  const { status, data } = await run(inbound, { method: "GET" });
  assert.deepEqual([status, data], [200, { healthy: true }]);
  assert.equal((await run(inbound, { method: "PUT" })).status, 405);
});

test("push subscriptions", async (t) => {
  const keys = {
    p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
    auth: "tBHItJI5svbpez7KI4CCXg"
  };
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
  await t.test("rejects endpoints that are not push services", async () => {
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://localhost/x",
      "https://169.254.169.254/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/?fcm.googleapis.com",
      "https://a@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      null
    ]) {
      assert.equal((await call(alice, "PUT /push", { endpoint: bad, keys })).status, 400, String(bad));
    }
    assert.equal((await call(alice, "PUT /push", { endpoint, keys: { p256dh: "", auth: "" } })).status, 400);
    assert.equal((await call(alice, "GET /push")).data.publicKey, publicKey);
  });
  await t.test("delivers only to the last user who set up the browser", async () => {
    await call(bob, "PUT /push", { endpoint, keys });
    await call(alice, "PUT /push", { endpoint, keys });
    assert.equal((await list("push_subscriptions", bob)).length, 0);
    assert.equal((await list("push_subscriptions", alice)).length, 1);
    assert.equal((await call(bob, "POST /push/test", { endpoint })).status, 404);
    await call(bob, "POST /push/delete", { endpoint });
    assert.equal((await list("push_subscriptions", alice)).length, 1);
    assert.equal((await call(alice, "POST /push/test", { endpoint })).status, 200);
    assert.equal(pushes.at(-1).tag, "test");
    assert.equal(pushes.at(-1).title, ja.pushTestTitle);
    const english = (method, path) =>
      run(api, { method, path, userId: alice, body: { endpoint, keys }, headers: { "x-resender-lang": "en" } });
    await english("PUT", "/push");
    await english("POST", "/push/test");
    assert.equal(pushes.at(-1).title, en.pushTestTitle);
  });
  await t.test("shows the sender and subject, and where to open", async () => {
    resendMock.set("GET /emails/receiving/push-1", [
      200,
      {
        from: "yamada@example.org",
        to: ["me@mail.example.com"],
        subject: "見積もりの件",
        text: "本文は通知に入れない",
        headers: { from: "=?UTF-8?B?5bGx55Sw5ZWG5bqX?= <yamada@example.org>" },
        message_id: "<push-1@example.org>"
      }
    ]);
    const count = pushes.length;
    assert.equal((await webhook("push-1")).status, 200);
    const [row] = await list("emails", alice, Query.equal("resend_id", "push-1"));
    assert.equal(row.from_address, "山田商店 <yamada@example.org>");
    assert.deepEqual(pushes.slice(count), [
      { endpoint, title: "山田商店", body: "見積もりの件", url: `/inbox?open=${row.thread_id}`, tag: row.$id }
    ]);
  });
  await t.test("stays silent for spam, removes dead subscriptions and still saves the email", async () => {
    const base = { from: "x@example.org", to: ["me@mail.example.com"], subject: "s", text: "t" };
    resendMock.set("GET /emails/receiving/push-2", [
      200,
      { ...base, message_id: "<p2@x>", authentication: { dmarc: "fail" } }
    ]);
    resendMock.set("GET /emails/receiving/push-3", [200, { ...base, message_id: "<p3@x>" }]);
    const count = pushes.length;
    await webhook("push-2");
    assert.equal(pushes.length, count);
    pushStatus = 410;
    assert.equal((await webhook("push-3")).status, 200);
    pushStatus = 201;
    assert.equal((await list("push_subscriptions", alice)).length, 0);
    assert.equal((await list("emails", alice, Query.equal("resend_id", "push-3"))).length, 1);
    for (const id of ["push-1", "push-2", "push-3"]) {
      const [row] = await list("emails", alice, Query.equal("resend_id", id));
      await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
    }
  });
});

test("delivery results", async (t) => {
  const box = await boxOf(alice);
  resendMock.set("POST /emails", [200, { id: "dl-1" }]);
  resendMock.set("GET /emails/dl-1", [200, { message_id: null }]);
  const sent = await call(alice, "POST /send", {
    to: ["Carol <Carol@example.org>", "dan@example.org"],
    cc: ["eve@example.org"],
    subject: "配信",
    text: "本文",
    mailboxId: box.id,
    requestId: "dl"
  });
  assert.deepEqual(sent.data, { saved: true }, sent.errors.join());
  const { tags } = JSON.parse(calls.findLast((c) => c.key === "POST /emails").init.body);
  const event = (type, to, extra = {}, id = "dl-1") => ({
    type: `email.${type}`,
    created_at: new Date().toISOString(),
    data: { email_id: id, to, tags: { [tags[0].name]: tags[0].value }, ...extra }
  });
  const get = async () => (await list("emails", alice, Query.equal("resend_id", "dl-1")))[0];
  const results = async () =>
    Object.fromEntries((await list("deliveries", alice)).map((row) => [row.address, [row.status, row.reason]]));

  await t.test("records delivery per recipient and fills in the Message-ID", async () => {
    const message_id = "<dl-1@ses.example>";
    await webhook("", { event: event("delivery_delayed", ["carol@example.org"]) });
    assert.equal((await get()).delivery, "delayed");
    await Promise.all(
      ["carol@example.org", "eve@example.org"].map((to) =>
        webhook("", { event: event("delivered", [to], { message_id }) })
      )
    );
    const email = await get();
    assert.deepEqual([email.delivery, email.message_id, email.is_read], ["delivered", message_id, true]);
    // A late, outdated event does not undo the state
    await webhook("", { event: event("delivery_delayed", ["carol@example.org"]) });
    assert.equal((await get()).delivery, "delivered");
    assert.equal(email.recipients, "Carol <Carol@example.org>, dan@example.org, eve@example.org");
  });
  await t.test("dates a scheduled email by when it went out", async () => {
    const before = await get();
    const change = (data) => db.updateRow({ databaseId, tableId: "emails", rowId: before.$id, data });
    const dates = async () => {
      await webhook("", { event: event("delivered", ["late@example.org"]) });
      const { date, sorted_at } = await get();
      return [Date.parse(date), Date.parse(sorted_at)];
    };
    const written = Date.now() - 7_200_000;
    const due = Date.now() - 3_600_000;
    const at = (time) => new Date(time).toISOString();
    await change({ date: at(written), sorted_at: at(written) });
    assert.deepEqual(await dates(), [written, written]);
    await change({ scheduled_at: at(due) });
    assert.deepEqual(await dates(), [due, due]);
    await change({ date: before.date, sorted_at: before.sorted_at, scheduled_at: null });
    const [row] = await list("deliveries", alice, Query.equal("address", "late@example.org"));
    await db.deleteRow({ databaseId, tableId: "deliveries", rowId: row.$id });
  });
  await t.test("shows who was not reached and why, marks it unread and notifies", async () => {
    await call(alice, "PUT /push", {
      endpoint: "https://fcm.googleapis.com/fcm/send/dl",
      keys: {
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        auth: "tBHItJI5svbpez7KI4CCXg"
      }
    });
    const bounce = {
      type: "Permanent",
      subType: "General",
      message: "bounced",
      diagnosticCode: ["smtp; 550 5.1.1 user unknown"]
    };
    const count = pushes.length;
    const result = await webhook("", { event: event("bounced", ["dan@example.org"], { bounce }) });
    assert.equal(result.status, 200, result.errors.join());
    await webhook("", { event: event("bounced", ["dan@example.org"], { bounce }) });
    assert.equal(pushes.length, count + 1);
    assert.match(pushes.at(-1).body, /dan@example\.org/);
    const email = await get();
    assert.deepEqual([email.delivery, email.is_read], ["failed", false]);
    assert.deepEqual(await results(), {
      "carol@example.org": ["delivered", null],
      "eve@example.org": ["delivered", null],
      "dan@example.org": ["bounced", "address"]
    });
    // An out-of-office reply is not mistaken for a bounce
    await webhook("", {
      event: event("bounced", ["eve@example.org"], { bounce: { type: "Transient", subType: "General" } })
    });
    assert.equal((await results())["eve@example.org"][0], "delivered");
  });
  await t.test("ignores other apps' emails and asks for a retry if the email is not saved yet", async () => {
    const other = event("bounced", ["x@example.org"]);
    other.data.tags = {};
    assert.deepEqual((await webhook("", { event: other })).data, { ignored: true });
    assert.equal(
      (await webhook("", { event: event("delivered", ["x@example.org"], {}, "not-saved-yet") })).status,
      503
    );
    const old = event("delivered", ["x@example.org"], {}, "gone");
    old.created_at = new Date(Date.now() - 3_600_000).toISOString();
    assert.equal((await webhook("", { event: old })).status, 200);
    assert.equal(
      (await webhook("", { event: event("delivered", ["dan@example.org"]), signWith: `whsec_${"A".repeat(32)}` }))
        .status,
      401
    );
  });
  await db.deleteRow({ databaseId, tableId: "emails", rowId: (await get()).$id });
});

const removeAll = async (prefix) => {
  for (const row of await list("emails", alice, Query.startsWith("resend_id", prefix))) {
    await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
  }
};
const receive = async (id, email) => {
  resendMock.set(`GET /emails/receiving/${id}`, [
    200,
    { from: "x@example.org", to: ["me@mail.example.com"], subject: "s", text: "t", message_id: `<${id}@x>`, ...email }
  ]);
  const result = await webhook(id);
  assert.equal(result.status, 200, result.errors.join());
  return (await list("emails", alice, Query.equal("resend_id", id)))[0];
};

test("spam", async (t) => {
  const pass = { spf: "pass", dkim: "pass", dmarc: "pass" };
  const gray = { spf: "gray", dkim: "gray", dmarc: "gray" };
  const clues = (from, email = {}) => inspect({ authentication: pass, ...email }, from).map(([name]) => name);
  await t.test("finds the signs without suspecting normal mail", () => {
    assert.deepEqual(clues("Amazon.co.jp <account@amazon.co.jp>"), []);
    assert.deepEqual(clues("Amazon <x@mail-check.example>"), ["brand"]);
    assert.deepEqual(clues("三井住友カード <info@smbc-card.com>"), []);
    assert.deepEqual(clues("三井住友カード <a@qwe.example>", { authentication: gray }), ["brand", "unsigned"]);
    assert.deepEqual(clues("Apple Tree <hi@appletree.example>"), []);
    assert.deepEqual(clues("山田 <y@example.org>", { authentication: null }), []);
    assert.deepEqual(clues("info@bank.co.jp <x@evil.example>"), ["name"]);
    assert.deepEqual(clues("info@mail.bank.co.jp <x@bank.co.jp>"), []);
    assert.deepEqual(clues("'a@b.example' via Team <team@groups.example>", { headers: { "List-ID": "<t>" } }), []);
    assert.deepEqual(clues("a <a@b.example>", { attachments: [{ filename: "請求書.pdf.exe" }] }), ["program"]);
    assert.deepEqual(clues("a <a@b.example>", { attachments: [{ filename: "請求書.pdf" }] }), []);
    const link = (href, text) =>
      clues("a <a@b.example>", { html: `<p><a class=x href="${href}"><b>${text}</b></a></p>` });
    assert.deepEqual(link("https://evil.example/login", "https://www.bank.co.jp/login"), ["link"]);
    assert.deepEqual(link("https://app.bank.co.jp/login", "www.bank.co.jp"), []);
    assert.deepEqual(link("https://click.example/1", "こちらをクリック"), []);
  });
  await t.test("moves mail to spam only when signs add up, and only warns for one", async () => {
    const both = await receive("sp-1", {
      from: "z@evil.example",
      headers: { From: "PayPay <z@evil.example>" },
      authentication: gray
    });
    assert.deepEqual([both.folder, both.spam_reason], ["spam", "brand"]);
    const one = await receive("sp-2", {
      from: "z@evil.example",
      headers: { From: "PayPay <z@evil.example>" },
      authentication: pass
    });
    assert.deepEqual([one.folder, one.spam_reason], ["inbox", "brand"]);
    const weak = await receive("sp-3", { from: "z@small.example", authentication: gray });
    assert.deepEqual([weak.folder, weak.spam_reason], ["inbox", null]);
  });
  await t.test("blocks whole domains, with address decisions taking priority", async () => {
    assert.equal((await call(alice, "PUT /senders", { addresses: ["@"], rule: "blocked" })).status, 400);
    assert.equal((await call(alice, "PUT /senders", { addresses: ["@Bulk.example"], rule: "blocked" })).status, 200);
    await call(alice, "PUT /senders", { addresses: ["ok@bulk.example"], rule: "allowed" });
    assert.equal((await receive("sp-4", { from: "any@bulk.example" })).folder, "spam");
    assert.equal((await receive("sp-5", { from: "ok@bulk.example" })).folder, "inbox");
    await call(alice, "PUT /senders", { addresses: ["@bulk.example", "ok@bulk.example"], rule: null });
  });
  await removeAll("sp-");
});

test("unsubscribing", async (t) => {
  await t.test("reads the method from headers", () => {
    const read = (value, post) =>
      readUnsubscribe({ "List-Unsubscribe": value, ...(post && { "List-Unsubscribe-Post": post }) });
    assert.deepEqual(read("<mailto:u@x.jp?subject=stop>, <https://x.jp/u?a=1>", "List-Unsubscribe=One-Click"), {
      url: "https://x.jp/u?a=1",
      mailto: "mailto:u@x.jp?subject=stop",
      oneClick: true
    });
    assert.deepEqual(read("<http://x.jp/u>"), null);
    assert.deepEqual(read("<javascript:alert(1)>, <https://x.jp/u>"), {
      url: "https://x.jp/u",
      mailto: null,
      oneClick: false
    });
    assert.equal(readUnsubscribe({}), null);
  });
  await t.test("does not open non-public destinations", async () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.17.0.2",
      "192.168.0.1",
      "169.254.169.254",
      "100.88.1.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:10.0.0.1",
      "2002:0a00:0001::",
      "2001:0:1::"
    ]) {
      assert.equal(isPublicAddress(address), false, address);
    }
    for (const address of ["8.8.8.8", "2606:4700::1111"]) assert.equal(isPublicAddress(address), true, address);
    for (const url of ["https://127.0.0.1/", "https://[::1]/", "https://localhost/", "https://2130706433/"]) {
      await assert.rejects(web.post(url), undefined, url);
    }
  });
  await t.test("unsubscribes only the user's own mail that supports one-click", async () => {
    const opened = [];
    const post = web.post;
    web.post = async (url) => (opened.push(url), url.includes("bad") ? 500 : 200);
    const make = (id, url, oneClick) =>
      receive(id, {
        headers: {
          "list-unsubscribe": `<${url}>`,
          ...(oneClick && { "list-unsubscribe-post": "List-Unsubscribe=One-Click" })
        }
      });
    const [good, bad, plain, port] = [
      await make("us-1", "https://news.example/u/1", true),
      await make("us-2", "https://news.example/bad", true),
      await make("us-3", "https://news.example/u/3", false),
      await make("us-4", "https://news.example:8080/u", true)
    ];
    assert.equal((await call(bob, "POST /unsubscribe", { id: good.$id })).status, 404);
    assert.equal((await call(alice, "POST /unsubscribe", { id: good.$id })).status, 200);
    assert.equal((await call(alice, "POST /unsubscribe", { id: bad.$id })).status, 502);
    assert.equal((await call(alice, "POST /unsubscribe", { id: plain.$id })).status, 400);
    assert.equal((await call(alice, "POST /unsubscribe", { id: port.$id })).status, 400);
    assert.deepEqual(opened, ["https://news.example/u/1", "https://news.example/bad"]);
    web.post = post;
    await removeAll("us-");
  });
});

test("permanent deletion and pasted images", async (t) => {
  const make = (id, data) =>
    db.createRow({
      databaseId,
      tableId: "emails",
      rowId: ID.unique(),
      data: {
        user_id: alice,
        resend_id: id,
        from_address: "News <news@shop.example>",
        folder: "inbox",
        date: new Date().toISOString(),
        sorted_at: new Date().toISOString(),
        ...data
      }
    });
  await t.test("deletes only from trash and keeps files used elsewhere", async () => {
    const [gone, shared] = await Promise.all(
      [1, 2].map((n) =>
        storage.createFile({
          bucketId,
          fileId: ID.unique(),
          file: InputFile.fromBuffer(Buffer.from("x"), `${n}.txt`),
          permissions: [Permission.read(Role.user(alice))]
        })
      )
    );
    const [trashed, kept, other] = await Promise.all([
      make("rm-1", { folder: "trash" }),
      make("rm-2"),
      make("rm-3", { folder: "trash" })
    ]);
    const attach = (email, file) =>
      db.createRow({
        databaseId,
        tableId: "attachments",
        rowId: ID.unique(),
        data: {
          user_id: alice,
          email_id: email.$id,
          file_id: file.$id,
          filename: "x",
          mime_type: "text/plain",
          size: 1
        }
      });
    await Promise.all([attach(trashed, gone), attach(trashed, shared), attach(kept, shared)]);
    const remove = (userId, body) => call(userId, "POST /emails/delete", body);
    assert.equal((await remove(alice, { folder: "inbox" })).status, 400);
    assert.equal((await remove(alice, { ids: [] })).status, 400);
    await remove(bob, { ids: [trashed.$id] });
    await remove(bob, { folder: "trash" });
    assert.equal((await list("emails", alice, Query.startsWith("resend_id", "rm-"))).length, 3);
    assert.deepEqual((await remove(alice, { ids: [trashed.$id, kept.$id] })).data, { isDone: true });
    assert.deepEqual(
      (await list("emails", alice, Query.startsWith("resend_id", "rm-"), Query.orderAsc("resend_id"))).map(
        (row) => row.$id
      ),
      [kept.$id, other.$id]
    );
    await assert.rejects(storage.getFile({ bucketId, fileId: gone.$id }));
    await storage.getFile({ bucketId, fileId: shared.$id });
    assert.deepEqual((await remove(alice, { folder: "trash" })).data, { isDone: true });
    assert.equal((await list("emails", alice, Query.equal("folder", "trash"))).length, 0);
    await removeAll("rm-");
  });
  await t.test("sends pasted images so that the body can refer to them", async () => {
    const file = await storage.createFile({
      bucketId,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(Buffer.from("png"), "図.png"),
      permissions: [Permission.read(Role.user(alice))]
    });
    const box = await boxOf(alice);
    resendMock.set("POST /emails", [200, { id: "im-1" }]);
    const send = (extra) =>
      call(alice, "POST /send", {
        to: ["c@example.org"],
        subject: "図",
        text: "[画像]",
        mailboxId: box.id,
        requestId: ID.unique(),
        ...extra
      });
    const image = { id: file.$id, name: "図.png", type: "image/png", key: null, isInline: true };
    const html = `<p><img src="cid:${file.$id}"></p>`;
    assert.equal(
      (await send({ html, files: [image], scheduledAt: new Date(Date.now() + 9e5).toISOString() })).status,
      400
    );
    const result = await send({ html, files: [image, { ...image, id: "unused-id" }] });
    assert.deepEqual(result.data, { saved: true }, result.errors.join());
    const { attachments } = JSON.parse(calls.findLast((c) => c.key === "POST /emails").init.body);
    assert.deepEqual(
      attachments.map((item) => item.content_id),
      [file.$id]
    );
    const [row] = await list("emails", alice, Query.equal("resend_id", "im-1"));
    assert.equal(row.has_attachments, false);
    assert.equal((await listOpen("attachments", alice, Query.equal("email_id", row.$id)))[0].contentId, file.$id);
    await removeAll("im-");
  });
});

test("sender names and canceling a schedule", async (t) => {
  const lastSent = () => JSON.parse(calls.findLast((c) => c.key === "POST /emails").init.body);
  const box = await boxOf(alice);
  const message = {
    to: ["carol@example.org"],
    cc: ["dan@example.org"],
    subject: "予約",
    text: "本文",
    mailboxId: box.id
  };
  resendMock.set("GET /emails/out-2", [200, { message_id: "<out-2@ses.example>" }]);

  await t.test("rejects names and addresses usable for spoofing", async () => {
    for (const name of ["a <x@evil.example>", "a, b", "a\r\nBcc: x", 'a"b', "x".repeat(79)]) {
      assert.equal((await call(alice, "PUT /mailboxes", { ...box, senderName: name })).status, 400, name);
    }
    for (const fromLocal of ["a@evil.example", "a b", ".a", "a>", "a\nb"]) {
      const result = await call(alice, "POST /send", { ...message, requestId: "bad", fromLocal });
      assert.equal(result.status, 400, fromLocal);
    }
  });
  await t.test("uses the default name and address, which each email can override", async () => {
    const saved = await call(alice, "PUT /mailboxes", {
      ...box,
      senderName: "山田 アキ",
      senderLocal: "aki",
      signature: "山田\n"
    });
    assert.equal(saved.status, 200, saved.errors.join());
    assert.deepEqual(
      [saved.data.mailboxes[0].senderName, saved.data.mailboxes[0].senderLocal, saved.data.mailboxes[0].signature],
      ["山田 アキ", "aki", "山田"]
    );
    resendMock.set("POST /emails", [200, { id: "out-3" }]);
    await call(alice, "POST /send", { ...message, requestId: "s1" });
    assert.equal(lastSent().from, "山田 アキ <aki@mail.example.com>");
    assert.ok(!("html" in lastSent()));
    assert.equal(
      (await call(alice, "POST /send", { ...message, requestId: "long", html: "a".repeat(2_000_001) })).status,
      400
    );
    resendMock.set("POST /emails", [200, { id: "out-2" }]);
    const scheduledAt = new Date(Date.now() + 3_600_000).toISOString();
    const [parent] = await list("emails", alice, Query.equal("message_id", "<in-1@example.org>"));
    await call(alice, "POST /send", {
      ...message,
      requestId: "s2",
      fromLocal: "info",
      scheduledAt,
      replyToId: parent.$id,
      html: "<p><strong>本文</strong></p>"
    });
    assert.equal(lastSent().html, "<p><strong>本文</strong></p>");
    assert.equal(lastSent().from, "山田 アキ <info@mail.example.com>");
  });
  await t.test("cancels a scheduled email, and only for its owner", async () => {
    const [email] = await list("emails", alice, Query.equal("resend_id", "out-2"));
    await call(bob, "PUT /config", { domain: "bob.example.com", apiKey: "re_bob" });
    assert.equal((await call(bob, "POST /cancel", { id: email.$id })).status, 404);
    resendMock.set("POST /emails/out-2/cancel", [422, { message: "already sent" }]);
    assert.equal((await call(alice, "POST /cancel", { id: email.$id })).status, 400);
    assert.equal((await list("emails", alice, Query.equal("resend_id", "out-2"))).length, 1);

    resendMock.set("POST /emails/out-2/cancel", [200, { id: "out-2" }]);
    const result = await call(alice, "POST /cancel", { id: email.$id });
    assert.equal(result.status, 200, result.errors.join());
    assert.equal((await list("emails", alice, Query.equal("resend_id", "out-2"))).length, 0);
    const [plain] = await list("emails", alice, Query.equal("resend_id", "out-3"));
    assert.equal((await call(alice, "POST /cancel", { id: plain.$id })).status, 404);
    await db.deleteRow({ databaseId, tableId: "emails", rowId: plain.$id });
  });
});

test("sorting spam", async (t) => {
  const receive = async (id, from, dmarc) => {
    resendMock.set(`GET /emails/receiving/${id}`, [
      200,
      { from, to: ["me@mail.example.com"], subject: id, text: id, headers: {}, authentication: dmarc && { dmarc } }
    ]);
    const result = await webhook(id);
    assert.equal(result.status, 200, result.errors.join());
    const [row] = await list("emails", alice, Query.equal("resend_id", id));
    await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
    return row;
  };
  const rule = (userId, addresses, value) => call(userId, "PUT /senders", { addresses, rule: value });

  await t.test("moves only suspected spoofing to spam", async () => {
    const failed = await receive("s-1", "Eve <eve@example.net>", "fail");
    assert.deepEqual([failed.folder, failed.auth_result], ["spam", "fail"]);
    assert.equal((await receive("s-2", "eve@example.net", "gray")).folder, "inbox");
    assert.equal((await receive("s-3", "eve@example.net")).folder, "inbox");
  });
  await t.test("puts the user's decision first and lets it be removed", async () => {
    assert.equal((await rule(alice, ["Eve@Example.net"], "blocked")).status, 200);
    assert.equal((await receive("s-4", '"x@y.example" <EVE@example.net>', "pass")).folder, "spam");
    await rule(alice, ["eve@example.net"], "allowed");
    assert.equal((await receive("s-5", "eve@example.net", "fail")).folder, "inbox");
    await rule(alice, ["eve@example.net"], null);
    assert.equal((await rule(alice, ["eve@example.net"], null)).status, 200);
    assert.equal((await receive("s-6", "eve@example.net", "pass")).folder, "inbox");
  });
  await t.test("does not affect other users and rejects invalid values", async () => {
    await rule(bob, ["eve@example.net"], "blocked");
    assert.equal((await receive("s-7", "eve@example.net", "pass")).folder, "inbox");
    assert.equal((await rule(alice, ["not-an-address"], "blocked")).status, 400);
    assert.equal((await rule(alice, ["a@b.example"], "other")).status, 400);
    const [row] = await list("senders", bob);
    assert.deepEqual(row.$permissions, [Permission.read(Role.user(bob))]);
  });
});

test("importing emails", async () => {
  const send = (emails, userId = alice) => call(userId, "POST /emails/import", { emails });
  const box = await boxOf(alice);
  const own = `${box.local || "me"}@${box.domain}`;
  const mail = async (id, { text = "本文", html = "", files = [], ...extra } = {}) => {
    const messageId = extra.messageId ?? `<${id}@old.example>`;
    const digest = "0123456789abcdef0123456789abcdef0123";
    const rowId = await makeStableId(alice, "imported", messageId || digest);
    return {
      messageId,
      digest,
      from: "Old <old@old.example>",
      to: [own],
      date: "2020-02-03T04:05:06Z",
      ...(await sealEmail(keys.get(alice), alice, rowId, { subject: id, text, html })),
      files: await Promise.all(
        files.map(async ({ fileId, size, ...info }, index) => {
          const infoId = await makeStableId(rowId, index);
          return { fileId, size, ...(await sealFileInfo(keys.get(alice), alice, infoId, info)) };
        })
      ),
      ...extra
    };
  };
  assert.equal((await send([])).status, 400);
  assert.equal((await send([null])).status, 400);
  assert.equal((await send(Array(21).fill(await mail("x")))).status, 400);

  const tidy = await mail("x");
  for (const bad of [{ sealed_head: undefined }, { sealed_words: "あ" }, { messageId: "", digest: "x" }]) {
    assert.equal((await send([{ ...tidy, ...bad }])).status, 400, JSON.stringify(bad));
  }
  assert.equal((await send([{ ...tidy, key_id: "old" }])).status, 409);

  const upload = { size: 3, index: 0, data: Buffer.from("abc").toString("base64") };
  const { id: fileId } = (await call(alice, "POST /files", upload)).data;
  const file = { fileId, filename: "a.txt", type: "text/plain", contentId: null, fileKey: "k" };
  const stolen = await mail("stolen", { files: [file] });
  for (const row of [stolen, ...stolen.files]) row.key_id = keys.get(bob).id;
  assert.equal((await send([stolen], bob)).data.error, ja.attachmentNotFound);

  // The answers come before the email that they answer
  const answer = { inReplyTo: "<i-1@old.example>", references: ["<i-1@old.example>"] };
  const { data, errors } = await send(
    await Promise.all([
      mail("i-3", { ...answer, folder: "inbox", isRead: false, isStarred: true, labels: ["nobody"] }),
      mail("i-2", { ...answer, from: own, to: ["old@old.example"], folder: "sent" }),
      mail("i-1", { hasFile: true, files: [file, { ...file, fileId: null, filename: "big.zip", size: 99_000_000 }] }),
      mail("i-1"),
      mail("no-id", { messageId: "", folder: "snoozed", date: "2999-01-01", text: "", html: "<p>配当</p>" })
    ])
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(data.added, [true, true, true, false, true]);
  const rows = new Map((await listOpen("emails", alice, Query.isNull("resend_id"))).map((row) => [row.subject, row]));
  const [first, second, third, last] = ["i-1", "i-2", "i-3", "no-id"].map((id) => rows.get(id));
  assert.equal(new Set([first, second, third].map((row) => row.thread_id)).size, 1);
  assert.deepEqual([first.folder, first.is_read, first.has_attachments], ["archive", true, true]);
  assert.deepEqual([second.folder, second.mailboxes, first.mailboxes], ["sent", [box.id], [box.id]]);
  assert.deepEqual([third.folder, third.is_read, third.is_starred, third.labels], ["inbox", false, true, []]);
  assert.equal(Date.parse(first.sorted_at), Date.parse("2020-02-03T04:05:06Z"));
  assert.deepEqual([last.folder, last.search_text], ["archive", "配当"]);
  assert.ok(Date.parse(last.date) <= Date.now());
  assert.deepEqual(first.$permissions, [Permission.read(Role.user(alice))]);
  const files = await listOpen("attachments", alice, Query.equal("email_id", first.$id), Query.orderDesc("size"));
  assert.deepEqual(
    files.map(({ file_id, size, filename }) => [file_id, size, filename]),
    [
      [null, 99_000_000, "big.zip"],
      [fileId, 3, "a.txt"]
    ]
  );

  await call(alice, "POST /mailboxes/assign", {});
  const sent = (await listOpen("emails", alice, Query.equal("folder", "sent"))).find((row) => row.subject === "i-2");
  assert.deepEqual(sent.mailboxes, [box.id]);
  assert.deepEqual((await send([await mail("i-2")])).data.added, [false]);
  const ids = [...rows.values()].map(({ $id }) => $id);
  await call(alice, "PATCH /emails", { ids, changes: { folder: "trash" } });
  assert.equal((await call(alice, "POST /emails/delete", { ids })).status, 200);
  assert.equal((await list("emails", alice, Query.isNull("resend_id"))).length, 0);
});

test("contacts", async () => {
  const put = (userId, body) => call(userId, "PUT /contacts", body);
  assert.equal((await put(alice, { address: "nope" })).status, 400);
  assert.equal((await put(alice, { address: "a@b.example", name: "x".repeat(101) })).status, 400);
  const { id } = (await put(alice, { address: "Yamada <Yamada@Example.com>", name: " 山田  太郎 ", note: "取引先" }))
    .data;
  const [row] = await list("contacts", alice);
  assert.deepEqual([row.$id, row.address, row.name, row.note], [id, "yamada@example.com", "山田 太郎", "取引先"]);
  assert.deepEqual(row.$permissions, [Permission.read(Role.user(alice))]);
  assert.equal((await put(alice, { address: "yamada@example.com" })).status, 400);
  assert.equal((await put(bob, { id, address: "yamada@example.com" })).status, 404);
  await call(bob, "POST /contacts/delete", { id });
  const moved = (await put(alice, { id, address: "new@example.com", name: "山田" })).data;
  assert.notEqual(moved.id, id);
  assert.deepEqual(
    (await list("contacts", alice)).map(({ address }) => address),
    ["new@example.com"]
  );
  await call(alice, "POST /contacts/delete", { id: moved.id });
  assert.equal((await list("contacts", alice)).length, 0);
});

test("automatic replies", async (t) => {
  const vacation = { isOn: true, subject: "不在のお知らせ", text: "来週戻ります。" };
  const save = (body) => call(alice, "PUT /vacation", { ...vacation, ...body });
  const box = await boxOf(alice);
  const own = `${box.local || "me"}@${box.domain}`;
  let count = 0;
  resendMock.set("POST /emails", [200, { id: "auto-reply" }]);
  const receive = async (email) => {
    const id = `auto-${++count}`;
    resendMock.set(`GET /emails/receiving/${id}`, [
      200,
      {
        from: `person${count}@friend.example`,
        to: [own],
        subject: "秘密の件名",
        text: "こんにちは",
        message_id: `<${id}@friend.example>`,
        headers: {},
        authentication: { dmarc: "pass" },
        ...email
      }
    ]);
    const before = calls.length;
    const result = await webhook(id);
    assert.equal(result.status, 200, result.errors.join());
    const sent = calls.slice(before).filter(({ key }) => key === "POST /emails");
    return {
      sent: sent.map(({ init }) => ({ ...JSON.parse(init.body), key: init.headers["Idempotency-Key"] })),
      result
    };
  };

  await t.test("checks what is saved", async () => {
    assert.deepEqual((await call(alice, "GET /vacation")).data, {});
    assert.equal((await save({ text: " " })).status, 400);
    assert.equal((await save({ from: "2030-01-02", until: "2030-01-01" })).status, 400);
    assert.equal((await save({ until: "2020-01-01" })).status, 400);
    assert.equal((await save({ from: "x" })).status, 400);
    assert.equal((await receive({})).sent.length, 0);
    assert.equal((await save({})).status, 200);
    assert.equal((await call(alice, "GET /vacation")).data.subject, vacation.subject);
  });
  await t.test("answers a person once, without repeating their words", async () => {
    const from = "Friend <friend@friend.example>";
    const { sent } = await receive({ from });
    assert.equal(sent.length, 1);
    assert.deepEqual(
      [sent[0].to, sent[0].subject, sent[0].text],
      [["friend@friend.example"], "不在のお知らせ", "来週戻ります。"]
    );
    assert.ok(sent[0].from.includes(box.domain) && sent[0].key);
    assert.equal(sent[0].headers["Auto-Submitted"], "auto-replied");
    assert.equal(sent[0].headers["In-Reply-To"], `<auto-${count}@friend.example>`);
    assert.ok(!JSON.stringify(sent[0]).includes("秘密"));
    assert.equal((await receive({ from })).sent.length, 0);
    const [row] = (await list("auto_replies", alice)).filter(({ $permissions }) => !$permissions.length);
    const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000).toISOString();
    await db.updateRow({ databaseId, tableId: "auto_replies", rowId: row.$id, data: { sent_at: fiveDaysAgo } });
    assert.equal((await receive({ from })).sent.length, 1);
  });
  await t.test("answers emails that arrive together once", async () => {
    const from = "twice@friend.example";
    const both = await Promise.all([receive({ from }), receive({ from })]);
    assert.ok(both.every(({ result }) => result.status === 200));
    const total = calls.filter(({ key, init }) => key === "POST /emails" && init.body.includes(from)).length;
    assert.equal(total, 1);
  });
  await t.test("stays silent for machines, lists, forgeries, blind copies and own addresses", async () => {
    const silent = {
      auto: { headers: { "Auto-Submitted": "auto-replied" } },
      generated: { headers: { "auto-submitted": "auto-generated" } },
      suppress: { headers: { "X-Auto-Response-Suppress": "All" } },
      bulk: { headers: { Precedence: "bulk" } },
      list: { headers: { "List-Id": "<list.example>" } },
      newsletter: { headers: { "List-Unsubscribe": "<https://x.example>" } },
      bounce: { headers: { "Return-Path": "<>" } },
      robot: { from: "no-reply@friend.example" },
      daemon: { from: "MAILER-DAEMON@friend.example" },
      forged: { authentication: { dmarc: "fail" } },
      unsigned: { authentication: { dmarc: "none", spf: "fail" } },
      unknown: { authentication: undefined },
      hidden: { to: ["someone@else.example"], received_for: [own] },
      own: { from: `other@${box.domain}` }
    };
    for (const [name, email] of Object.entries(silent)) assert.equal((await receive(email)).sent.length, 0, name);
  });
  await t.test("can answer only known people, and only during the period", async () => {
    await save({ onlyKnown: true });
    assert.equal((await receive({ from: "stranger@friend.example" })).sent.length, 0);
    const { id } = (await call(alice, "PUT /contacts", { address: "known@friend.example" })).data;
    assert.equal((await receive({ from: "known@friend.example" })).sent.length, 1);
    await call(alice, "POST /contacts/delete", { id });
    await save({ from: new Date(Date.now() + 3_600_000).toISOString() });
    assert.equal((await receive({})).sent.length, 0);
    await save({ from: "2020-01-01", until: new Date(Date.now() + 3_600_000).toISOString() });
    assert.equal((await receive({})).sent.length, 1);
  });
  await t.test("keeps the email when the reply fails, and stops at the daily limit", async () => {
    resendMock.set("POST /emails", [422, { message: "no" }]);
    const { result } = await receive({});
    assert.match(result.errors.join(), /Automatic reply/);
    assert.equal((await list("emails", alice, Query.equal("resend_id", `auto-${count}`))).length, 1);
    resendMock.set("POST /emails", [200, { id: "auto-reply" }]);
    const have = (await list("auto_replies", alice)).length;
    const rows = Array.from({ length: 100 - have }, () => ({ user_id: alice, sent_at: new Date().toISOString() }));
    for (let i = 0; i < rows.length; i += 10) {
      await Promise.all(
        rows
          .slice(i, i + 10)
          .map((data) => db.createRow({ databaseId, tableId: "auto_replies", rowId: ID.unique(), data }))
      );
    }
    assert.equal((await receive({})).sent.length, 0);
  });
  await call(alice, "PUT /vacation", { ...vacation, isOn: false });
  await db.deleteRows({ databaseId, tableId: "auto_replies", queries: [Query.equal("user_id", alice)] });
  const ids = (await list("emails", alice, Query.startsWith("resend_id", "auto-"))).map(({ $id }) => $id);
  if (ids.length) await db.deleteRows({ databaseId, tableId: "emails", queries: [Query.equal("$id", ids)] });
});

test("labels and rules", async (t) => {
  const color = "#3b62a8";
  const newLabel = async (userId, name) => (await call(userId, "PUT /labels", { name, color })).data.id;
  const receive = async (id, email, keep = false) => {
    resendMock.set(`GET /emails/receiving/${id}`, [
      200,
      {
        from: "Shop <news@shop.example>",
        to: ["me@mail.example.com"],
        subject: "セール",
        text: id,
        headers: {},
        ...email
      }
    ]);
    const result = await webhook(id);
    assert.equal(result.status, 200, result.errors.join());
    const [row] = await list("emails", alice, Query.equal("resend_id", id));
    if (!keep) await db.deleteRow({ databaseId, tableId: "emails", rowId: row.$id });
    return row;
  };
  const work = await newLabel(alice, "仕事");
  const shop = await newLabel(alice, "買い物");
  const bobs = await newLabel(bob, "仕事");

  await t.test("validates labels and renames them", async () => {
    const put = (body) => call(alice, "PUT /labels", { color, ...body });
    assert.equal((await put({ name: " " })).status, 400);
    assert.equal((await put({ name: "仕事" })).status, 400);
    assert.equal((await put({ name: "x", color: "red;x" })).status, 400);
    assert.equal((await put({ name: "x", id: bobs })).status, 404);
    assert.equal((await put({ name: "お仕事", id: work })).status, 200);
    const [row] = await list("labels", bob);
    assert.deepEqual([row.name, row.$permissions], ["仕事", [Permission.read(Role.user(bob))]]);
  });
  await t.test("validates rules", async () => {
    const put = (body) => call(alice, "PUT /filters", body);
    assert.equal((await put({ archive: true })).status, 400);
    assert.equal((await put({ from: "a" })).status, 400);
    assert.equal((await put({ from: "a", labelId: bobs })).status, 404);
  });
  await t.test("applies every matching rule to incoming mail", async () => {
    await call(alice, "PUT /filters", { from: "@SHOP.example", labelId: shop });
    await call(alice, "PUT /filters", { from: "shop", subject: "セール", archive: true, markRead: true });
    await call(alice, "PUT /filters", { to: "work@", labelId: work });
    await call(bob, "PUT /filters", { from: "shop", labelId: bobs });
    const sale = await receive("f-1", {});
    assert.deepEqual([sale.folder, sale.is_read, sale.labels], ["archive", true, [shop]]);
    const other = await receive("f-2", { subject: "発送", cc: ["Work@mail.example.com"] });
    assert.deepEqual([other.folder, other.is_read, other.labels.toSorted()], ["inbox", false, [shop, work].toSorted()]);
    const spam = await receive("f-3", { authentication: { dmarc: "fail" } });
    assert.deepEqual([spam.folder, spam.is_read, spam.labels], ["spam", false, []]);
  });
  await t.test("combines body, exclusion, mailbox and attachment conditions", async () => {
    const put = async (body) => (await call(alice, "PUT /filters", { from: "@rules.example", ...body })).data;
    assert.equal((await call(alice, "PUT /filters", { except: "a", star: true })).status, 400);
    assert.match((await put({ mailboxId: "nobody", star: true })).error, /受信箱が見つかりません/);
    const mailboxId = (await boxOf(alice)).id;
    const ids = await Promise.all([
      put({ body: "配当", star: true }),
      put({ body: "広告", except: "重要", archive: true, trash: true }),
      put({ mailboxId, hasFile: true, markRead: true })
    ]).then((rows) => rows.map(({ id }) => id));
    const mails = {
      "f-body": { html: "<p>今月の<b>配当</b>です</p>", text: null },
      "f-ad": { text: "広告です" },
      "f-ad-keep": { text: "広告ですが重要です" },
      "f-other": { text: "ふつう" }
    };
    const base = { from: "a@rules.example", subject: "お知らせ" };
    const state = ({ folder, is_starred, is_read }) => [folder, is_starred, is_read];
    const expected = [
      ["inbox", true, false],
      ["trash", false, false],
      ["inbox", false, false],
      ["inbox", false, false]
    ];
    const rows = [];
    for (const [id, mail] of Object.entries(mails)) rows.push(await receive(id, { ...base, ...mail }, true));
    assert.deepEqual(rows.map(state), expected);
    const [filter] = await list("filters", alice, Query.equal("$id", ids[1]));
    assert.deepEqual([filter.archive, filter.trash], [false, true]);

    const target = (row) => ({ databaseId, tableId: "emails", rowId: row.$id });
    await Promise.all(rows.map((row) => db.deleteRow(target(row))));
    for (const id of ids) await call(alice, "POST /filters/delete", { id });
  });
  await t.test("adds and removes a label per email and keeps the others", async () => {
    const email = await receive("f-4", { subject: "発送" }, true);
    const set = (userId, id, on) => call(userId, "PATCH /emails", { ids: [email.$id], changes: { label: { id, on } } });
    const labels = async () => (await db.getRow({ databaseId, tableId: "emails", rowId: email.$id })).labels.toSorted();
    await set(alice, work, true);
    assert.deepEqual(await labels(), [shop, work].toSorted());
    assert.equal((await set(alice, bobs, true)).status, 404);
    await set(bob, bobs, true);
    await set(alice, work, false);
    assert.deepEqual(await labels(), [shop]);
  });
  await t.test("removes a deleted label from emails and rules", async () => {
    assert.equal((await call(bob, "POST /labels/delete", { id: shop })).status, 404);
    const removed = await call(alice, "POST /labels/delete", { id: shop });
    assert.equal(removed.status, 200, removed.errors.join());
    const [email] = await list("emails", alice, Query.equal("resend_id", "f-4"));
    assert.deepEqual(email.labels, []);
    await db.deleteRow({ databaseId, tableId: "emails", rowId: email.$id });
    const filters = await list("filters", alice);
    assert.equal(filters.length, 2);
    assert.ok(filters.every((filter) => filter.label_id !== shop));
    assert.equal((await call(bob, "POST /filters/delete", { id: filters[0].$id })).status, 404);
    const edited = { id: filters[0].$id, subject: "領収書", markRead: true };
    assert.equal((await call(bob, "PUT /filters", edited)).status, 404);
    assert.equal((await call(alice, "PUT /filters", edited)).data.id, edited.id);
    const saved = (await list("filters", alice)).find((filter) => filter.$id === edited.id);
    assert.deepEqual(
      [saved.from_text, saved.subject_text, saved.archive, saved.mark_read],
      ["", "領収書", false, true]
    );
    for (const { $id } of filters) await call(alice, "POST /filters/delete", { id: $id });
    assert.equal((await list("filters", alice)).length, 0);
  });
});

test("multiple inboxes", async (t) => {
  const put = (body, userId = alice) => call(userId, "PUT /mailboxes", body);
  const receive = async (id, fields) => {
    resendMock.set(`GET /emails/receiving/${id}`, [
      200,
      { from: "carol@example.org", subject: id, text: "x", headers: {}, message_id: `<${id}@x>`, ...fields }
    ]);
    const result = await webhook(id);
    assert.equal(result.status, 200, result.errors.join());
    return (await list("emails", alice, Query.equal("message_id", `<${id}@x>`)))[0];
  };
  const assign = async () => {
    let cursor = null;
    let changed = 0;
    do {
      const { data, errors } = await call(alice, "POST /mailboxes/assign", { cursor });
      assert.deepEqual(errors, []);
      ({ cursor } = data);
      changed += data.changed;
    } while (cursor);
    return changed;
  };
  const rest = await boxOf(alice);
  const before = await receive("box-0", { to: ["Shop@mail.example.com"] });
  let shop;

  await t.test("rejects invalid inboxes", async () => {
    const good = { name: "お店", domain: "mail.example.com", local: "shop" };
    assert.equal((await put({ ...good, name: "" })).status, 400);
    assert.equal((await put({ ...good, name: rest.name })).status, 400);
    assert.equal((await put({ ...good, local: "a@b" })).status, 400);
    assert.equal((await put({ ...good, local: "" })).status, 400);
    assert.equal((await put({ ...good, domain: "other.example.com" })).status, 400);
    assert.equal((await put({ ...good, id: "nope" })).status, 404);
    const saved = await put({ ...good, local: "Shop", senderName: "山田商店", senderLocal: "x" });
    assert.equal(saved.status, 200, saved.errors.join());
    shop = saved.data.mailboxes[1];
    assert.deepEqual([shop.local, shop.senderLocal, saved.data.mailboxes[0].id], ["shop", "", rest.id]);
    assert.equal((await put({ ...good, name: "別名" })).status, 400);
    assert.equal(
      (await put({ ...shop, domain: "evil.example", local: "x", name: "お店2" })).data.mailboxes[1].domain,
      "mail.example.com"
    );
  });
  await t.test("sorts by address, using the actual delivery address for Bcc and forwarding", async () => {
    const ids = async (id, fields) => (await receive(id, fields)).mailboxes;
    assert.deepEqual(await ids("box-1", { to: ["お店 <SHOP@mail.example.com>"] }), [shop.id]);
    assert.deepEqual(await ids("box-2", { to: ["any@mail.example.com"], cc: ["shop+a@mail.example.com"] }), [
      rest.id,
      shop.id
    ]);
    assert.deepEqual(await ids("box-3", { to: ["list@other.example"], received_for: ["shop@mail.example.com"] }), [
      shop.id
    ]);
    assert.deepEqual(await ids("box-4", { to: ["x@unknown.example"] }), []);
    assert.deepEqual(await ids("box-5", { to: ["x@evil-mail.example.com"] }), []);
  });
  await t.test("sends only from its own address in a single-address inbox", async () => {
    resendMock.set("POST /emails", [200, { id: "out-shop" }]);
    resendMock.set("GET /emails/out-shop", [200, { message_id: "<out-shop@x>" }]);
    const message = {
      to: ["carol@example.org"],
      subject: "お店から",
      text: "x",
      mailboxId: shop.id,
      requestId: "shop"
    };
    await call(alice, "POST /send", { ...message, fromLocal: "other" });
    assert.equal(
      JSON.parse(calls.findLast((c) => c.key === "POST /emails").init.body).from,
      "山田商店 <shop@mail.example.com>"
    );
    const [sent] = await list("emails", alice, Query.equal("message_id", "<out-shop@x>"));
    assert.deepEqual(sent.mailboxes, [shop.id]);
  });
  await t.test("reassigns past mail to the current inboxes", async () => {
    assert.deepEqual(before.mailboxes, [rest.id]);
    assert.ok((await assign()) > 0);
    const row = await db.getRow({ databaseId, tableId: "emails", rowId: before.$id });
    assert.deepEqual(row.mailboxes, [shop.id]);
    const [bcc] = await list("emails", alice, Query.equal("message_id", "<box-3@x>"));
    const [sent] = await list("emails", alice, Query.equal("message_id", "<out-shop@x>"));
    assert.deepEqual([bcc.mailboxes, sent.mailboxes], [[shop.id], [shop.id]]);
    assert.equal(await assign(), 0);
  });
  await t.test("puts the default inbox first and keeps mail when an inbox is deleted", async () => {
    assert.equal((await put({ ...shop, isDefault: true })).data.mailboxes[0].id, shop.id);
    const count = (await list("emails", alice)).length;
    assert.equal((await call(alice, "POST /mailboxes/delete", { id: shop.id })).data.mailboxes.length, 1);
    assert.equal((await call(alice, "POST /mailboxes/delete", { id: rest.id })).status, 400);
    await assign();
    const rows = await list("emails", alice);
    assert.equal(rows.length, count);
    assert.ok(rows.every((row) => !row.mailboxes?.includes(shop.id)));
  });
  await t.test("creates an inbox with a new domain and removes it with the domain", async () => {
    const added = await call(alice, "PUT /config", { domain: "shop.example.com" });
    assert.deepEqual(added.data.domains, ["mail.example.com", "shop.example.com"]);
    assert.equal(added.data.mailboxes[1].domain, "shop.example.com");
    const again = await call(alice, "PUT /config", { domain: "shop.example.com" });
    assert.equal(again.data.mailboxes.length, 2);
    assert.equal((await call(alice, "POST /connect/remove", { domain: "nope.example" })).status, 404);
    const removed = await call(alice, "POST /connect/remove", { domain: "mail.example.com" });
    assert.deepEqual([removed.data.domains, removed.data.mailboxes.length], [["shop.example.com"], 1]);
    assert.equal((await call(alice, "POST /connect/remove", { domain: "shop.example.com" })).status, 400);
    await call(alice, "PUT /config", { domain: "mail.example.com" });
  });
});

test("retries a send once after a dropped connection, never running it twice", async () => {
  resendMock.set("POST /emails", [200, { id: "out-retry" }]);
  resendMock.set("GET /emails/out-retry", [200, { message_id: "<out-retry@x>" }]);
  const { id: mailboxId } = await boxOf(alice);
  const send = (requestId) =>
    call(alice, "POST /send", { to: ["x@example.org"], subject: "再送", text: "a", requestId, mailboxId });
  const sends = () => calls.filter(({ key }) => key === "POST /emails");

  const before = sends().length;
  dropped.set("POST /emails", 1);
  assert.deepEqual((await send("retry-1")).data, { saved: true });
  const [first, second] = sends()
    .slice(before)
    .map(({ init }) => init.headers["Idempotency-Key"]);
  assert.ok(first && first === second);

  dropped.set("POST /emails", 2);
  const failed = await send("retry-2");
  assert.deepEqual([failed.status, failed.errors.length], [502, 0]);
  assert.match(failed.data.error, /Resendに接続できませんでした/);

  dropped.set("GET /domains", 2);
  assert.deepEqual((await call(alice, "GET /connect/status")).data, { key: "unreachable" });

  // Registering the webhook twice would create two of them
  const domain = {
    id: "d1",
    name: (await call(alice, "GET /config")).data.domains[0],
    capabilities: { receiving: "enabled" }
  };
  resendMock.set("GET /domains", [200, { data: [domain] }]);
  resendMock.set("GET /domains/d1", [200, domain]);
  resendMock.set("GET /webhooks", [200, { data: [] }]);
  const hooks = () => calls.filter(({ key }) => key === "POST /webhooks").length;
  const count = hooks();
  dropped.set("POST /webhooks", 1);
  assert.equal((await call(alice, "POST /connect/receiving", { domain: domain.name })).status, 502);
  assert.equal(hooks(), count + 1);
});

test("bulk actions change only the user's own mail", async () => {
  const ids = (await list("emails", alice)).map((email) => email.$id);
  await call(bob, "PATCH /emails", { ids, changes: { folder: "trash" } });
  assert.equal((await list("emails", alice, Query.equal("folder", "trash"))).length, 0);
  assert.equal((await call(alice, "PATCH /emails", { ids, changes: { user_id: bob } })).status, 400);
  const done = await call(alice, "PATCH /emails", { ids, changes: { is_read: true, folder: "archive" } });
  assert.equal(done.status, 200, done.errors.join());
  assert.equal(
    (await list("emails", alice, Query.equal("folder", "archive"), Query.equal("is_read", true))).length,
    ids.length
  );
});

test("only snoozed mail whose time has come returns to the inbox", async () => {
  const [due, later] = await list("emails", alice);
  const snooze = (id, until) =>
    call(alice, "PATCH /emails", { ids: [id], changes: { folder: "snoozed", snoozed_until: until } });
  assert.equal((await snooze(due.$id, "いつか")).status, 400);
  const past = new Date(Date.now() - 60_000).toISOString();
  await snooze(due.$id, past);
  await snooze(later.$id, new Date(Date.now() + 3_600_000).toISOString());
  await run(wake, { method: "POST" });

  const get = (rowId) => db.getRow({ databaseId, tableId: "emails", rowId });
  const [woken, waiting] = await Promise.all([get(due.$id), get(later.$id)]);
  assert.deepEqual([woken.folder, woken.is_read, woken.snoozed_until], ["inbox", false, null]);
  assert.equal(Date.parse(woken.sorted_at), Date.parse(past));
  assert.equal(woken.date, due.date);
  assert.equal(waiting.folder, "snoozed");
});

async function makeUser(name, isConfirmed = true) {
  const userId = ID.unique();
  const password = ID.unique() + ID.unique();
  await users.create({ userId, email: `${name}-${userId}@example.com`, password });
  await users.updateEmailVerification({ userId, emailVerification: isConfirmed });
  const own = [Permission.read(Role.user(userId)), Permission.update(Role.user(userId))];
  const add = (tableId, data) =>
    db.createRow({ databaseId, tableId, rowId: ID.unique(), data: { user_id: userId, ...data }, permissions: own });
  const upload = (bytes = 10) =>
    storage.createFile({
      bucketId,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(Buffer.alloc(bytes, "x"), "a.txt"),
      permissions: own
    });
  const attach = (email_id, file) =>
    add("attachments", {
      email_id,
      file_id: file.$id,
      filename: "a.txt",
      mime_type: "text/plain",
      size: file.sizeOriginal
    });
  const mail = (data) => {
    const now = new Date().toISOString();
    return add("emails", { from_address: "a@example.net", folder: "inbox", date: now, sorted_at: now, ...data });
  };
  return { userId, password, add, upload, attach, mail };
}
const fileExists = (file) =>
  storage.getFile({ bucketId, fileId: file.$id }).then(
    () => true,
    () => false
  );

test("storage, cleanup and account deletion", async (t) => {
  const carol = await makeUser("carol");
  const { userId, password, add, upload, attach, mail } = carol;
  t.after(async () => {
    delete process.env.STORAGE_LIMIT_MB;
    await users.delete({ userId }).catch(() => {});
  });
  const [attached, drafted, inBody, inTemplate, loose] = await Promise.all([1, 2, 3, 4, 5].map((n) => upload(n * 100)));
  const [first, second] = await Promise.all([mail({ size: 1000 }), mail({ size: 24 })]);
  await Promise.all([
    attach(first.$id, attached),
    attach(second.$id, attached),
    add("drafts", { attachments: JSON.stringify([{ fileId: drafted.$id, size: 200 }]) }),
    add("drafts", { attachments: "not json", body_html: `<img src="cid:${inBody.$id}">` }),
    add("templates", { name: "a", body_html: `<img src="cid:${inTemplate.$id}">` })
  ]);

  await t.test("counts a file used by two emails once", async () => {
    const { data } = await call(userId, "GET /usage");
    assert.deepEqual(data, { used: 1000 + 24 + 100, limit: 500 * 1024 * 1024 });
    assert.equal((await call(bob, "GET /usage")).data.used < data.used + 1e6, true);
  });

  await t.test("refuses to send or receive when full, and works again with room", async () => {
    await call(userId, "PUT /config", { domain: "carol.example.com", apiKey: "re_carol", webhookSecret: secret });
    const receiving = "GET /emails/receiving/in-carol";
    resendMock.set(receiving, [
      200,
      { from: "a@example.net", to: ["x@carol.example.com"], subject: "s", text: "あ", html: null }
    ]);
    const box = await boxOf(userId);
    process.env.STORAGE_LIMIT_MB = String(1000 / 1024 / 1024);
    const sent = await call(userId, "POST /send", {
      to: ["a@example.net"],
      subject: "s",
      text: "t",
      requestId: "r-carol",
      mailboxId: box.id,
      fromLocal: "me"
    });
    assert.deepEqual([sent.status, sent.data.error], [400, ja.storageFull]);
    assert.equal((await webhook("in-carol", { uid: userId })).status, 503);
    assert.equal((await list("emails", userId, Query.equal("resend_id", "in-carol"))).length, 0);
    delete process.env.STORAGE_LIMIT_MB;
    assert.equal((await webhook("in-carol", { uid: userId })).status, 200);
    assert.equal((await list("emails", userId, Query.equal("resend_id", "in-carol")))[0].size, 3);
  });

  await t.test("deletes only files that nothing uses", async () => {
    const files = [attached, drafted, inBody, inTemplate, loose];
    assert.equal(await clean({ db, storage }, files, 0), 1);
    assert.deepEqual(await Promise.all(files.map(fileExists)), [true, true, true, true, false]);
  });

  await t.test("keeps a file that is attached between the two checks", async () => {
    const late = await upload();
    const cleaning = clean({ db, storage }, [late], 3000);
    await attach(first.$id, late);
    assert.equal(await cleaning, 0);
    assert.ok(await fileExists(late));
  });

  await t.test("does not delete the account without the right password", async () => {
    for (const body of [{}, { password: "wrong-password" }]) {
      const { status, data } = await call(userId, "POST /account/delete", body);
      assert.deepEqual([status, data.error], [400, ja.wrongPassword]);
    }
    assert.equal((await list("emails", userId)).length, 3);
  });

  await t.test("checks the password without logging in", async () => {
    await checkPassword(users, userId, password);
    assert.equal((await users.listSessions({ userId })).total, 0);
  });

  await t.test("stops after ten wrong passwords in an hour, for that user only", async () => {
    const other = await makeUser("tries");
    const attempt = (value) =>
      checkPassword(users, other.userId, value).then(
        () => "ok",
        (error) => error.message
      );
    for (let n = 0; n < 9; n += 1) assert.equal(await attempt("wrong"), "wrongPassword");
    assert.equal(await attempt(other.password), "ok");
    for (let n = 0; n < 10; n += 1) assert.equal(await attempt("wrong"), "wrongPassword");
    assert.equal(await attempt(other.password), "tooManyTries");
    await checkPassword(users, userId, password);
    await users.delete({ userId: other.userId });
  });

  await t.test("deletes everything of the user, and nothing of others", async () => {
    // A draft that names someone else's file must not delete it
    const others = await storage.createFile({
      bucketId,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(Buffer.from("bob"), "b.txt"),
      permissions: [Permission.read(Role.user(bob))]
    });
    await add("drafts", { attachments: JSON.stringify([{ fileId: others.$id }]) });
    await add("labels", { name: "a", color: "#112233" });
    const { data } = await call(userId, "POST /files", {
      size: 3,
      index: 0,
      data: btoa("abc")
    });
    const uploaded = { $id: data.id };
    assert.ok(await fileExists(uploaded));
    const before = (await list("emails", alice)).length;
    const endpoint = `https://app.example.com/webhooks/resend?uid=${userId}`;
    resendMock.set("GET /webhooks", [
      200,
      {
        data: [
          { id: "other", endpoint: "https://x.example" },
          { id: "wc", endpoint }
        ]
      }
    ]);
    resendMock.set("DELETE /webhooks/wc", [200, {}]);

    const deleted = await call(userId, "POST /account/delete", { password });
    assert.deepEqual([deleted.status, deleted.data, deleted.errors], [200, { isDone: true }, []]);
    assert.ok(calls.some(({ key }) => key === "DELETE /webhooks/wc"));
    assert.ok(!calls.some(({ key }) => key === "DELETE /webhooks/other"));
    for (const tableId of [
      "emails",
      "attachments",
      "drafts",
      "templates",
      "labels",
      "senders",
      "filters",
      "deliveries",
      "push_subscriptions",
      "uploads"
    ]) {
      assert.equal((await list(tableId, userId)).length, 0, tableId);
    }
    await assert.rejects(users.get({ userId }), { code: 404 });
    await assert.rejects(db.getRow({ databaseId, tableId: "resend_configs", rowId: userId }), { code: 404 });
    assert.deepEqual(await Promise.all([attached, uploaded, others].map(fileExists)), [false, false, true]);
    assert.equal((await list("emails", alice)).length, before);
    assert.equal((await webhook("in-later", { uid: userId })).status, 401);
    // These were not uploaded through the app, so the daily cleanup removes them
    assert.equal(await clean({ db, storage }, [drafted, inBody, inTemplate], 0), 3);
    await storage.deleteFile({ bucketId, fileId: others.$id });
  });
});

test("everything the browser saves goes through the limit", async (t) => {
  const dave = await makeUser("dave");
  const { userId } = dave;
  await giveKey(userId);
  const MB = 1024 * 1024;
  const limit = (bytes) => (process.env.STORAGE_LIMIT_MB = String(bytes / MB));
  const used = async () => (await call(userId, "GET /usage")).data.used;
  const piece = (size, index, id, data = Buffer.alloc(Math.min(5 * MB, size - index * 5 * MB), 65 + index)) =>
    call(userId, "POST /files", {
      id,
      size,
      index,
      data: data.toString("base64")
    });
  t.after(async () => {
    delete process.env.STORAGE_LIMIT_MB;
    for (const { $id } of await list("uploads", userId)) {
      await storage.deleteFile({ bucketId, fileId: $id }).catch(() => {});
      await db.deleteRow({ databaseId, tableId: "uploads", rowId: $id });
    }
    for (const tableId of ["drafts", "templates", "attachments", "emails", "keys"]) {
      for (const row of await list(tableId, userId)) await db.deleteRow({ databaseId, tableId, rowId: row.$id });
    }
    await users.delete({ userId });
  });

  await t.test("stores a file sent in pieces, readable only by its owner", async () => {
    const size = 11 * MB;
    const first = await piece(size, 0);
    assert.deepEqual([first.status, first.data.isDone], [200, false], first.errors.join());
    const { id } = first.data;
    assert.equal(await used(), size);
    assert.equal(
      (await call(bob, "POST /files", { id, size, index: 1, data: Buffer.alloc(5 * MB).toString("base64") })).status,
      400
    );
    assert.equal((await piece(size, 1, id)).data.isDone, false);
    const last = await piece(size, 2, id);
    assert.equal(last.data.isDone, true, last.errors.join());
    const file = await storage.getFile({ bucketId, fileId: id });
    assert.deepEqual(
      [file.name, file.sizeOriginal, file.$permissions],
      ["file", size, [Permission.read(Role.user(userId))]]
    );
    const content = Buffer.from(await storage.getFileDownload({ bucketId, fileId: id }));
    assert.deepEqual([content[0], content[5 * MB], content[10 * MB], content.length], [65, 66, 67, size]);

    assert.equal((await call(bob, "POST /files/delete", { ids: [id] })).status, 200);
    assert.ok(await fileExists({ $id: id }));
    await call(userId, "POST /files/delete", { ids: [id] });
    assert.ok(!(await fileExists({ $id: id })));
    assert.equal(await used(), 0);
  });

  await t.test("accepts the encrypted size of a 25 MiB file and rejects one more byte", async () => {
    const size = 25 * MB + seal.FILE_OVERHEAD;
    assert.equal((await piece(size + 1, 0)).status, 400);
    let id;
    for (let index = 0; index < 6; index++) {
      const result = await piece(size, index, id);
      assert.equal(result.status, 200, result.errors.join());
      id = result.data.id;
      assert.equal(result.data.isDone, index === 5);
    }
    assert.equal((await storage.getFile({ bucketId, fileId: id })).sizeOriginal, size);
    await call(userId, "POST /files/delete", { ids: [id] });
    assert.equal(await used(), 0);
  });

  await t.test("refuses pieces that don't match the announced size", async () => {
    for (const reply of [
      await piece(100, 0, undefined, Buffer.alloc(200)),
      await piece(0, 0, undefined, Buffer.alloc(0)),
      await piece(26 * MB, 0),
      await piece(6 * MB, 1, "made-up", Buffer.alloc(MB))
    ]) {
      assert.equal(reply.status, 400);
    }
    assert.equal((await list("uploads", userId)).length, 0);
  });

  await t.test("many uploads at once cannot exceed the limit together", async () => {
    limit(1000);
    const replies = await Promise.all(Array.from({ length: 8 }, () => piece(400, 0)));
    const saved = replies.filter(({ status }) => status === 200);
    assert.ok(saved.length <= 2, String(saved.length));
    assert.ok(replies.every(({ status, data }) => status === 200 || data.error === ja.storageFull));
    assert.ok((await used()) <= 1000);
    await call(userId, "POST /files/delete", { ids: saved.map(({ data }) => data.id) });
    assert.equal((await piece(400, 0)).status, 200);
  });

  await t.test("a full mailbox can still finish a draft, but not without end", async () => {
    limit(100);
    const save = async (id, body, by = userId, extra = {}) =>
      call(by, "PUT /drafts", { id, ...(await sealContent(keys.get(by), "drafts", by, id, { body })), ...extra });
    const id = ID.unique();
    const saved = await save(id, "あ".repeat(100));
    assert.equal(saved.status, 200, saved.errors.join());
    const [row] = await listOpen("drafts", userId);
    assert.deepEqual([row.user_id, row.$permissions], [userId, [Permission.read(Role.user(userId))]]);
    assert.equal(row.body, "あ".repeat(100));
    assert.ok(row.size >= 100);
    const files = ["f1", "f2"];
    assert.equal((await save(id, "あ", userId, { files })).status, 200);
    assert.equal((await list("drafts", userId))[0].attachments, JSON.stringify(files));
    assert.equal((await save(id, "x", userId, { files: "x" })).status, 400);
    assert.equal((await save(id, "x", userId, { key_id: "old" })).data.error, ja.keysChanged);
    assert.equal((await save(id, "x", bob)).status, 404);
    assert.equal((await save(ID.unique(), "", userId, { sealed_body: "A".repeat(8 * MB + 4) })).status, 400);
    assert.equal((await save(id, "長い".repeat(100))).status, 200);
    limit(1 - 10 * MB);
    assert.equal((await save(id, randomBytes(1000).toString("hex"))).data.error, ja.storageFull);
    assert.equal((await save(id, "短い")).status, 200);
    await call(bob, "POST /drafts/delete", { id });
    assert.equal((await list("drafts", userId)).length, 1);
    await call(userId, "POST /drafts/delete", { id });
    assert.equal((await list("drafts", userId)).length, 0);
    delete process.env.STORAGE_LIMIT_MB;
  });

  await t.test("templates are saved, changed and deleted by their owner only", async () => {
    const id = ID.unique();
    const make = async (name, by = userId) => ({
      id,
      ...(await sealContent(keys.get(by), "templates", by, id, { name }))
    });
    const { data, errors } = await call(userId, "PUT /templates", await make("お礼"));
    assert.ok(data.id, errors.join());
    assert.equal((await call(bob, "PUT /templates", await make("お礼", bob))).status, 404);
    assert.equal((await call(userId, "PUT /templates", await make("新"))).status, 200);
    await call(bob, "POST /templates/delete", { id: data.id });
    assert.deepEqual(
      (await listOpen("templates", userId)).map(({ name }) => name),
      ["新"]
    );
    await call(userId, "POST /templates/delete", { id: data.id });
    assert.equal((await list("templates", userId)).length, 0);
  });

  await t.test("lets go of space held for something that was never saved", async () => {
    const [stored] = await list("uploads", userId);
    const rowId = ID.unique();
    await db.createRow({ databaseId, tableId: "uploads", rowId, data: { user_id: userId, size: 5 }, permissions: [] });
    // Only looks at the rows made here
    const own = {
      listRows: ({ queries, ...rest }) =>
        db.listRows({ ...rest, queries: [...queries, Query.equal("user_id", userId)] })
    };
    const mine = new Proxy(db, { get: (target, key) => own[key] ?? target[key].bind(target) });
    assert.equal(await releaseAbandoned({ db: mine, storage }, Date.now() + 60_000), 1);
    assert.deepEqual(
      (await list("uploads", userId)).map(({ $id }) => $id),
      [stored.$id]
    );
  });
});

test("only people with a confirmed address can use the service", async (t) => {
  const erin = await makeUser("erin", false);
  const { userId } = erin;
  t.after(async () => {
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: userId }).catch(() => {});
    for (const row of await list("labels", userId))
      await db.deleteRow({ databaseId, tableId: "labels", rowId: row.$id });
    await users.delete({ userId }).catch(() => {});
  });
  const label = (name) => call(userId, "PUT /labels", { name, color: "#3b62a8" });

  await t.test("refuses to connect or save before that, but shows the settings", async () => {
    for (const route of ["PUT /keys", "PUT /connect/key", "PUT /config", "POST /files", "PUT /drafts", "POST /send"]) {
      const { status, data } = await call(userId, route, { apiKey: "re_erin", domain: "erin.example.com" });
      assert.deepEqual([status, data.error], [403, ja.confirmEmail], route);
    }
    assert.equal((await call(userId, "GET /config")).status, 200);
    assert.equal((await call(userId, "POST /account/delete", { password: "wrong" })).data.error, ja.wrongPassword);
  });
  await t.test("does not lock out people who connected earlier", async () => {
    await db.createRow({ databaseId, tableId: "resend_configs", rowId: userId, data: { api_key: "x", domains: [] } });
    assert.equal((await label("a")).status, 200);
  });
  await t.test("works after confirming, and can be deleted", async () => {
    const other = await makeUser("frank", false);
    const save = () => call(other.userId, "PUT /labels", { name: "a", color: "#3b62a8" });
    assert.equal((await save()).status, 403);
    await users.updateEmailVerification({ userId: other.userId, emailVerification: true });
    assert.equal((await save()).status, 200);
    assert.equal((await call(other.userId, "POST /account/delete", { password: other.password })).data.isDone, true);
  });
});

test("two-step login", async (t) => {
  const userId = ID.unique();
  await users.create({ userId, email: `two-step-${userId}@example.com`, password: ID.unique() + ID.unique() });
  await users.updateEmailVerification({ userId, emailVerification: true });
  t.after(() => users.delete({ userId }));

  await t.test("creates recovery codes, and replaces those of an interrupted setup", async () => {
    const first = await call(userId, "POST /account/recovery-codes");
    const second = await call(userId, "POST /account/recovery-codes");
    assert.deepEqual([first.status, second.status], [200, 200], [...first.errors, ...second.errors].join());
    assert.ok(first.data.recoveryCodes.length >= 6);
    assert.equal(first.data.recoveryCodes.filter((code) => second.data.recoveryCodes.includes(code)).length, 0);
    assert.equal((await call(userId, "POST /account/two-step/reset")).status, 200);
  });
  await t.test("changes nothing without a code once it is on", async () => {
    await users.updateMFA({ userId, mfa: true });
    for (const path of ["recovery-codes", "two-step/reset"]) {
      const { status, data } = await call(userId, `POST /account/${path}`);
      assert.deepEqual([status, data.error, data.recoveryCodes], [400, ja.twoStepOn, undefined]);
    }
  });
});

test("encryption keys", async (t) => {
  const { userId, password } = await makeUser("keys");
  t.after(async () => {
    for (const row of await list("keys", userId)) await db.deleteRow({ databaseId, tableId: "keys", rowId: row.$id });
    await users.delete({ userId }).catch(() => {});
  });
  const makeKey = (id, more) => ({
    id: `${id}-${userId}`.slice(0, 36),
    publicKey: "BPub",
    byPassword: "cGFzcw==",
    byRecovery: "cmVj",
    password,
    ...more
  });
  const refused = async (route, body, status, key, who = userId) => {
    const result = await call(who, route, body);
    assert.deepEqual([result.status, result.data.error], [status, ja[key]]);
  };
  const read = async () => (await call(userId, "GET /keys")).data.keys;
  const first = makeKey("k1");
  const second = makeKey("k2", { replaces: first.id });

  await t.test("stores the first pair", async () => {
    assert.deepEqual(await read(), []);
    for (const bad of [
      { id: "../x" },
      { publicKey: "" },
      { byPassword: null },
      { byRecovery: "a b" },
      { byRecovery: "" }
    ]) {
      await refused("PUT /keys", { ...first, ...bad }, 400, "badRequest");
    }
    for (let i = 0; i < 2; i += 1) assert.equal((await call(userId, "PUT /keys", first)).status, 200);
    const { id, publicKey, byPassword, byRecovery } = first;
    assert.deepEqual(await read(), [{ id, publicKey, byPassword, byRecovery, byNext: null, isCurrent: true }]);
  });
  await t.test("replaces or locks it again only with the password", async () => {
    await refused("PUT /keys", { ...second, replaces: undefined }, 409, "keysChanged");
    await refused("PUT /keys", { ...second, password: "wrong" }, 400, "wrongPassword");
    await refused("POST /keys/relock", { id: first.id, byPassword: "bmV3" }, 400, "wrongPassword");
    await refused("POST /keys/relock", { id: first.id, password }, 400, "badRequest");
    assert.equal((await call(userId, "POST /keys/relock", { id: first.id, byPassword: "bmV3", password })).status, 200);
    const [key] = await read();
    assert.deepEqual([key.byPassword, key.byRecovery], ["bmV3", first.byRecovery]);
  });
  await t.test("belongs to one person", async () => {
    await refused("POST /keys/relock", { id: first.id, byPassword: "bmV3" }, 404, "keyNotFound", alice);
    await refused("POST /keys/chain", { id: first.id, byNext: "x" }, 404, "keyNotFound", alice);
    assert.ok(!(await call(alice, "GET /keys")).data.keys.some(({ id }) => id === first.id));
  });
  await t.test("keeps the old pair, which can be locked with the new one only once", async () => {
    await refused("POST /keys/chain", { id: first.id, byNext: "x" }, 409, "keysChanged");
    assert.equal((await call(userId, "PUT /keys", second)).status, 200);
    for (const byNext of ["one", "two"]) {
      assert.equal((await call(userId, "POST /keys/chain", { id: first.id, byNext })).status, 200);
    }
    const keys = await read();
    assert.deepEqual(
      keys.map(({ id, isCurrent, byNext }) => [id, isCurrent, byNext]),
      [
        [second.id, true, null],
        [first.id, false, "one"]
      ]
    );
    await refused("POST /keys/relock", { id: first.id, byPassword: "bmV3", password }, 409, "keysChanged");
  });
  await t.test("goes away with the account", async () => {
    assert.equal((await call(userId, "POST /account/delete", { password })).data.isDone, true);
    assert.deepEqual(await list("keys", userId), []);
  });
});

test("limits how often one user can make requests", () => {
  const now = Date.now();
  const tryMany = (user, route, times, at = now) => {
    let refused = 0;
    for (let i = 0; i < times; i++) {
      try {
        limitRate(user, route, at);
      } catch (error) {
        assert.deepEqual([error.status, error.message], [429, "tooManyRequests"]);
        refused += 1;
      }
    }
    return refused;
  };
  assert.equal(tryMany("rate-a", "POST /send", 35), 5);
  assert.equal(tryMany("rate-a", "PATCH /emails", 100), 0);
  assert.equal(tryMany("rate-b", "POST /send", 30), 0);
  assert.equal(tryMany("rate-a", "POST /send", 1, now + 61_000), 0);
  assert.equal(tryMany("rate-c", "POST /connect/status", 61), 1);
  assert.equal(tryMany("rate-d", "PATCH /emails", 301), 1);
  assert.equal(tryMany("rate-e", "GET /made-up", 301), 1);
});

test("a missing or malformed ID is a normal error", async () => {
  for (const id of [undefined, "", "../x", "a".repeat(100), { a: 1 }]) {
    for (const route of ["POST /unsubscribe", "POST /cancel"]) {
      assert.equal((await call(alice, route, { id })).status, 404, `${route} ${id}`);
    }
  }
});

test("signing up", async (t) => {
  const email = `signup-${randomBytes(6).toString("hex")}@example.com`;
  const { login: password } = await seal.readPassword("a password", email);
  const signUp = (body, headers = { "x-resender-lang": "en" }) =>
    run(signup, { method: "POST", headers, body: { email, password, token: "human", ...body } });
  const refused = async (body, status, key) => {
    const result = await signUp(body);
    assert.deepEqual([result.status, result.data.error], [status, en[key]]);
  };
  Object.assign(process.env, { TURNSTILE_SECRET_KEY: "test", MAX_USERS: "100000" });
  delete process.env.SIGNUP_OPEN;
  t.after(async () => {
    const { users: made } = await users.list({ queries: [Query.equal("email", email)] });
    for (const user of made) await users.delete({ userId: user.$id });
  });

  await t.test("is refused while closed", () => refused({}, 403, "signUpClosed"));
  process.env.SIGNUP_OPEN = "true";
  await t.test("refuses a bad address or password", async () => {
    for (const bad of ["", "a", "a@b", "a b@example.com", null, { x: 1 }])
      await refused({ email: bad }, 400, "badEmail");
    for (const bad of ["", "Correct-horse-1", password.slice(1), null])
      await refused({ password: bad }, 400, "badRequest");
  });
  await t.test("refuses bots, and tokens from elsewhere", async () => {
    for (const token of [undefined, "", null, 1, "bot", "other-page", "other-site", "x".repeat(3000)]) {
      await refused({ token }, 400, "notVerified");
    }
  });
  await t.test("stops at the maximum number of accounts", async () => {
    process.env.MAX_USERS = "1";
    await refused({}, 403, "signUpFull");
    process.env.MAX_USERS = "100000";
  });
  await t.test("creates an unconfirmed account, once", async () => {
    assert.equal((await signUp()).status, 200);
    const { users: made } = await users.list({ queries: [Query.equal("email", email)] });
    assert.deepEqual([made.length, made[0].emailVerification, made[0].labels], [1, false, ["signup"]]);
    await refused({}, 400, "cannotRegister");
  });
  await t.test("slows down when many people sign up", async () => {
    let last;
    for (let i = 0; i < 30; i += 1) last = await signUp();
    assert.deepEqual([last.status, last.data.error], [429, en.signUpBusy]);
  });
});

test("deletes sign-ups that were never confirmed, and nobody else", async (t) => {
  const people = {};
  for (const name of ["waiting", "confirmed", "connected", "operator"]) {
    const { userId } = await makeUser(name, name === "confirmed");
    people[name] = userId;
    if (name !== "operator") await users.updateLabels({ userId, labels: ["signup"] });
  }
  const ids = Object.values(people);
  await db.createRow({
    databaseId,
    tableId: "resend_configs",
    rowId: people.connected,
    data: { api_key: "x", domains: [] }
  });
  t.after(async () => {
    await db.deleteRow({ databaseId, tableId: "resend_configs", rowId: people.connected }).catch(() => {});
    for (const userId of ids) await users.delete({ userId }).catch(() => {});
  });
  // Only looks at the people made here
  const mine = new Proxy(users, {
    get: (target, key) =>
      key === "list"
        ? ({ queries }) => users.list({ queries: [...queries, Query.equal("$id", ids)] })
        : target[key].bind(target)
  });
  const context = { db, storage, users: mine, error: assert.fail };
  const left = async () =>
    (await users.list({ queries: [Query.equal("$id", ids)] })).users.map(({ $id }) => $id).sort();

  assert.equal(await deleteUnconfirmed(context), 0);
  assert.deepEqual(await left(), [...ids].sort());
  assert.equal(await deleteUnconfirmed(context, Date.now() + 60_000), 1);
  assert.deepEqual(await left(), ids.filter((id) => id !== people.waiting).sort());
});

test("the same rules decide in the browser and on the server", () => {
  const email = {
    from: "Shop <news@shop.example>",
    to: ["me@mail.example.com"],
    cc: ["Work@mail.example.com"],
    subject: "セール",
    body: "広告です",
    mailboxes: ["m1"],
    hasFile: false
  };
  const check = (filter) => matchesFilter(filter, email);
  for (const filter of [
    { from_text: "@SHOP.example" },
    { to_text: "work@" },
    { subject_text: "セール", body_text: "広告", mailbox_id: "m1", except_text: "重要" }
  ]) {
    assert.ok(check(filter), JSON.stringify(filter));
  }
  for (const filter of [
    {},
    { except_text: "x" },
    { from_text: "shop", except_text: "広告" },
    { mailbox_id: "m2" },
    { has_file: true },
    { from_text: "shop", body_text: "重要" }
  ]) {
    assert.ok(!check(filter), JSON.stringify(filter));
  }
});

test("independent clients share rate windows and recover in the next minute", async () => {
  const now = Date.now();
  const clients = [db, new TablesDB(client)];
  const request = (i, time = now) =>
    enforceSharedLimit({ db: clients[i % 2], userId: "rate-shared" }, "POST /push/test", time);
  for (let i = 0; i < 10; i++) await request(i);
  await assert.rejects(request(10), { status: 429 });
  await request(11, now + 60_000);
  await enforceSharedLimit({ db, userId: "rate-other" }, "POST /push/test", now);
  const target = { databaseId, tableId: "rate_windows", queries: [Query.limit(1)] };
  await cleanRateWindows(db);
  assert.ok((await db.listRows(target)).total > 0);
  await cleanRateWindows(db, Date.now() + 600_000);
  assert.equal((await db.listRows(target)).total, 0);
});
