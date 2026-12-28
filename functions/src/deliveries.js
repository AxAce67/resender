// Records whether sent emails arrived, per recipient, from Resend webhooks.
import { Query } from "node-appwrite";
import { DB, bareAddress, getRowOrNull, readOnly, stableId } from "./lib.js";
import { sendPush } from "./push.js";
import { say } from "./i18n.js";

const statuses = {
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.bounced": "bounced",
  "email.failed": "bounced",
  "email.suppressed": "bounced",
  "email.complained": "complained"
};
export const DELIVERY_EVENTS = Object.keys(statuses);

export const SENT_TAG = { name: "sent_with", value: "resender" };
export const sentRowId = (userId, resendId) => stableId(userId, "sent", resendId);

// Events can arrive out of order, so an old one must not undo a later state
const rank = { delayed: 1, delivered: 2, complained: 3, bounced: 3 };

function reasonOf({ type, data }) {
  if (type === "email.suppressed") return "suppressed";
  if (type === "email.failed") return /quota/.test(data.failed?.reason ?? "") ? "quota" : "other";
  if (type !== "email.bounced") return null;
  const { subType = "", diagnosticCode = [], message = "" } = data.bounce ?? {};
  if (/suppress/i.test(subType)) return "suppressed";
  const known = {
    MailboxFull: "full",
    MessageTooLarge: "large",
    ContentRejected: "refused",
    AttachmentRejected: "attachment"
  };
  if (known[subType]) return known[subType];
  const text = [diagnosticCode, message].flat().join(" ");
  if (/\b5\.1\.(?:1|0|6|10)\b|user unknown|no such user|does not exist|unknown recipient/i.test(text)) return "address";
  if (/\b5\.1\.2\b|\b5\.4\.\d|host unknown|domain.*not found|nxdomain/i.test(text)) return "domain";
  if (/\b[45]\.2\.2\b/.test(text)) return "full";
  if (/\b5\.7\.\d+\b/.test(text)) return "refused";
  return "other";
}

const detailOf = ({ data }) =>
  [data.bounce?.diagnosticCode, data.bounce?.message ?? data.suppressed?.message ?? data.failed?.reason]
    .flat()
    .filter(Boolean)
    .join("\n")
    .slice(0, 1000) || null;

const listFor = async (db, emailId) =>
  (
    await db.listRows({
      databaseId: DB,
      tableId: "deliveries",
      queries: [Query.equal("email_id", emailId), Query.limit(200)]
    })
  ).rows;

const summarize = (rows) =>
  rows.some(({ status }) => status === "bounced")
    ? "failed"
    : rows.some(({ status }) => status === "delayed")
      ? "delayed"
      : "delivered";

export async function recordDelivery(db, userId, event, error) {
  const { data = {} } = event;
  if (data.tags?.[SENT_TAG.name] !== SENT_TAG.value || !data.email_id) return { ignored: true };
  const emailId = sentRowId(userId, String(data.email_id));
  const email = await getRowOrNull(db, "emails", emailId);
  if (!email) {
    // An event can arrive before the email is saved as sent. Don't wait if the row is gone, as with a canceled schedule
    const age = Date.now() - Date.parse(event.created_at);
    return age < 10 * 60_000 ? { retry: true } : { ignored: true };
  }

  const status = statuses[event.type];
  const known = new Map((await listFor(db, emailId)).map((row) => [row.address, row]));
  const failedTo = [];
  for (const address of new Set([data.to ?? []].flat().map(bareAddress))) {
    const current = known.get(address)?.status;
    if (current && rank[current] >= rank[status]) continue;
    // A temporary bounce after delivery is a misread auto-reply, such as an out-of-office message
    if (current === "delivered" && data.bounce?.type === "Transient") continue;
    await db.upsertRow({
      databaseId: DB,
      tableId: "deliveries",
      rowId: stableId(emailId, address),
      data: {
        user_id: userId,
        email_id: emailId,
        address: address.slice(0, 320),
        status,
        reason: reasonOf(event),
        detail: detailOf(event)
      },
      permissions: readOnly(userId)
    });
    if (status === "bounced") failedTo.push(address);
  }

  // Until it goes out, a scheduled email has the date it was written
  const sentAt = Date.parse(email.scheduled_at) <= Date.now() && email.date < email.scheduled_at && email.scheduled_at;

  // Recount until the result is stable, so simultaneous events for different recipients don't leave a stale summary
  for (let saved = null, next = summarize(await listFor(db, emailId)); next !== saved;) {
    await db.updateRow({
      databaseId: DB,
      tableId: "emails",
      rowId: emailId,
      data: {
        delivery: next,
        ...(failedTo.length && { is_read: false }),
        ...(sentAt && { date: sentAt, sorted_at: sentAt }),
        ...(!email.message_id && data.message_id && { message_id: data.message_id })
      }
    });
    saved = next;
    next = summarize(await listFor(db, emailId));
  }

  if (failedTo.length) {
    await sendPush(
      db,
      userId,
      (lang) => ({
        title: say(lang, "pushBounced"),
        body: `${failedTo.join(say(lang, "listSeparator"))}\n${data.subject || say(lang, "noSubject")}`,
        url: `/sent?${new URLSearchParams({ open: email.thread_id })}`,
        tag: emailId
      }),
      error
    );
  }
  return { ok: true };
}
