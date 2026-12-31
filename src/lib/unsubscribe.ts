import { callApi } from "./appwrite";
import type { Email } from "./mail";
import { unsubscribeTarget, type Way } from "./unsubscribe-target";

/** How to unsubscribe. Hidden for suspicious mail, where using it would confirm that the address is active */
export function unsubscribeWay(email: Email): Way | null {
  if (!email.unsubscribe || email.spam_reason || email.folder === "spam" || email.auth_result === "fail") {
    return null;
  }
  return unsubscribeTarget(email.unsubscribe);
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
