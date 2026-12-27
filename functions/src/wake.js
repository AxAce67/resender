// Runs every 5 minutes and returns snoozed emails to the inbox when their time comes.
// Also fills in the message_id of sent emails.
import { Query } from "node-appwrite";
import { DB, decrypt, fillMessageId, getRowOrNull, services } from "./lib.js";
import { sendPush } from "./push.js";
import { say } from "./i18n.js";

const PAGE = 100;
const DAY = 24 * 60 * 60 * 1000;

// Without it, replies would not join the original thread. Give up if there is none after a day
async function fillMessageIds(db, deadline) {
  const since = new Date(Date.now() - DAY).toISOString();
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("folder", ["sent", "archive", "trash"]),
      Query.isNull("message_id"),
      Query.isNotNull("resend_id"),
      Query.or([
        Query.and([Query.isNull("scheduled_at"), Query.greaterThan("date", since)]),
        Query.between("scheduled_at", since, new Date().toISOString())
      ]),
      Query.orderDesc("date"),
      Query.select(["$id", "user_id", "resend_id"]),
      Query.limit(PAGE)
    ]
  });
  const byUser = Map.groupBy(rows, (row) => row.user_id);
  let count = 0;
  await Promise.all(
    [...byUser].map(async ([userId, own]) => {
      const config = await getRowOrNull(db, "resend_configs", userId);
      if (!config?.api_key) return;
      const apiKey = decrypt(config.api_key, userId);
      for (const row of own) {
        if (Date.now() > deadline) return;
        if (await fillMessageId(db, apiKey, row)) count += 1;
      }
    })
  );
  return count;
}

export default async ({ req, res, log, error }) => {
  const { db } = services(req);
  const deadline = Date.now() + 20_000;
  let count = 0;
  for (;;) {
    const now = new Date().toISOString();
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [
        Query.equal("folder", "snoozed"),
        Query.lessThanEqual("snoozed_until", now),
        Query.select(["$id", "user_id", "thread_id", "from_address", "subject", "snoozed_until"]),
        Query.limit(PAGE)
      ]
    });
    for (let i = 0; i < rows.length; i += 10) {
      await Promise.all(
        rows.slice(i, i + 10).map((row) =>
          db.updateRow({
            databaseId: DB,
            tableId: "emails",
            rowId: row.$id,
            // Change only the sort order, so it appears at the top. The received date stays the same
            data: { folder: "inbox", is_read: false, snoozed_until: null, sorted_at: row.snoozed_until }
          })
        )
      );
      const threads = new Map(rows.slice(i, i + 10).map((row) => [row.thread_id, row]));
      await Promise.all(
        [...threads.values()].map((row) =>
          sendPush(
            db,
            row.user_id,
            (lang) => ({
              title: say(lang, "pushSnoozed"),
              // The subject is encrypted
              body: row.subject || row.from_address,
              url: `/inbox?${new URLSearchParams({ open: row.thread_id })}`,
              tag: row.thread_id
            }),
            error
          )
        )
      );
    }
    count += rows.length;
    if (rows.length < PAGE || Date.now() > deadline) break;
  }
  if (count) log(`Woke ${count}`);
  const filled = await fillMessageIds(db, deadline).catch((e) => {
    error(`Message-ID: ${e.message}`);
    return 0;
  });
  if (filled) log(`Filled ${filled}`);
  return res.json({ count, filled });
};
