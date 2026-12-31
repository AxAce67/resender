// Moves mail in from a file and out to one. It keeps running while the user looks at other pages.
import { AppwriteException, Query } from "appwrite";
import { callApi, db, UserError } from "./appwrite";
import { makeStableId, sealEmail, sealFileInfo } from "../../functions/src/parts";
import { fileInfo, loadFile, saveBlob } from "./files";
import { getCurrentKey } from "./keys";
import { openEmail } from "./open-rows";
import { t } from "./i18n";
import { labelColors, listLabels, saveLabel } from "./labels";
import { listAttachments, pendingSchedule, uploadAttachment, type Email } from "./mail";
import { readMbox, toMbox, unescapeFrom } from "./mbox";
import { parseMail, toBinary, writeMail, type ParsedMail } from "./mime";
import { parseAddress } from "./format";
import { getTransfer, startTransfer, updateTransfer } from "./transfer-state";
import { databaseId } from "./place";

/** Waits and repeats when the server is busy or the connection drops. Everything passed here is safe to repeat */
async function patiently<T>(signal: AbortSignal, request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const result = await request();
      signal.throwIfAborted();
      return result;
    } catch (error) {
      signal.throwIfAborted();
      const isBusy =
        error instanceof UserError
          ? error.cause === 429
          : error instanceof AppwriteException
            ? error.code === 429 || error.code === 0 || error.code >= 500
            : error instanceof TypeError;
      if (!isBusy || attempt === 6) throw error;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 2000 * 2 ** Math.min(attempt, 4));
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
    }
  }
}

const MAX_FILE = 25 * 1024 * 1024;
const MAX_BODY = 2_000_000;
const BATCH_EMAILS = 20;
const BATCH_CHARS = 1_500_000;

// What Gmail calls its own labels, in English and Japanese
const folders = new Map(
  Object.entries({
    archived: "archive",
    アーカイブ済み: "archive",
    inbox: "inbox",
    受信トレイ: "inbox",
    sent: "sent",
    送信済み: "sent",
    送信済みメール: "sent",
    trash: "trash",
    ゴミ箱: "trash",
    spam: "spam",
    迷惑メール: "spam"
  })
);
const isDraft = (name: string) => /^(drafts?|下書き)$/i.test(name);
const isUnread = (name: string) => /^(unread|未読)$/i.test(name);
const isStarred = (name: string) => /^(starred|スター付き)$/i.test(name);
const isOther = (name: string) =>
  /^(opened|開封済み|important|重要|chats?|チャット|snoozed|スヌーズ中|scheduled)$/i.test(
    name
  ) || /^(category |カテゴリ)/i.test(name);

/** Only a file from Gmail or from here says where an email was */
function sortMail(names: string[], from: string, domains: string[]) {
  const found = names.map((name) => folders.get(name.toLowerCase()));
  const isOwn = domains.includes(parseAddress(from).address.split("@")[1]?.toLowerCase());
  return {
    folder: ["trash", "spam", "sent", "inbox", "archive"].find((name) => found.includes(name)) ?? (isOwn ? "sent" : "archive"),
    isRead: !names.some(isUnread),
    isStarred: names.some(isStarred),
    labels: names.filter(
      (name) => !folders.has(name.toLowerCase()) && !isUnread(name) && !isStarred(name) && !isOther(name)
    )
  };
}

async function createLabelFinder(userId: string) {
  const labels = await listLabels(userId);
  const ids = new Map(labels.map(({ $id, name }) => [name.toLowerCase(), $id as string | null]));
  return async (signal: AbortSignal, name: string) => {
    const short = name.trim().slice(0, 40);
    const key = short.toLowerCase();
    if (!ids.has(key)) {
      const color = labelColors[ids.size % labelColors.length][0];
      // Without room for another label, the email is still worth having
      const made = await patiently(signal, () => saveLabel({ name: short, color })).catch(() => null);
      ids.set(key, made?.id ?? null);
    }
    return ids.get(key) ?? null;
  };
}

const usableId = (value: string) => /^<[^<>\s]{1,996}>$/.test(value);

/** Finds what is already here, so that its attachments aren't uploaded for nothing */
async function findKnown(userId: string, mails: ParsedMail[]) {
  const ids = [...new Set(mails.map(({ messageId }) => messageId).filter(usableId))];
  if (!ids.length) return new Set<string>();
  const { rows } = await db.listRows<Email>({
    databaseId,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("message_id", ids),
      Query.select(["$id", "message_id"]),
      Query.limit(500)
    ],
    total: false
  });
  return new Set(rows.map(({ message_id }) => message_id));
}

/** Keeps a body that is too long to show as a file */
function limitBody(mail: ParsedMail) {
  for (const [key, extension] of [
    ["html", "html"],
    ["text", "txt"]
  ] as const) {
    if (mail[key].length <= MAX_BODY) continue;
    const data = new TextEncoder().encode(mail[key]);
    mail.files.push({ filename: `message.${extension}`, type: "application/octet-stream", contentId: null, data });
    mail[key] = key === "text" ? mail.text.slice(0, 100_000) : "";
  }
}

type UploadedFile = { fileId: string | null; filename: string; type: string; contentId: string | null; size: number };

/** The server gets only what it needs to sort the email */
async function sealMail(
  userId: string,
  { subject, text, html, ...rest }: Omit<ParsedMail, "gmailLabels" | "files">,
  files: UploadedFile[]
) {
  const key = getCurrentKey();
  const { messageId, from, to, date } = rest;
  // The server gives the email the same ID, which is part of the encryption
  const isUsable = usableId(messageId);
  const digest = await makeStableId(from, to, subject, date, text.slice(0, 1000));
  const rowId = await makeStableId(userId, "imported", isUsable ? messageId : digest);
  return {
    ...rest,
    digest,
    ...(await sealEmail(key, userId, rowId, { subject: subject.slice(0, 16_000), text, html })),
    hasFile: files.some(({ contentId }) => !contentId),
    files: await Promise.all(
      files.map(async ({ fileId, size, filename, type, contentId }, index) => ({
        fileId,
        size,
        ...(await sealFileInfo(key, userId, await makeStableId(rowId, index), {
          filename: filename.slice(0, 200) || "attachment",
          type: type || "application/octet-stream",
          contentId,
          fileKey: fileId && fileInfo(fileId).key
        }))
      }))
    )
  };
}

async function* readFiles(files: File[]) {
  const total = files.reduce((sum, { size }) => sum + size, 0) || 1;
  let before = 0;
  for (const file of files) {
    let isMbox = false;
    if (!/\.eml$/i.test(file.name)) {
      for await (const { bytes, read } of readMbox(file)) {
        isMbox = true;
        yield { raw: bytes && unescapeFrom(toBinary(bytes)), progress: (before + read) / total };
      }
    }
    before += file.size;
    if (isMbox) continue;
    const head = toBinary(new Uint8Array(await file.slice(0, 20_000).arrayBuffer()));
    const isMail = file.size < 80 * 1024 * 1024 && /^(from|date|subject|received|message-id)[ \t]*:/im.test(head);
    yield { raw: isMail ? toBinary(new Uint8Array(await file.arrayBuffer())) : null, progress: before / total };
  }
}

export const importMail = (userId: string, domains: string[], files: File[], onDone: () => void) =>
  startTransfer("import", async (signal) => {
    const findLabel = await createLabelFinder(userId);
    let batch: ParsedMail[] = [];
    let chars = 0;

    async function save(progress: number) {
      const known = await patiently(signal, () => findKnown(userId, batch));
      const fresh = batch.filter(({ messageId }) => {
        if (!usableId(messageId)) return true;
        if (known.has(messageId)) return false;
        known.add(messageId);
        return true;
      });
      const emails: unknown[] = [];
      for (const { gmailLabels, files: attached, ...mail } of fresh) {
        const files: UploadedFile[] = [];
        for (const { filename, type, contentId, data } of attached) {
          const file = new File([data], filename, { type });
          const canStore = file.size > 0 && file.size <= MAX_FILE;
          const fileId = canStore ? await patiently(signal, () => uploadAttachment(file)) : null;
          files.push({ fileId, filename, type, contentId, size: file.size });
        }
        const { labels, ...place } = sortMail(gmailLabels ?? [], mail.from, domains);
        const labelIds = [];
        for (const name of labels) labelIds.push(await findLabel(signal, name));
        emails.push({ ...(await sealMail(userId, mail, files)), ...place, labels: labelIds.filter(Boolean) });
      }
      const { added } = emails.length
        ? await patiently(signal, () => callApi<{ added: boolean[] }>("POST", "/emails/import", { emails }))
        : { added: [] };
      const count = added.filter(Boolean).length;
      updateTransfer({
        progress,
        done: getTransfer().done + count,
        skipped: getTransfer().skipped + batch.length - count
      });
      batch = [];
      chars = 0;
    }

    try {
      for await (const { raw, progress } of readFiles(files)) {
        signal.throwIfAborted();
        if (raw === null) {
          updateTransfer({ failed: getTransfer().failed + 1, progress });
          continue;
        }
        const mail = parseMail(raw);
        if (mail.gmailLabels?.some(isDraft)) {
          updateTransfer({ skipped: getTransfer().skipped + 1 });
          continue;
        }
        limitBody(mail);
        batch.push(mail);
        chars += raw.length;
        if (batch.length >= BATCH_EMAILS || chars >= BATCH_CHARS) await save(progress);
      }
      if (batch.length) await save(1);
    } finally {
      onDone();
    }
  });

const placeOf: Record<string, string> = { inbox: "Inbox", sent: "Sent", archive: "Archived", snoozed: "Inbox" };

export const exportMail = (userId: string) =>
  startTransfer("export", async (signal) => {
    const labels = new Map((await listLabels(userId)).map(({ $id, name }) => [$id, name]));
    const written: Blob[] = [];
    let cursor: string | null = null;
    let seen = 0;
    for (;;) {
      const after: string[] = cursor ? [Query.cursorAfter(cursor)] : [];
      const { rows, total } = await patiently(signal, () =>
        db.listRows<Email>({
          databaseId,
          tableId: "emails",
          queries: [Query.equal("user_id", userId), Query.orderAsc("$id"), Query.limit(25), ...after]
        })
      );
      const eligible = rows.filter((mail) => placeOf[mail.folder] && !pendingSchedule(mail));
      const mails = (await Promise.all(eligible.map(openEmail))).filter((mail) => !mail.isLocked);
      signal.throwIfAborted();
      updateTransfer({ skipped: getTransfer().skipped + eligible.length - mails.length });
      const attachments = mails.length
        ? await patiently(signal, () => listAttachments(mails.map(({ $id }) => $id)))
        : [];
      for (const mail of mails) {
        const files = [];
        for (const file of attachments.filter(({ email_id }) => email_id === mail.$id)) {
          if (!file.file_id) {
            updateTransfer({ failed: getTransfer().failed + 1 });
            continue;
          }
          try {
            const blob = await patiently(signal, () => loadFile(file.file_id!));
            const data = new Uint8Array(await blob.arrayBuffer());
            signal.throwIfAborted();
            files.push({ filename: file.filename, type: file.mime_type, contentId: file.content_id, data });
          } catch (error) {
            if (!(error instanceof UserError)) throw error;
            updateTransfer({ failed: getTransfer().failed + 1 });
          }
        }
        const raw = writeMail({
          messageId: mail.message_id ?? `<${mail.$id}@resender.invalid>`,
          inReplyTo: mail.in_reply_to ?? "",
          references: mail.references ?? [],
          from: mail.from_address,
          to: mail.to_addresses ?? [],
          cc: mail.cc_addresses ?? [],
          bcc: mail.bcc_addresses ?? [],
          replyTo: mail.reply_to ?? [],
          subject: mail.subject ?? "",
          date: mail.date,
          gmailLabels: [
            placeOf[mail.folder],
            mail.is_read ? "Opened" : "Unread",
            ...(mail.is_starred ? ["Starred"] : []),
            ...(mail.labels ?? []).flatMap((id) => labels.get(id) ?? [])
          ],
          text: mail.text_body ?? "",
          html: mail.html_body ?? "",
          files
        });
        // A blob can be kept on the disk, unlike a string
        written.push(new Blob([toMbox(raw, mail.date)]));
        updateTransfer({ done: written.length });
      }
      seen += rows.length;
      updateTransfer({ progress: seen / Math.max(total, seen, 1) });
      if (rows.length < 25) break;
      cursor = rows.at(-1)!.$id;
    }
    signal.throwIfAborted();
    if (!written.length) throw new UserError(t.transfer.nothing);
    const day = new Date().toLocaleDateString("sv");
    saveBlob(new Blob(written, { type: "application/mbox" }), `resender-${day}.mbox`);
  });
