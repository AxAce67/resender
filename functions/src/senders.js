import { Query } from "node-appwrite";
import { DB, HttpError, bareAddress, isStatus, readOnly, senderRowId } from "./lib.js";

const MAX_SENDERS = 5000;

export async function saveSenders({ db, userId, body }) {
  const { addresses: list, rule } = body;
  const valid = (value) => typeof value === "string" && value.length <= 320 && /^[^\s<>@]*@[^\s<>@]+\.[^\s<>@]+$/.test(value);
  if (!Array.isArray(list) || !list.length || list.length > 100 || !list.every(valid)) {
    throw new HttpError(400, "badSender");
  }
  if (rule !== null && rule !== "blocked" && rule !== "allowed") throw new HttpError(400, "badSenderRule");

  if (rule) {
    const { total } = await db.listRows({
      databaseId: DB,
      tableId: "senders",
      queries: [Query.equal("user_id", userId), Query.select(["$id"]), Query.limit(1)]
    });
    if (total >= MAX_SENDERS) throw new HttpError(400, "tooManySenders", MAX_SENDERS);
  }

  const unique = [...new Set(list.map(bareAddress))];
  for (let i = 0; i < unique.length; i += 10) {
    await Promise.all(
      unique.slice(i, i + 10).map(async (address) => {
        const target = { databaseId: DB, tableId: "senders", rowId: senderRowId(userId, address) };
        if (rule) {
          await db.upsertRow({ ...target, data: { user_id: userId, address, rule }, permissions: readOnly(userId) });
          return;
        }
        await db.deleteRow(target).catch((error) => {
          if (!isStatus(error, 404)) throw error;
        });
      })
    );
  }
  return { ok: true };
}
