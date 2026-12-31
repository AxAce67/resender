// API for signed-in users. Only "users" can execute it, so Appwrite has already verified x-appwrite-user-id.
import { createRecoveryCodes, deleteAccount, resetTwoStep } from "./account.js";
import { deleteDraft, deleteTemplate, saveDraft, saveTemplate } from "./drafts.js";
import { deleteUploads, uploadPiece } from "./files.js";
import { chainKey, createKey, readKeys, relockKey } from "./keys.js";
import { enforceSharedLimit, limitRate, requireConfirmed } from "./guard.js";
import { getUsage } from "./usage.js";
import { deleteContact, saveContact } from "./contacts.js";
import { removeDomain, saveConfig } from "./config.js";
import { deleteForever, updateEmails } from "./emails.js";
import { cancelScheduled, send } from "./send.js";
import { saveSenders } from "./senders.js";
import { importEmails } from "./import.js";
import { readVacation, saveVacation } from "./vacation.js";
import { unsubscribe } from "./unsubscribe.js";
import { deletePush, savePush, testPush } from "./push.js";
import { HttpError, getRowOrNull, services } from "./lib.js";
import { connectionStatus, enableReceiving, listDomains, saveKey, setupMailbox, verifyReceiving } from "./connect.js";
import { assignMailboxes, deleteMailbox, publicConfig, saveMailbox } from "./mailboxes.js";
import { deleteFilter, deleteLabel, saveFilter, saveLabel } from "./rules.js";
import { say, toLang } from "./i18n.js";

const routes = {
  "GET /push": async () => ({ publicKey: process.env.VAPID_PUBLIC_KEY ?? "" }),
  "PUT /push": savePush,
  "POST /push/delete": deletePush,
  "POST /push/test": testPush,
  "GET /usage": getUsage,
  "POST /files": uploadPiece,
  "POST /files/delete": deleteUploads,
  "PUT /drafts": saveDraft,
  "POST /drafts/delete": deleteDraft,
  "PUT /templates": saveTemplate,
  "POST /templates/delete": deleteTemplate,
  "POST /account/delete": deleteAccount,
  "POST /account/recovery-codes": createRecoveryCodes,
  "POST /account/two-step/reset": resetTwoStep,
  "GET /keys": readKeys,
  "PUT /keys": createKey,
  "POST /keys/relock": relockKey,
  "POST /keys/chain": chainKey,
  "GET /config": async ({ db, userId }) =>
    publicConfig(await getRowOrNull(db, "resend_configs", userId), userId),
  "PUT /config": saveConfig,
  "GET /connect/status": connectionStatus,
  "POST /connect/status": connectionStatus,
  "PUT /connect/key": saveKey,
  "POST /connect/domains": listDomains,
  "POST /connect/receiving": enableReceiving,
  "POST /connect/verify": verifyReceiving,
  "POST /connect/remove": removeDomain,
  "POST /mailboxes/setup": setupMailbox,
  "PUT /mailboxes": saveMailbox,
  "POST /mailboxes/delete": deleteMailbox,
  "POST /mailboxes/assign": assignMailboxes,
  "POST /send": send,
  "POST /cancel": cancelScheduled,
  "PUT /senders": saveSenders,
  "PUT /contacts": saveContact,
  "POST /contacts/delete": deleteContact,
  "GET /vacation": async ({ db, userId }) => readVacation(await getRowOrNull(db, "resend_configs", userId)) ?? {},
  "PUT /vacation": saveVacation,
  "PUT /labels": saveLabel,
  "POST /labels/delete": deleteLabel,
  "PUT /filters": saveFilter,
  "POST /filters/delete": deleteFilter,
  "PATCH /emails": updateEmails,
  "POST /emails/delete": deleteForever,
  "POST /emails/import": importEmails,
  "POST /unsubscribe": unsubscribe
};

export default async ({ req, res, error }) => {
  const lang = toLang(req.headers["x-resender-lang"]);
  try {
    const userId = req.headers["x-appwrite-user-id"];
    if (!userId) throw new HttpError(401, "logIn");
    const name = `${req.method} ${req.path}`;
    const route = Object.hasOwn(routes, name) && routes[name];
    limitRate(userId, name);
    if (!route) throw new HttpError(404, "unknownRoute");

    let body = {};
    if (req.method !== "GET" && req.bodyText) {
      try {
        body = JSON.parse(req.bodyText) ?? {};
      } catch {
        throw new HttpError(400, "badRequest");
      }
    }

    const context = { ...services(req), userId, body, lang, error, key: req.headers["x-appwrite-key"] };
    await enforceSharedLimit(context, name);
    await requireConfirmed(context, name);
    return res.json(await route(context));
  } catch (e) {
    if (e instanceof HttpError) return res.json({ error: say(lang, e.message, ...e.args) }, e.status);
    error(e.stack ?? String(e));
    return res.json({ error: say(lang, "serverError") }, 500);
  }
};
