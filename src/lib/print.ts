import { formatFullDate, joinList } from "./format";
import type { Attachment, Email } from "./mail";
import { fillImages, listAttachmentsFor } from "./mail-html";
import { lang, t } from "./i18n";

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

const row = (label: string, value: string) => (value ? `<tr><th>${label}</th><td>${escape(value)}</td></tr>` : "");

async function toSection(email: Email, attachments: Attachment[]) {
  const files = attachments
    .filter((item) => item.email_id === email.$id && !item.content_id)
    .map(({ filename }) => filename);
  const body = email.html_body
    ? await fillImages(email.html_body, attachments.filter((item) => item.email_id === email.$id))
    : `<pre>${escape(email.text_body || t.common.noBody)}</pre>`;
  return `<section><table>${row(t.common.from, email.from_address)}${row(t.common.to, email.to_addresses.join(", "))}${row(
    "Cc",
    email.cc_addresses.join(", ")
  )}${row(t.print.date, formatFullDate(email.date))}${row(t.print.attachments, joinList(files))}</table><div>${body}</div></section>`;
}

export async function printMails(emails: Email[]) {
  const attachments = await listAttachmentsFor(emails);
  const sections = await Promise.all(emails.map((email) => toSection(email, attachments)));
  const subject = emails[0].subject || t.common.noSubject;
  const frame = document.createElement("iframe");
  frame.title = t.print.frame;
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${escape(subject)}</title>
<style>body{font:13px/1.7 "Helvetica Neue",Arial,"Hiragino Sans","Noto Sans JP",sans-serif;color:#000;overflow-wrap:anywhere}h1{font-size:18px}section{border-top:1px solid #999;padding:12px 0 24px}table{margin-bottom:12px}section>table th{text-align:left;font-weight:normal;color:#555;padding-right:16px;white-space:nowrap;vertical-align:top}pre{font:inherit;white-space:pre-wrap;margin:0}img{max-width:100%;height:auto}img:not([src^="data:"]){display:none}</style>
</head><body><h1>${escape(subject)}</h1>${sections.join("")}</body></html>`;
  await new Promise((resolve) => {
    frame.onload = resolve;
    document.body.append(frame);
  });
  const view = frame.contentWindow!;
  view.addEventListener("afterprint", () => frame.remove());
  view.focus();
  view.print();
}
