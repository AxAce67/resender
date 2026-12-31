import { Query, type Models } from "appwrite";
import { callApi, db } from "./appwrite";
import { collectPages } from "./row-pages";
import { databaseId } from "./place";

export type SenderRule = "blocked" | "allowed" | null;

type SenderRow = Models.Row & { address: string; rule: string };

export const setSenderRule = (addresses: string[], rule: SenderRule) => callApi("PUT", "/senders", { addresses, rule });

export function listBlockedSenders(userId: string) {
  return collectPages(500, (limit, cursor) =>
    db.listRows<SenderRow>({
      databaseId,
      tableId: "senders",
      queries: [
        Query.equal("user_id", userId),
        Query.equal("rule", "blocked"),
        Query.orderAsc("address"),
        Query.limit(limit),
        ...(cursor ? [Query.cursorAfter(cursor)] : [])
      ],
      total: false
    })
  );
}
