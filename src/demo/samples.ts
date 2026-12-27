import type { ja } from "./ja";
import type { Attachment, Email } from "../lib/mail";
import type { Mailbox } from "../lib/mailboxes";

export type Samples = typeof ja;
type MailId = keyof Samples["mails"];
type FileId = keyof Samples["files"];
type MailText = {
  from: string;
  subject: string;
  text?: string;
  html?: Samples["mails"]["shipped"]["html"] | Samples["mails"]["news"]["html"];
};

type Details = Partial<
  Pick<Email, "folder" | "is_read" | "is_starred" | "labels" | "delivery" | "spam_reason" | "unsubscribe" | "$id">
> & {
  minutesAgo: number;
  threadId?: string;
  mailbox?: "work" | "shop";
  file?: FileId;
  snoozedUntil?: Date;
  sendsAt?: Date;
};

export const userId = "demo";
export const domains = ["studio.example", "store.example"];

const hour = 60;
const day = 24 * hour;

const tomorrowAt = (hours: number) => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hours, 0, 0, 0);
  return date;
};

const details: Record<MailId, Details> = {
  meeting3: { minutesAgo: 8, threadId: "meeting", is_read: false, labels: ["project"], file: "agenda" },
  meeting2: { minutesAgo: day + 3 * hour, threadId: "meeting", folder: "sent", delivery: "delivered" },
  meeting1: { minutesAgo: 2 * day, threadId: "meeting", labels: ["project"] },
  order: { minutesAgo: 47, mailbox: "shop", is_read: false, labels: ["order"] },
  feedback: { minutesAgo: 2 * hour + 20, is_starred: true, labels: ["project"] },
  shipped: { minutesAgo: 4 * hour },
  invoice: { minutesAgo: day + hour, labels: ["money"], file: "invoice" },
  news: {
    minutesAgo: day + 5 * hour,
    is_read: false,
    unsubscribe: JSON.stringify({ url: "https://designnote.example/unsubscribe", mailto: null, oneClick: true })
  },
  logo3: { minutesAgo: 3 * day, threadId: "logo", labels: ["project"] },
  logo2: { minutesAgo: 3 * day + 2 * hour, threadId: "logo", folder: "sent", delivery: "delivered" },
  logo1: { minutesAgo: 3 * day + 5 * hour, threadId: "logo", labels: ["project"], is_starred: true },
  talk: { minutesAgo: 5 * day },
  domain: { minutesAgo: 12 * day },
  scheduled: { minutesAgo: 30, folder: "sent", sendsAt: tomorrowAt(9) },
  bounced: { minutesAgo: 6 * hour, mailbox: "shop", folder: "sent", is_read: false, delivery: "failed" },
  estimate: { minutesAgo: 4 * day, folder: "sent", delivery: "delivered", file: "estimate" },
  snoozed: { minutesAgo: 9 * hour, folder: "snoozed", snoozedUntil: tomorrowAt(8), file: "contract" },
  archived: { minutesAgo: 6 * day, folder: "archive", labels: ["project"] },
  spam1: { minutesAgo: 7 * hour, folder: "spam", is_read: false, spam_reason: "brand" },
  spam2: { minutesAgo: 2 * day, folder: "spam", is_read: false },
  trashed: { minutesAgo: 8 * day, folder: "trash" }
};

const arrivingDetails: Record<keyof Samples["arriving"], Details> = {
  quote: { minutesAgo: 0, is_read: false, labels: ["project"] },
  address: { minutesAgo: 0, is_read: false, labels: ["order"], mailbox: "shop", threadId: "order" }
};

const cell = "padding:12px 0;border-bottom:1px solid #e2e2e2";

function toHtml(html: NonNullable<MailText["html"]>) {
  const content =
    "rows" in html
      ? `<table style="width:100%;border-collapse:collapse;margin-top:20px">${html.rows
          .map(
            ([name, count, price]) =>
              `<tr><td style="${cell}">${name}</td><td style="${cell};text-align:right">×${count}</td><td style="${cell};text-align:right">${price}</td></tr>`
          )
          .join(
            ""
          )}<tr><td colspan="2" style="padding:14px 0;font-weight:bold">${html.total[0]}</td><td style="padding:14px 0;text-align:right;font-weight:bold">${html.total[1]}</td></tr></table>`
      : html.items
          .map(
            ([title, text]) =>
              `<h3 style="margin:24px 0 4px;font-size:15px">${title}</h3><p style="margin:0;color:#444">${text}</p>`
          )
          .join("");
  return `<div style="max-width:560px;border:1px solid #e2e2e2;border-radius:12px;overflow:hidden"><div style="padding:24px 28px;background:${"rows" in html ? "#1f4d43" : "#2f3e6b"};color:#fff"><h2 style="margin:0;font-size:20px;line-height:1.4">${html.heading}</h2></div><div style="padding:22px 28px"><p style="margin:0">${html.intro}</p>${content}<p style="margin:24px 0 0;font-size:12px;color:#666">${html.footer}</p></div></div>`;
}

const plain = (html: NonNullable<MailText["html"]>) => `${html.heading} ${html.intro}`;

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

const row = (id: string, table: string, date: string) => ({
  $id: id,
  $sequence: "0",
  $tableId: table,
  $databaseId: "mail",
  $createdAt: date,
  $updatedAt: date,
  $permissions: [],
  user_id: userId
});

export const snippetOf = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 200);

export const createMailboxes = (samples: Samples): Mailbox[] => [
  {
    id: "work",
    name: samples.mailboxes.work,
    domain: domains[0],
    local: "hello",
    senderLocal: "",
    senderName: samples.sender,
    signature: samples.signature
  },
  {
    id: "shop",
    name: samples.mailboxes.shop,
    domain: domains[1],
    local: "support",
    senderLocal: "",
    senderName: samples.shopSender,
    signature: ""
  }
];

function toEmail(id: string, text: MailText, detail: Details, mailboxes: Mailbox[]): Email {
  const { minutesAgo, threadId, mailbox: mailboxId = "work", file, snoozedUntil, sendsAt, ...rest } = detail;
  const mailbox = mailboxes.find((item) => item.id === mailboxId)!;
  const own = `${mailbox.senderName} <${mailbox.local}@${mailbox.domain}>`;
  const isSent = rest.folder === "sent";
  const date = iso(minutesAgo);
  const body = text.text ?? plain(text.html!);
  return {
    ...row(id, "emails", date),
    thread_id: threadId ?? id,
    from_address: isSent ? own : text.from,
    to_addresses: [isSent ? text.from : own],
    cc_addresses: [],
    bcc_addresses: [],
    reply_to: [],
    delivered_to: null,
    subject: text.subject,
    snippet: snippetOf(body),
    text_body: body,
    html_body: text.html ? toHtml(text.html) : null,
    resend_id: id,
    message_id: `<${id}@example.com>`,
    in_reply_to: null,
    folder: "inbox",
    is_read: true,
    is_starred: false,
    has_attachments: Boolean(file),
    date,
    sorted_at: date,
    snoozed_until: snoozedUntil?.toISOString() ?? null,
    scheduled_at: sendsAt?.toISOString() ?? null,
    labels: [],
    mailboxes: [mailboxId],
    delivery: null,
    auth_result: null,
    spam_reason: null,
    unsubscribe: null,
    ...rest
  };
}

export function createTables(samples: Samples, mailboxes: Mailbox[]) {
  const now = iso(0);
  const ids = Object.keys(details) as MailId[];
  const attachments: Attachment[] = ids.flatMap((id) => {
    const { file } = details[id];
    return file
      ? [
          {
            ...row(`file-${file}`, "attachments", now),
            email_id: id,
            file_id: file,
            filename: samples.files[file],
            mime_type: "application/pdf",
            size: 184_000 + file.length * 21_300,
            content_id: null
          }
        ]
      : [];
  });
  return {
    emails: ids.map((id) => toEmail(id, samples.mails[id], details[id], mailboxes)),
    attachments,
    drafts: [
      {
        ...row("draft", "drafts", iso(35)),
        kind: "new",
        reply_to_id: null,
        cc: "",
        bcc: "",
        body_html: null,
        scheduled_at: "",
        mailbox_id: "work",
        from_local: null,
        attachments: "[]",
        ...samples.draft
      }
    ],
    labels: [
      { ...row("project", "labels", now), name: samples.labels.project, color: "#3b62a8" },
      { ...row("order", "labels", now), name: samples.labels.order, color: "#3f7040" },
      { ...row("money", "labels", now), name: samples.labels.money, color: "#8a5a12" }
    ],
    filters: [
      {
        ...row("filter", "filters", now),
        from_text: "billing@print.example",
        to_text: null,
        subject_text: null,
        body_text: null,
        except_text: null,
        mailbox_id: null,
        has_file: false,
        label_id: "money",
        star: false,
        archive: false,
        trash: false,
        mark_read: false
      }
    ],
    templates: samples.templates.map((template, index) => ({
      ...row(`template-${index}`, "templates", now),
      body_html: null,
      ...template
    })),
    contacts: [],
    senders: [{ ...row("sender", "senders", now), address: "win@prize.example", rule: "blocked" }],
    deliveries: [
      {
        ...row("delivery", "deliveries", iso(6 * hour)),
        email_id: "bounced",
        address: samples.mails.bounced.from.replace(/.*<|>/g, ""),
        status: "bounced",
        reason: "address",
        detail: samples.mails.bounced.detail
      }
    ]
  };
}

/** The emails that the "receive an email" button delivers, in order */
export const createArriving = (samples: Samples, mailboxes: Mailbox[]) =>
  (Object.keys(arrivingDetails) as Array<keyof Samples["arriving"]>).map(
    (id) => () => toEmail(id, samples.arriving[id], arrivingDetails[id], mailboxes)
  );
