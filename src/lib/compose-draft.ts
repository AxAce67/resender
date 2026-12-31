import type { Draft } from "./drafts";
import { locale, t } from "./i18n";
import type { Attachment, Email, ResendConfig } from "./mail";
import { findMailbox, isOwnAddress, type Mailbox } from "./mailboxes";

export const emptyDraft: Draft = {
  kind: "new",
  replyToId: null,
  to: "",
  cc: "",
  bcc: "",
  subject: "",
  body: "",
  bodyHtml: "",
  scheduledAt: "",
  mailboxId: "",
  fromLocal: "",
  attachments: []
};

const bareAddress = (value: string) => (value.match(/<([^<>]+)>/)?.[1] ?? value).trim().toLowerCase();

function plainText(email: Email) {
  if (email.text_body) return email.text_body;
  if (!email.html_body) return t.common.noBody;
  // Scripts don't run and images don't load in a document made by DOMParser
  const parsed = new DOMParser().parseFromString(email.html_body, "text/html");
  parsed.querySelectorAll("style, script, title").forEach((node) => node.remove());
  parsed.querySelectorAll("br").forEach((node) => node.replaceWith("\n"));
  parsed.querySelectorAll("p, div, tr, li, h1, h2, h3").forEach((node) => node.append("\n"));
  return (parsed.body.textContent ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*\n\s*/g, "\n\n")
    .trim();
}

export const signatureBlock = ({ signature }: Mailbox) => (signature ? `\n\n${signature}` : "");

const inherit = (attachments: Attachment[], keepsImages: boolean) =>
  attachments.flatMap(({ file_id: fileId, filename, size, content_id }) =>
    fileId ? [{ fileId, filename, size, isOwn: false, isInline: keepsImages && content_id === fileId }] : []
  );

export function buildDraft(
  mode: string,
  email: Email,
  attachments: Attachment[],
  config: ResendConfig,
  failedTo: string[]
): Draft {
  const { mailboxes, domains } = config;
  const isOwn = email.folder === "sent" || isOwnAddress(domains, email.from_address);
  const received = isOwn
    ? email.from_address
    : [...email.to_addresses, ...email.cc_addresses, ...(email.delivered_to ?? [])].find((address) =>
        findMailbox(mailboxes, address)
      );
  const mailbox =
    (received && findMailbox(mailboxes, received)) ||
    (mailboxes.find(({ id }) => email.mailboxes?.includes(id)) ?? mailboxes[0]);
  const ownAddress = received ? bareAddress(received) : "";
  const subject = email.subject || t.common.noSubject;
  const quoted = plainText(email)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  const body = t.composer.quote(
    signatureBlock(mailbox),
    email.from_address,
    new Date(email.date).toLocaleString(locale),
    subject,
    quoted
  );

  if (mode === "resend") {
    return {
      ...emptyDraft,
      mailboxId: mailbox.id,
      fromLocal: mailbox.local ? "" : bareAddress(email.from_address).split("@")[0],
      to: failedTo.join(", "),
      subject: email.subject ?? "",
      body: email.text_body ?? "",
      bodyHtml: email.html_body ?? "",
      attachments: inherit(attachments, true)
    };
  }

  if (mode === "forward") {
    return {
      ...emptyDraft,
      kind: "forward",
      mailboxId: mailbox.id,
      subject: /^fwd?:/i.test(subject) ? subject : `Fwd: ${subject}`,
      body,
      attachments: inherit(attachments, false)
    };
  }

  const others = (list: string[]) => list.filter((address) => bareAddress(address) !== ownAddress);
  const primary = isOwn ? email.to_addresses : email.reply_to?.length ? email.reply_to : [email.from_address];
  const to = mode === "replyAll" && !isOwn ? [...primary, ...others(email.to_addresses)] : primary;
  return {
    ...emptyDraft,
    kind: mode === "replyAll" ? "replyAll" : "reply",
    replyToId: email.$id,
    mailboxId: mailbox.id,
    fromLocal: mailbox.local || !ownAddress.endsWith(`@${mailbox.domain}`) ? "" : ownAddress.split("@")[0],
    to: [...new Set(to)].join(", "),
    cc: mode === "replyAll" ? others(email.cc_addresses).join(", ") : "",
    subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`,
    body
  };
}
