import { Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";
import { databaseId } from "./place";

export type SenderRule = "blocked" | "allowed" | null;

type SenderRow = Models.Row & { address: string; rule: string };

export const setSenderRule = (addresses: string[], rule: SenderRule) => callApi("PUT", "/senders", { addresses, rule });

export async function listBlockedSenders(userId: string) {
  const { rows } = await db.listRows<SenderRow>({
    databaseId,
    tableId: "senders",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("rule", "blocked"),
      Query.orderAsc("address"),
      Query.limit(500)
    ],
    total: false
  });
  return rows;
}
