// Opens what is stored encrypted. Rows from before encryption, and the sample inbox, pass through as they are
import { openRow, rowContext } from "../../functions/src/seal";
import { sealContent } from "../../functions/src/parts";
import { callApi, UserError } from "./appwrite";
import { rememberFile } from "./files";
import { t } from "./i18n";
import { checkUnknownKey, getCurrentKey, getPrivateKey } from "./keys";
import type { Attachment, Email, EmailSummary } from "./mail";

type Sealed = {
  $id: string;
  user_id?: string;
  sealed_key?: string | null;
  key_id?: string | null;
  sealed_head?: string | null;
  sealed_words?: string | null;
  sealed_body?: string | null;
};
type Head = { subject: string; snippet: string };
export type Words = { text: string | null; search: string | null };

let owner = "";
/** Rows are bound to their owner, whose ID is not in every row that is fetched */
export const setOwner = (userId: string) => (owner = userId);
export const getOwner = () => owner;

/** null: the row is not encrypted. "locked": this browser doesn't have its key */
async function open(table: string, row: Sealed) {
  if (!row.sealed_key || !row.key_id) return null;
  const key = getPrivateKey(row.key_id);
  if (!key) {
    checkUnknownKey(owner, row.key_id);
    return "locked";
  }
  return openRow(key, rowContext(table, owner, row.$id), row);
}

const lockedHead = () => ({ subject: t.keys.lockedSubject, snippet: t.keys.lockedText, isLocked: true });

export async function openSummary<T extends EmailSummary>(row: T): Promise<T> {
  const read = await open("emails", row);
  if (!read) return row;
  if (read === "locked") return { ...row, ...lockedHead() };
  return { ...row, ...(await read<Head>("head")) };
}

export async function openEmail(row: Email): Promise<Email> {
  const sealed = row as Email & Sealed;
  const read = await open("emails", sealed);
  if (!read) return row;
  if (read === "locked") {
    return { ...row, ...lockedHead(), text_body: t.keys.lockedText, html_body: null, has_attachments: false };
  }
  const [head, words, html] = await Promise.all([
    read<Head>("head"),
    read<Words>("words"),
    sealed.sealed_body ? read<string>("body") : null
  ]);
  return { ...row, ...head, text_body: words.text, html_body: html };
}

/** Open the row key once for both parts of the local search index. */
export async function openSearchRow<T extends EmailSummary & Sealed>(row: T, withWords: boolean) {
  const read = await open("emails", row);
  if (!read) return { opened: row, words: null };
  if (read === "locked") return { opened: { ...row, ...lockedHead() }, words: null };
  const [head, words] = await Promise.all([read<Head>("head"), withWords ? read<Words>("words") : null]);
  return { opened: { ...row, ...head }, words };
}

export async function openAttachment(row: Attachment): Promise<Attachment> {
  const read = await open("attachments", row);
  if (!read) return row;
  if (read === "locked") return { ...row, filename: t.keys.lockedFile, file_id: null };
  const { filename, type, contentId, fileKey } = await read<{
    filename: string;
    type: string;
    contentId: string | null;
    fileKey: string | null;
  }>("head");
  if (row.file_id) rememberFile(row.file_id, { key: fileKey, type });
  return { ...row, filename, mime_type: type, content_id: contentId };
}

/** Returns null for a row that is not encrypted */
export async function openContent<T>(table: "drafts" | "templates", row: Sealed): Promise<T | "locked" | null> {
  const read = await open(table, row);
  return read && read !== "locked" ? read<T>("body") : read;
}

/** Encrypts a draft or a template and saves it. "files" are the IDs of the files it uses */
export async function saveContent(table: "drafts" | "templates", id: string, content: unknown, files: string[]) {
  const send = async () =>
    callApi("PUT", `/${table}`, { id, files, ...(await sealContent(getCurrentKey(), table, owner, id, content)) });
  return send().catch((error: unknown) => {
    // Another browser made a new key. Ask for the password here
    if (error instanceof UserError && error.cause === 409) checkUnknownKey(owner, null);
    throw error;
  });
}
