import { Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";

export type SenderRule = "blocked" | "allowed" | null;

type SenderRow = Models.Row & { address: string; rule: string };

export const setSenderRule = (addresses: string[], rule: SenderRule) => callApi("PUT", "/senders", { addresses, rule });

export async function listBlockedSenders(userId: string) {
  const { rows } = await db.listRows<SenderRow>({
    databaseId: "mail",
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
