// Runs once a day and deletes files that no email, draft or template uses,
// such as attachments of an email that was closed before it was saved.
import { Query } from "node-appwrite";
import { BUCKET, DB, isStatus, services } from "./lib.js";
import { deleteFile, listAll, release } from "./usage.js";

const DAY = 24 * 60 * 60 * 1000;
const PAGE = 100;

const ownersOf = (file) => [
  ...new Set(file.$permissions.map((permission) => permission.match(/\("user:([^"/]+)/)?.[1]).filter(Boolean))
];

export async function findUnused(db, files) {
  const attached = new Set();
  for (let i = 0; i < files.length; i += PAGE) {
    const ids = files.slice(i, i + PAGE).map(({ $id }) => $id);
    const { rows } = await db.listRows({
      databaseId: DB,
      tableId: "attachments",
      queries: [Query.equal("file_id", ids), Query.select(["file_id"]), Query.limit(5000)],
      total: false
    });
    for (const { file_id } of rows) attached.add(file_id);
  }
  const rest = files.filter(({ $id }) => !attached.has($id));

  const written = new Map();
  for (const userId of new Set(rest.flatMap(ownersOf))) {
    const drafts = await listAll(db, "drafts", userId, ["attachments", "body_html"], PAGE);
    const templates = await listAll(db, "templates", userId, ["body_html"], PAGE);
    written.set(
      userId,
      [...drafts, ...templates].map((row) => `${row.attachments ?? ""}${row.body_html ?? ""}`).join()
    );
  }
  return rest.filter((file) => !ownersOf(file).some((userId) => written.get(userId).includes(file.$id)));
}

export async function listOldFiles(storage, before = Date.now() - DAY) {
  const all = [];
  for (;;) {
    const { files } = await storage.listFiles({
      bucketId: BUCKET,
      queries: [
        Query.lessThan("$createdAt", new Date(before).toISOString()),
        Query.limit(PAGE),
        ...(all.length ? [Query.cursorAfter(all.at(-1).$id)] : [])
      ]
    });
    all.push(...files);
    if (files.length < PAGE) return all;
  }
}

/** Looks twice, because a draft disappears just before its files are attached to the sent email */
export async function clean({ db, storage }, files, pause = 60_000) {
  const candidates = await findUnused(db, files);
  if (!candidates.length) return 0;
  await new Promise((resolve) => setTimeout(resolve, pause));
  const unused = await findUnused(db, candidates);
  for (const { $id } of unused) {
    await deleteFile({ db, storage }, $id);
  }
  return unused.length;
}

/** Space that was held for something that was never saved, for example because the function stopped halfway */
export async function releaseAbandoned({ db, storage }, before = Date.now() - DAY) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "uploads",
    queries: [Query.lessThan("$createdAt", new Date(before).toISOString()), Query.select(["$id"]), Query.limit(5000)]
  });
  let count = 0;
  for (const { $id } of rows) {
    const isStored = await storage.getFile({ bucketId: BUCKET, fileId: $id }).then(
      () => true,
      (error) => {
        if (!isStatus(error, 404)) throw error;
        return false;
      }
    );
    if (isStored) continue;
    await release(db, $id);
    count += 1;
  }
  return count;
}

export default async ({ req, res, log, error }) => {
  try {
    const context = services(req);
    const files = await listOldFiles(context.storage);
    const count = await clean(context, files);
    const abandoned = await releaseAbandoned(context);
    log(`Released ${abandoned} abandoned claims`);
    log(`Deleted ${count} of ${files.length} files`);
    return res.json({ count });
  } catch (e) {
    error(e.stack ?? String(e));
    return res.json({ error: "Temporary failure" }, 500);
  }
};
