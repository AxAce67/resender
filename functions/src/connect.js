// Helps connect to Resend. With an API key, everything from checking domains to registering the webhook goes through its API.
import { resolve4, resolveMx, resolveNs } from "node:dns/promises";
import { DELIVERY_EVENTS } from "./deliveries.js";
import { DB, HttpError, decrypt, encrypt, getRowOrNull, resend } from "./lib.js";
import {
  addDomain,
  localPart,
  newMailbox,
  publicConfig,
  readMailboxes,
  requireRoom,
  storeConfig
} from "./mailboxes.js";

const EVENT = "email.received";
const EVENTS = [EVENT, ...DELIVERY_EVENTS];
const webhookUrlFor = (userId) => `${process.env.WEBHOOK_URL}?uid=${userId}`;

function keyState({ ok, status, data }) {
  if (ok) return "ok";
  if (data.name === "restricted_api_key") return "restricted";
  return status === 429 || status >= 500 ? "unreachable" : "invalid";
}

const refused = ({ status, data }) => new HttpError(status >= 500 ? 502 : 400, "resendRefused", data.message ?? status);

async function request(apiKey, path, options) {
  const result = await resend(apiKey, path, options);
  if (!result.ok) throw refused(result);
  return result.data;
}

const isReady = (domain) => domain.status === "verified" || domain.status === "partially_verified";

async function openAccount(row, userId, body) {
  const typedKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!typedKey && !row?.api_key) throw new HttpError(400, "enterKey");
  const apiKey = typedKey || decrypt(row.api_key, userId);
  // Reject values with line breaks and the like before making a request
  if (!/^[\x21-\x7e]{1,200}$/.test(apiKey)) throw new HttpError(400, "badKeyFormat");
  const result = await resend(apiKey, "/domains?limit=100");
  const state = keyState(result);
  if (state === "invalid") throw new HttpError(400, "keyRejected");
  if (state === "unreachable") throw new HttpError(502, "resendUnavailable");
  return { apiKey, typedKey, isRestricted: state === "restricted", listed: result.data.data ?? [] };
}

export async function listDomains({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  const { isRestricted, listed } = await openAccount(row, userId, body);
  return {
    restricted: isRestricted,
    domains: listed.map((domain) => ({ name: domain.name, isReady: isReady(domain) }))
  };
}

export async function saveKey({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (typeof body.apiKey !== "string" || !body.apiKey.trim()) throw new HttpError(400, "enterKey");
  const { typedKey } = await openAccount(row, userId, body);
  const saved = await storeConfig(db, userId, row, {
    mailboxes: readMailboxes(row),
    api_key: encrypt(typedKey, userId)
  });
  return publicConfig(saved, userId);
}

const lookup = (query) =>
  Promise.race([query.catch(() => []), new Promise((resolve) => setTimeout(resolve, 3000, []))]);

async function freeSubdomain(domain) {
  const names = ["mail", "inbox", "post"]
    .filter((name) => !domain.startsWith(`${name}.`))
    .map((name) => `${name}.${domain}`);
  const found = await Promise.all(
    names.map((name) =>
      Promise.all([lookup(resolveMx(name)), lookup(resolve4(name))]).then((lists) => lists.flat().length)
    )
  );
  return names.find((_, index) => !found[index]) ?? names[0];
}

async function otherMailServers(domain, ownServer) {
  const records = await lookup(resolveMx(domain));
  return records.map(({ exchange }) => exchange).filter((name) => name && name.toLowerCase() !== ownServer);
}

async function findDnsHost(domain) {
  const labels = domain.split(".");
  const zones = labels.slice(0, -1).map((_, index) => labels.slice(index).join("."));
  const found = await Promise.all(zones.map((zone) => lookup(resolveNs(zone))));
  const index = found.findIndex((servers) => servers.length);
  return index < 0 ? null : { zone: zones[index], server: found[index][0].toLowerCase() };
}

async function findDomain(apiKey, name) {
  const { data = [] } = await request(apiKey, "/domains?limit=100");
  const found = data.find((domain) => domain.name === name);
  return found ? request(apiKey, `/domains/${found.id}`) : null;
}

async function findWebhook(apiKey, userId) {
  const { data = [] } = await request(apiKey, "/webhooks?limit=100");
  return data.find((webhook) => webhook.endpoint === webhookUrlFor(userId)) ?? null;
}

export async function deleteWebhook(apiKey, userId) {
  const webhook = await findWebhook(apiKey, userId);
  if (webhook) await request(apiKey, `/webhooks/${webhook.id}`, { method: "DELETE" });
}

const isListening = (webhook) => webhook?.status === "enabled" && webhook.events?.includes(EVENT);
const hearsDeliveries = (webhook) =>
  isListening(webhook) && DELIVERY_EVENTS.every((name) => webhook.events.includes(name));

async function ensureWebhook(apiKey, userId) {
  const existing = await findWebhook(apiKey, userId);
  let webhook;
  if (existing) {
    if (!hearsDeliveries(existing)) {
      const events = [...new Set([...(existing.events ?? []), ...EVENTS])];
      await request(apiKey, `/webhooks/${existing.id}`, { method: "PATCH", body: { events, status: "enabled" } });
    }
    webhook = await request(apiKey, `/webhooks/${existing.id}`);
  } else {
    webhook = await request(apiKey, "/webhooks", {
      method: "POST",
      body: { endpoint: webhookUrlFor(userId), events: EVENTS }
    });
  }
  if (!webhook.signing_secret) throw new HttpError(502, "noWebhookSecret");
  return webhook.signing_secret;
}

function refusalOf({ status, data }) {
  const message = String(data.message ?? "");
  if (status === 429 || status >= 500) return null;
  if (/registered already|already (been )?registered/i.test(message)) return "registered";
  return /domain/i.test(message) && /limit|upgrade|maximum|plan/i.test(message) ? "limit" : null;
}

/**
 * Adds the domain to Resend if it is missing and turns on receiving. DNS is not touched, so existing mail keeps working.
 * Returns the reason if the domain could not be added, for example because of a plan limit.
 */
async function ensureDomain(apiKey, details, name) {
  if (!details) {
    const result = await resend(apiKey, "/domains", {
      method: "POST",
      body: { name, capabilities: { sending: "enabled", receiving: "enabled" } }
    });
    if (!result.ok) {
      const refusal = refusalOf(result);
      if (refusal) return refusal;
      throw refused(result);
    }
  } else if (details.capabilities?.receiving !== "enabled") {
    await request(apiKey, `/domains/${details.id}`, {
      method: "PATCH",
      body: { capabilities: { receiving: "enabled" } }
    });
  }
  return null;
}

// The MX record for SPF is the return path for sending and has nothing to do with receiving
const isReceivingRecord = ({ type, record }) => type === "MX" && record !== "SPF";
const isSendingRecord = ({ record }) => record === "SPF" || record === "DKIM";

/** Resend also reports "partially verified" when only receiving is ready, so the sending records decide whether we can send */
function canSendFrom(details) {
  if (details.status === "verified") return true;
  if (!isReady(details) && details.status !== "partially_failed") return false;
  const sending = (details.records ?? []).filter(isSendingRecord);
  const kind = ({ record, type }) => `${record} ${type}`;
  return sending.every((record) =>
    sending.some((other) => kind(other) === kind(record) && other.status === "verified")
  );
}

function recordStatus(status) {
  if (status === "verified" || status === "pending") return status;
  return status === "failed" || status === "temporary_failure" ? "failed" : "new";
}

async function domainStatus(apiKey, listed, name) {
  const domain = listed.find((item) => item.name === name);
  const details = domain && (await request(apiKey, `/domains/${domain.id}`));
  const record = details?.records?.find(isReceivingRecord);
  const mx = record && {
    name: record.name,
    value: record.value,
    priority: record.priority ?? 10,
    isVerified: record.status === "verified"
  };
  const receiving = details?.capabilities?.receiving === "enabled";
  return {
    name,
    state: details ? (canSendFrom(details) ? "ready" : "unverified") : "missing",
    receiving,
    mx: receiving ? (mx ?? null) : null,
    records: (details?.records ?? [])
      .filter((item) => isSendingRecord(item) || (receiving && isReceivingRecord(item)))
      .map((item) => ({
        purpose: isSendingRecord(item) ? "send" : "receive",
        type: item.type,
        name: item.name || "@",
        value: String(item.value).replace(/^"(.*)"$/, "$1"),
        priority: item.type === "MX" ? (item.priority ?? 10) : null,
        status: recordStatus(item.status)
      })),
    otherServers: details && !mx?.isVerified ? await otherMailServers(name, mx?.value.toLowerCase()) : []
  };
}

export async function connectionStatus({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (!row?.api_key) return { key: "missing" };
  const apiKey = decrypt(row.api_key, userId);
  const result = await resend(apiKey, "/domains?limit=100");
  const key = keyState(result);
  if (key !== "ok") return { key };

  const webhook = await findWebhook(apiKey, userId);
  const domains = [];
  // One at a time, to stay within Resend's rate limit
  const names = body?.domain ? row.domains.filter((name) => name === body.domain) : row.domains;
  for (const name of names) domains.push(await domainStatus(apiKey, result.data.data ?? [], name));
  if (body?.domain && domains.length) domains[0].dns = await findDnsHost(body.domain);
  const hasSecret = Boolean(row.webhook_secret);
  return {
    key,
    webhook: hasSecret && isListening(webhook),
    deliveries: hasSecret && hearsDeliveries(webhook),
    domains
  };
}

async function requireDomain(db, userId, name) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (!row?.api_key) throw new HttpError(400, "connectFirst");
  if (!row.domains.includes(name)) throw new HttpError(400, "addDomainFirst");
  const apiKey = decrypt(row.api_key, userId);
  return { apiKey, domain: await findDomain(apiKey, name) };
}

const refusalTexts = {
  limit: "domainLimit",
  registered: "domainRegistered"
};

export async function enableReceiving({ db, userId, body }) {
  const { apiKey, domain } = await requireDomain(db, userId, body.domain);
  const secret = await ensureWebhook(apiKey, userId);
  await db.updateRow({
    databaseId: DB,
    tableId: "resend_configs",
    rowId: userId,
    data: { webhook_secret: encrypt(secret, userId) }
  });
  const refusal = await ensureDomain(apiKey, domain, body.domain);
  if (refusal) throw new HttpError(400, refusalTexts[refusal]);
  return connectionStatus({ db, userId, body });
}

export async function verifyReceiving({ db, userId, body }) {
  const { apiKey, domain } = await requireDomain(db, userId, body.domain);
  if (!domain) throw new HttpError(400, "domainNotInResend", body.domain);
  const status = await connectionStatus({ db, userId, body });
  const current = status.domains?.[0];
  if (current?.state === "ready" && current.mx?.isVerified) return status;
  await request(apiKey, `/domains/${domain.id}/verify`, { method: "POST" });
  return connectionStatus({ db, userId, body });
}

/**
 * Takes one address and creates its inbox. For a new domain, also adds it to Resend and registers the webhook.
 * After a failure, retrying with the same address continues where it stopped.
 * With body.replaces, changes the address of that inbox instead of adding one.
 */
export async function setupMailbox({ db, userId, body }) {
  const [, typedLocal, domain] =
    String(body.address ?? "")
      .trim()
      .toLowerCase()
      .match(/^([^@\s]+)@([^@\s]+)$/) ?? [];
  if (!domain) throw new HttpError(400, "badAddress");
  const local = localPart(typedLocal);
  const row = await getRowOrNull(db, "resend_configs", userId);
  const known = row?.domains ?? [];
  let mailboxes = readMailboxes(row);
  const replaced = body.replaces ? mailboxes.find(({ id }) => id === body.replaces) : null;
  if (body.replaces && !replaced) throw new HttpError(404, "mailboxNotFound");

  const mailbox = {
    ...newMailbox(userId, domain, body.takesRest ? "" : local, `${local}@${domain}`.slice(0, 40)),
    senderLocal: body.takesRest ? local : ""
  };
  if (replaced) {
    if (mailbox.id !== replaced.id && mailboxes.some(({ id }) => id === mailbox.id)) {
      throw new HttpError(400, "addressTaken");
    }
    const oldName = `${replaced.local || replaced.senderLocal}@${replaced.domain}`.slice(0, 40);
    if (replaced.name !== oldName) mailbox.name = replaced.name;
    mailbox.senderName = replaced.senderName;
    mailbox.signature = replaced.signature;
    mailboxes = mailboxes.map((item) => (item === replaced ? mailbox : item));
  } else if (!mailboxes.some(({ id }) => id === mailbox.id)) {
    requireRoom(mailboxes);
    mailboxes.push(mailbox);
  }
  const isUnused = replaced && !mailboxes.some((item) => item.domain === replaced.domain);
  const domains = addDomain(
    known.filter((name) => !isUnused || name !== replaced.domain),
    domain
  );

  const data = { domains, mailboxes };
  if (!known.includes(domain) || !row?.api_key) {
    const { apiKey, typedKey, isRestricted, listed } = await openAccount(row, userId, body);
    if (typedKey) data.api_key = encrypt(typedKey, userId);
    // A sending-only key cannot read or change Resend settings, so use it only for sending
    if (!isRestricted) {
      const found = listed.find(({ name }) => name === domain);
      const details = found ? await request(apiKey, `/domains/${found.id}`) : null;
      const own = details?.records?.find(isReceivingRecord);
      if (!body.confirmed && own?.status !== "verified") {
        const servers = await otherMailServers(domain, own?.value.toLowerCase());
        if (servers.length) return { conflict: { domain, servers, suggestion: await freeSubdomain(domain) } };
      }
      const refusal = await ensureDomain(apiKey, details, domain);
      if (refusal) return { refusal: { reason: refusal, domain } };
      data.webhook_secret = encrypt(await ensureWebhook(apiKey, userId), userId);
    }
  }
  const saved = await storeConfig(db, userId, row, data);
  return { config: publicConfig(saved, userId), mailboxId: mailbox.id, isNewDomain: !known.includes(domain) };
}
