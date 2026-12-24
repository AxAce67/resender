import { callApi } from "./appwrite";
import type { Email } from "./mail";

type Way =
  { kind: "one-click" } | { kind: "page"; url: string } | { kind: "mail"; to: string; subject: string; body: string };

/** How to unsubscribe. Hidden for suspicious mail, where using it would confirm that the address is active */
export function unsubscribeWay(email: Email): Way | null {
  if (!email.unsubscribe || email.spam_reason || email.folder === "spam" || email.auth_result === "fail") {
    return null;
  }
  const { url, mailto, oneClick } = JSON.parse(email.unsubscribe) as {
    url: string | null;
    mailto: string | null;
    oneClick: boolean;
  };
  if (url && oneClick) return { kind: "one-click" };
  if (mailto) {
    const { pathname, searchParams } = new URL(mailto);
    return {
      kind: "mail",
      to: decodeURIComponent(pathname),
      subject: searchParams.get("subject") || "unsubscribe",
      body: searchParams.get("body") || "unsubscribe"
    };
  }
  return url ? { kind: "page", url } : null;
}

export const unsubscribeAtOnce = (id: string) => callApi("POST", "/unsubscribe", { id });

export const unsubscribeByMail = (email: Email, way: Extract<Way, { kind: "mail" }>, mailboxId: string) =>
  callApi("POST", "/send", {
    to: [way.to],
    subject: way.subject,
    text: way.body,
    mailboxId,
    requestId: `unsubscribe-${email.$id}`
  });
