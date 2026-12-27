import { Query, type Models } from "appwrite";
import { db } from "./appwrite";
import { t } from "./i18n";
import { databaseId } from "./place";

export type Delivery = Models.Row & {
  email_id: string;
  address: string;
  status: "delivered" | "delayed" | "bounced" | "complained";
  reason: string | null;
  detail: string | null;
};

export async function listDeliveries(emailId: string) {
  const { rows } = await db.listRows<Delivery>({
    databaseId,
    tableId: "deliveries",
    queries: [Query.equal("email_id", emailId), Query.orderAsc("address"), Query.limit(200)],
    total: false
  });
  return rows;
}

const reasons: Record<string, string> = {
  address: t.bounceReasons.address,
  domain: t.bounceReasons.domain,
  full: t.bounceReasons.full,
  large: t.bounceReasons.large,
  attachment: t.bounceReasons.attachment,
  refused: t.bounceReasons.refused,
  suppressed: t.bounceReasons.suppressed,
  quota: t.bounceReasons.quota,
  other: t.bounceReasons.other
};

export const describeReason = (reason: string | null) => reasons[reason ?? "other"] ?? reasons.other;
