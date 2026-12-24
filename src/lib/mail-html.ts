import { loadImage } from "./files";
import { listAttachments, type Attachment, type Email } from "./mail";

const CID = /\bcid:([^"'\s>)]+)/gi;
const hasImages = (email: Email) => Boolean(email.html_body && /\bcid:/i.test(email.html_body));

export const hasFiles = (email: Email) => email.has_attachments || hasImages(email);

export async function listAttachmentsFor(emails: Email[]) {
  const ids = emails.filter(hasFiles).map(({ $id }) => $id);
  return ids.length ? listAttachments(ids) : [];
}

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export async function fillImages(html: string, attachments: Attachment[]) {
  const ids = new Set([...html.matchAll(CID)].map(([, id]) => id));
  const found = await Promise.all(
    [...ids].map(async (id) => {
      const fileId = attachments.find((item) => item.content_id?.replace(/^<|>$/g, "") === decode(id))?.file_id;
      return [id, fileId ? await loadImage(fileId).catch(() => null) : null] as const;
    })
  );
  const images = new Map(found);
  return html.replace(CID, (whole, id: string) => images.get(id) ?? whole);
}

export const visibleAttachments = (email: Email, attachments: Attachment[]) =>
  attachments.filter((item) => !(email.html_body && item.content_id && item.mime_type.startsWith("image/")));
