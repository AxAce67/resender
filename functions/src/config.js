import { HttpError, encrypt, getRowOrNull, trimmed } from "./lib.js";
import { addDomain, newMailbox, publicConfig, readMailboxes, saveMailboxes, storeConfig } from "./mailboxes.js";

const WEBHOOK_SECRET = /^whsec_[A-Za-z0-9+/]+={0,2}$/;

export async function saveConfig({ db, userId, body }) {
  const current = await getRowOrNull(db, "resend_configs", userId);
  const domain = trimmed(body.domain).toLowerCase();
  const apiKey = trimmed(body.apiKey);
  const webhookSecret = trimmed(body.webhookSecret);
  const domains = domain || !current ? addDomain(current?.domains ?? [], domain) : current.domains;

  if (!apiKey && !current?.api_key) throw new HttpError(400, "enterResendKey");
  if (webhookSecret && !WEBHOOK_SECRET.test(webhookSecret)) {
    throw new HttpError(400, "badWebhookSecret");
  }

  const mailboxes = readMailboxes(current);
  if (domain && !mailboxes.some((mailbox) => mailbox.domain === domain)) mailboxes.push(newMailbox(userId, domain));
  const data = { domains, mailboxes };
  if (apiKey) data.api_key = encrypt(apiKey, userId);
  if (webhookSecret) data.webhook_secret = encrypt(webhookSecret, userId);

  return publicConfig(await storeConfig(db, userId, current, data), userId);
}

export async function removeDomain({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  const domains = (row?.domains ?? []).filter((domain) => domain !== body.domain);
  if (!row || domains.length === row.domains.length) throw new HttpError(404, "domainNotFound");
  if (!domains.length) throw new HttpError(400, "lastDomain");
  const mailboxes = readMailboxes(row).filter((mailbox) => mailbox.domain !== body.domain);
  if (!mailboxes.length) mailboxes.push(newMailbox(userId, domains[0]));
  return publicConfig(await saveMailboxes(db, userId, mailboxes, { domains }), userId);
}
