// Labels and rules. Read with server privileges when mail arrives, so every write must go through this function.
import { ID, Query } from "node-appwrite";
import { DB, HttpError, getRowOrNull, isStatus, readOnly } from "./lib.js";
import { readMailboxes } from "./mailboxes.js";

const MAX_ROWS = 100;
const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

export async function listOwn(db, tableId, userId) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId,
    queries: [Query.equal("user_id", userId), Query.limit(MAX_ROWS)]
  });
  return rows;
}

export async function requireOwn(db, tableId, userId, id, message) {
  const row = typeof id === "string" && id ? await getRowOrNull(db, tableId, id) : null;
  if (row?.user_id !== userId) throw new HttpError(404, message);
  return row;
}

async function save(db, tableId, userId, id, data) {
  const target = { databaseId: DB, tableId, rowId: id || ID.unique() };
  const row = id
    ? await db.updateRow({ ...target, data })
    : await db.createRow({ ...target, data: { user_id: userId, ...data }, permissions: readOnly(userId) });
  return { id: row.$id };
}

export async function saveLabel({ db, userId, body }) {
  const name = trimmed(body.name);
  if (!name || name.length > 40) throw new HttpError(400, "badLabelName");
  if (!/^#[0-9a-f]{6}$/.test(body.color ?? "")) throw new HttpError(400, "badLabelColor");
  if (body.id) await requireOwn(db, "labels", userId, body.id, "labelNotFound");
  const labels = await listOwn(db, "labels", userId);
  if (labels.some((label) => label.$id !== body.id && label.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(400, "labelNameTaken");
  }
  if (!body.id && labels.length >= MAX_ROWS) throw new HttpError(400, "tooManyLabels", MAX_ROWS);
  return save(db, "labels", userId, body.id, { name, color: body.color });
}

// Delete the label row last, so that deleting again cleans up after an interruption.
export async function deleteLabel({ db, userId, body }) {
  const { $id: labelId } = await requireOwn(db, "labels", userId, body.id, "labelNotFound");
  for (;;) {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [
        Query.equal("user_id", userId),
        Query.contains("labels", [labelId]),
        Query.select(["$id", "labels"]),
        Query.limit(20)
      ]
    });
    if (!rows.length) break;
    await Promise.all(
      rows.map((row) =>
        db.updateRow({
          databaseId: DB,
          tableId: "emails",
          rowId: row.$id,
          data: { labels: row.labels.filter((id) => id !== labelId) }
        })
      )
    );
  }
  for (const filter of await listOwn(db, "filters", userId)) {
    if (filter.label_id !== labelId) continue;
    const target = { databaseId: DB, tableId: "filters", rowId: filter.$id };
    if (hasAction({ ...filter, label_id: null })) await db.updateRow({ ...target, data: { label_id: null } });
    else await db.deleteRow(target);
  }
  await db.deleteRow({ databaseId: DB, tableId: "labels", rowId: labelId });
  return { ok: true };
}

const hasCondition = (filter) =>
  Boolean(
    filter.from_text ||
    filter.to_text ||
    filter.subject_text ||
    filter.body_text ||
    filter.mailbox_id ||
    filter.has_file
  );
const hasAction = (filter) =>
  Boolean(filter.label_id || filter.star || filter.archive || filter.trash || filter.mark_read);

export async function saveFilter({ db, userId, body }) {
  const data = {
    from_text: trimmed(body.from),
    to_text: trimmed(body.to),
    subject_text: trimmed(body.subject),
    body_text: trimmed(body.body),
    except_text: trimmed(body.except),
    mailbox_id: trimmed(body.mailboxId) || null,
    has_file: body.hasFile === true,
    label_id: body.labelId || null,
    star: body.star === true,
    archive: body.archive === true && body.trash !== true,
    trash: body.trash === true,
    mark_read: body.markRead === true
  };
  if (!hasCondition(data)) throw new HttpError(400, "noCondition");
  const texts = [data.from_text, data.to_text, data.subject_text, data.body_text, data.except_text];
  if (texts.some((text) => text.length > 200)) throw new HttpError(400, "conditionTooLong");
  if (!hasAction(data)) throw new HttpError(400, "noAction");
  if (data.mailbox_id) {
    const mailboxes = readMailboxes(await getRowOrNull(db, "resend_configs", userId));
    if (!mailboxes.some(({ id }) => id === data.mailbox_id)) throw new HttpError(404, "mailboxNotFound");
  }
  if (data.label_id) await requireOwn(db, "labels", userId, data.label_id, "labelNotFound");
  if (body.id) await requireOwn(db, "filters", userId, body.id, "ruleNotFound");
  else if ((await listOwn(db, "filters", userId)).length >= MAX_ROWS) {
    throw new HttpError(400, "tooManyRules", MAX_ROWS);
  }
  return save(db, "filters", userId, body.id, data);
}

export async function deleteFilter({ db, userId, body }) {
  const { $id } = await requireOwn(db, "filters", userId, body.id, "ruleNotFound");
  await db.deleteRow({ databaseId: DB, tableId: "filters", rowId: $id }).catch((error) => {
    if (!isStatus(error, 404)) throw error;
  });
  return { ok: true };
}

/** Bodies can be large, so the database looks for the words instead of sending every body here */
const inBody = (text) =>
  Query.or(["text_body", "search_text", "snippet"].map((column) => Query.contains(column, text)));

export async function applyFilterToExisting({ db, userId, body }) {
  const filter = await requireOwn(db, "filters", userId, body.id, "ruleNotFound");
  const cursor = typeof body.cursor === "string" && /^\w{1,36}$/.test(body.cursor) ? body.cursor : null;
  const find = async (queries, columns) => {
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "emails",
      queries: [Query.equal("user_id", userId), ...queries, Query.select(columns), Query.limit(100)]
    });
    return rows;
  };
  const rows = await find(
    [
      Query.equal("folder", ["inbox", "archive"]),
      Query.orderAsc("$id"),
      ...(cursor ? [Query.greaterThan("$id", cursor)] : []),
      ...(filter.body_text ? [inBody(filter.body_text)] : [])
    ],
    [
      "$id",
      "folder",
      "is_read",
      "is_starred",
      "labels",
      "mailboxes",
      "has_attachments",
      "from_address",
      "to_addresses",
      "cc_addresses",
      "subject"
    ]
  );
  const excluded = new Set(
    filter.except_text && rows.length
      ? (
          await find(
            [
              Query.equal(
                "$id",
                rows.map(({ $id }) => $id)
              ),
              inBody(filter.except_text)
            ],
            ["$id"]
          )
        ).map(({ $id }) => $id)
      : []
  );
  const changed = rows.flatMap((row) => {
    const email = {
      from: row.from_address,
      to: row.to_addresses,
      cc: row.cc_addresses,
      subject: row.subject,
      mailboxes: row.mailboxes,
      hasFile: row.has_attachments,
      isInBody: (text) => (text === filter.except_text ? excluded.has(row.$id) : true)
    };
    if (!matches(filter, email)) return [];
    const labels = row.labels ?? [];
    const folder = filter.trash ? "trash" : filter.archive ? "archive" : row.folder;
    const data = {
      ...(folder !== row.folder && { folder }),
      ...(filter.mark_read && !row.is_read && { is_read: true }),
      ...(filter.star && !row.is_starred && { is_starred: true }),
      ...(filter.label_id && !labels.includes(filter.label_id) && { labels: [...labels, filter.label_id] })
    };
    return Object.keys(data).length ? [{ rowId: row.$id, data }] : [];
  });
  for (let i = 0; i < changed.length; i += 10) {
    await Promise.all(
      changed.slice(i, i + 10).map((change) => db.updateRow({ databaseId: DB, tableId: "emails", ...change }))
    );
  }
  return { cursor: rows.length === 100 ? rows.at(-1).$id : null, changed: changed.length };
}

const has = (text, value) =>
  String(value ?? "")
    .toLowerCase()
    .includes(text.toLowerCase());

/** "isInBody" says whether the body has a text, because existing emails are searched in the database */
function matches(filter, email) {
  const { from_text, to_text, subject_text, body_text, except_text } = filter;
  return (
    hasCondition(filter) &&
    (!from_text || has(from_text, email.from)) &&
    (!to_text || has(to_text, [...(email.to ?? []), ...(email.cc ?? [])].join(", "))) &&
    (!subject_text || has(subject_text, email.subject)) &&
    (!filter.mailbox_id || Boolean(email.mailboxes?.includes(filter.mailbox_id))) &&
    (!filter.has_file || Boolean(email.hasFile)) &&
    (!body_text || email.isInBody(body_text)) &&
    !(except_text && (has(except_text, email.from) || has(except_text, email.subject) || email.isInBody(except_text)))
  );
}

export function applyFilters(filters, { body, ...email }) {
  const matched = filters.filter((filter) => matches(filter, { ...email, isInBody: (text) => has(text, body) }));
  return {
    folder: matched.some((filter) => filter.trash)
      ? "trash"
      : matched.some((filter) => filter.archive)
        ? "archive"
        : "inbox",
    is_read: matched.some((filter) => filter.mark_read),
    is_starred: matched.some((filter) => filter.star),
    labels: [...new Set(matched.map((filter) => filter.label_id).filter(Boolean))]
  };
}
