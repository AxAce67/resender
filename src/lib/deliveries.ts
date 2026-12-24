import { Query, type Models } from "appwrite";
import { db } from "./appwrite";

export type Delivery = Models.Row & {
  email_id: string;
  address: string;
  status: "delivered" | "delayed" | "bounced" | "complained";
  reason: string | null;
  detail: string | null;
};

export async function listDeliveries(emailId: string) {
  const { rows } = await db.listRows<Delivery>({
    databaseId: "mail",
    tableId: "deliveries",
    queries: [Query.equal("email_id", emailId), Query.orderAsc("address"), Query.limit(200)],
    total: false
  });
  return rows;
}

const reasons: Record<string, string> = {
  address: "このアドレスは見つかりませんでした。打ち間違いがないか確かめてください。",
  domain: "@より後ろのドメインが見つかりませんでした。打ち間違いがないか確かめてください。",
  full: "相手の受信箱がいっぱいです。時間をおいて、もう一度送ってください。",
  large: "メールが大きすぎます。添付ファイルを減らすか、小さくしてください。",
  attachment: "相手のサーバーが、添付ファイルを受け付けませんでした。ファイルを外すか、別の方法で渡してください。",
  refused: "相手のサーバーに拒否されました。本文やリンクを見直すか、別の方法で連絡してください。",
  suppressed:
    "以前に届かなかったなどの理由で、Resendが送信を止めているアドレスです。アドレスが正しければ、Resendの画面で解除できます。",
  quota: "Resendの送信できる数の上限に達しています。時間をおくか、Resendのプランを確かめてください。",
  other: "相手のサーバーが受け付けませんでした。アドレスを確かめてから、もう一度送ってください。"
};

export const describeReason = (reason: string | null) => reasons[reason ?? "other"] ?? reasons.other;
