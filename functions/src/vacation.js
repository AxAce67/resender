// Automatic replies while the user is away. A reply to the wrong email can loop forever or reach someone whose
// address was forged, so this follows RFC 3834 and stays silent when in doubt.
import { Query } from "node-appwrite";
import { DB, HttpError, bareAddress, createOnce, getRowOrNull, resend, stableId } from "./lib.js";
import { contactRowId } from "./contacts.js";
import { header } from "./headers.js";
import { mailboxIds, readMailboxes } from "./mailboxes.js";
import { isKnown } from "./spam.js";

const DAY = 24 * 60 * 60 * 1000;
const PAUSE = 4 * DAY;
const MAX_PER_DAY = 100;
const ROBOT = /^(mailer-daemon|postmaster|bounces?|(no|do-?not)[-_.]?reply|notifications?|newsletters?)([-_.+].*)?$/;

export const readVacation = (row) => (row?.vacation ? JSON.parse(row.vacation) : null);

function dateOf(value) {
  if (value === null || value === undefined || value === "") return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) throw new HttpError(400, "badPeriod");
  return new Date(time).toISOString();
}

export async function saveVacation({ db, userId, body }) {
  const row = await getRowOrNull(db, "resend_configs", userId);
  if (!row?.api_key) throw new HttpError(400, "addKeyFirst");
  const vacation = {
    isOn: body.isOn === true,
    subject: typeof body.subject === "string" ? body.subject.replace(/\s+/g, " ").trim() : "",
    text: typeof body.text === "string" ? body.text.trim() : "",
    from: dateOf(body.from),
    until: dateOf(body.until),
    onlyKnown: body.onlyKnown === true
  };
  if (vacation.subject.length > 200 || vacation.text.length > 5000) throw new HttpError(400, "vacationTooLong");
  if (vacation.isOn && (!vacation.subject || !vacation.text)) throw new HttpError(400, "vacationEmpty");
  if (vacation.from && vacation.until && vacation.from >= vacation.until) throw new HttpError(400, "badPeriod");
  if (vacation.isOn && vacation.until && Date.parse(vacation.until) <= Date.now()) {
    throw new HttpError(400, "vacationOver");
  }
  await db.updateRow({
    databaseId: DB,
    tableId: "resend_configs",
    rowId: userId,
    data: { vacation: JSON.stringify(vacation) }
  });
  return vacation;
}

/** Whether a person wrote this email, and really the person it says */
export function isPersonal({ headers, authentication }, address) {
  const { spf, dkim, dmarc } = authentication ?? {};
  const isGenuine = dmarc === "pass" || (dmarc !== "fail" && (dkim === "pass" || spf === "pass"));
  const submitted = header(headers, "auto-submitted").trim().toLowerCase();
  const suppressed = header(headers, "x-auto-response-suppress").trim().toLowerCase();
  const listHeaders = ["list-id", "list-unsubscribe", "list-post", "feedback-id", "x-autoreply", "x-autorespond"];
  return (
    isGenuine &&
    (!submitted || submitted === "no") &&
    (!suppressed || suppressed === "none") &&
    !/^\s*(bulk|list|junk|auto_reply)/i.test(header(headers, "precedence")) &&
    header(headers, "return-path").trim() !== "<>" &&
    !listHeaders.some((name) => header(headers, name)) &&
    /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(address) &&
    !ROBOT.test(address.split("@")[0])
  );
}

/** Takes the right to answer this address, so that emails arriving together get one reply */
async function claim(db, userId, address) {
  const now = Date.now();
  const recent = await db.listRows({
    databaseId: DB,
    tableId: "auto_replies",
    queries: [
      Query.equal("user_id", userId),
      Query.greaterThan("sent_at", new Date(now - DAY).toISOString()),
      Query.select(["$id"]),
      Query.limit(1)
    ]
  });
  if (recent.total >= MAX_PER_DAY) return false;
  const rowId = stableId(userId, "auto-reply", address);
  const last = await getRowOrNull(db, "auto_replies", rowId);
  if (last && now - Date.parse(last.sent_at) < PAUSE) return false;
  if (last) await db.deleteRow({ databaseId: DB, tableId: "auto_replies", rowId });
  let isMine = false;
  await createOnce(async () => {
    await db.createRow({
      databaseId: DB,
      tableId: "auto_replies",
      rowId,
      data: { user_id: userId, sent_at: new Date(now).toISOString() },
      permissions: []
    });
    isMine = true;
  });
  return isMine;
}

/** Returns true if a reply was sent. The caller has already made sure that the email isn't spam */
export async function replyWhileAway({ db, userId, config, apiKey, email, from, emailId }) {
  const vacation = readVacation(config);
  const now = new Date().toISOString();
  if (!vacation?.isOn || (vacation.from && now < vacation.from) || (vacation.until && now >= vacation.until)) {
    return false;
  }
  const address = bareAddress(from);
  if (!isPersonal(email, address) || (config.domains ?? []).includes(address.split("@")[1])) return false;

  // Someone who was only copied in secretly must not give that away by answering
  const mailboxes = readMailboxes(config);
  const written = [...(email.to ?? []), ...(email.cc ?? [])].map(bareAddress);
  const to = written.find((value) => mailboxIds(mailboxes, [value]).length);
  if (!to) return false;
  const [mailboxId] = mailboxIds(mailboxes, [to]);
  const mailbox = mailboxes.find(({ id }) => id === mailboxId);
  const local = mailbox.local || mailbox.senderLocal || to.split("@")[0];
  if (!/^[a-z0-9_%+.-]{1,64}$/i.test(local)) return false;

  if (vacation.onlyKnown) {
    const isContact = Boolean(await getRowOrNull(db, "contacts", contactRowId(userId, address)));
    if (!isContact && !(await isKnown(db, userId, address))) return false;
  }
  if (!(await claim(db, userId, address))) return false;

  const own = `${local}@${mailbox.domain}`;
  const parent = email.message_id;
  const sent = await resend(apiKey, "/emails", {
    method: "POST",
    headers: { "Idempotency-Key": stableId(userId, "auto-reply", emailId) },
    body: {
      from: mailbox.senderName ? `${mailbox.senderName} <${own}>` : own,
      to: [address],
      // Nothing from the email is repeated here, so a forged one can't use this to deliver its own words
      subject: vacation.subject,
      text: vacation.text,
      headers: {
        "Auto-Submitted": "auto-replied",
        "X-Auto-Response-Suppress": "All",
        Precedence: "auto_reply",
        ...(parent && { "In-Reply-To": parent, References: parent })
      }
    }
  });
  if (!sent.ok) throw new Error(`Resend refused the automatic reply: ${sent.status}`);
  return true;
}
