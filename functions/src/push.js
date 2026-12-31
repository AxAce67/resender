import { Query } from "node-appwrite";
import { sendNotification } from "web-push";
import { DB, HttpError, getRowOrNull, stableId } from "./lib.js";
import { say, toLang } from "./i18n.js";

const table = { databaseId: DB, tableId: "push_subscriptions" };
const MAX_PER_USER = 20;
export const transport = { send: sendNotification };

// The endpoint comes from the user's browser. Allow only known push services, so it can't point us at an internal server
const services = [
  /^fcm\.googleapis\.com$/,
  /^([\w-]+\.)*push\.services\.mozilla\.com$/,
  /^([\w-]+\.)*push\.apple\.com$/,
  /^([\w-]+\.)*notify\.windows\.com$/
];

function isPushService(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2000 || !URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username, password } = new URL(endpoint);
  return protocol === "https:" && !port && !username && !password && services.some((pattern) => pattern.test(hostname));
}

const rowIdOf = (endpoint) => stableId("push", endpoint);
const isKey = (value, max) => typeof value === "string" && value.length <= max && /^[\w-]+=*$/.test(value);

async function listFor(db, userId) {
  const { rows } = await db.listRows({
    ...table,
    queries: [Query.equal("user_id", userId), Query.orderDesc("$updatedAt"), Query.limit(100)]
  });
  return rows;
}

const remove = (db, rowId) => db.deleteRow({ ...table, rowId }).catch(() => undefined);

export async function savePush({ db, userId, body, lang }) {
  const { endpoint, keys } = body;
  if (!isPushService(endpoint) || !isKey(keys?.p256dh, 128) || !isKey(keys?.auth, 64)) {
    throw new HttpError(400, "pushUnsupported");
  }
  await db.upsertRow({
    ...table,
    rowId: rowIdOf(endpoint),
    data: { user_id: userId, endpoint, p256dh: keys.p256dh, auth: keys.auth, lang },
    permissions: []
  });
  const extra = (await listFor(db, userId)).slice(MAX_PER_USER);
  await Promise.all(extra.map(({ $id }) => remove(db, $id)));
  return { ok: true };
}

export async function deletePush({ db, userId, body }) {
  const row = await getRowOrNull(db, "push_subscriptions", rowIdOf(String(body.endpoint ?? "")));
  if (row?.user_id === userId) await remove(db, row.$id);
  return { ok: true };
}

export async function testPush({ db, userId, body }) {
  const row = await getRowOrNull(db, "push_subscriptions", rowIdOf(String(body.endpoint ?? "")));
  if (row?.user_id !== userId) throw new HttpError(404, "pushNotSet");
  const isSent = await deliver(db, row, {
    title: say(row.lang, "pushTestTitle"),
    body: say(row.lang, "pushTestBody"),
    url: "/inbox",
    tag: "test"
  });
  if (!isSent) throw new HttpError(502, "pushFailed");
  return { ok: true };
}

async function deliver(db, row, payload, error) {
  try {
    await transport.send(
      { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: {
          subject: new URL(process.env.WEBHOOK_URL).origin,
          publicKey: process.env.VAPID_PUBLIC_KEY,
          privateKey: process.env.VAPID_PRIVATE_KEY
        },
        TTL: 24 * 60 * 60,
        urgency: "high",
        timeout: 5000
      }
    );
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) await remove(db, row.$id);
    else error?.(`Push: ${e.statusCode ?? e.message}`);
    return false;
  }
}

export async function sendPush(db, userId, describe, error) {
  if (!process.env.VAPID_PRIVATE_KEY) return;
  try {
    await Promise.all(
      (await listFor(db, userId)).map((row) => {
        const { title, body, url, tag } = describe(toLang(row.lang));
        return deliver(db, row, { title: title.slice(0, 100), body: body.slice(0, 300), url, tag }, error);
      })
    );
  } catch (e) {
    error?.(`Push: ${e.message}`);
  }
}
