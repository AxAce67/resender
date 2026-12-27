// What the server and the browser both do to mail before it is stored. Uses nothing that only one of them has.
import { rowContext, sealRow } from "./seal.js";

const MAX_SEARCH = 100_000;

export function htmlToText(html) {
  const entities = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name) => entities[name]);
}

export const makeSnippet = (text, html) =>
  Array.from((text || htmlToText(html ?? "")).replace(/\s+/g, " ").trim())
    .slice(0, 200)
    .join("");

/** Words to search in an email that has no plain text */
export const searchTextOf = (text, html) =>
  text || !html ? null : htmlToText(html).replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH);

async function seal(key, table, userId, rowId, parts) {
  const columns = await sealRow(key.publicKey, rowContext(table, userId, rowId), parts);
  return { ...columns, key_id: key.id };
}

export const sizeOf = (columns) =>
  Object.entries(columns).reduce((sum, [name, value]) => sum + (name.startsWith("sealed_") ? value.length : 0), 0);

export const sealEmail = (key, userId, rowId, { subject, text, html }) =>
  seal(key, "emails", userId, rowId, {
    head: { subject, snippet: makeSnippet(text, html) },
    words: { text: text || null, search: searchTextOf(text, html) },
    ...(html && { body: html })
  });

/** "fileKey" opens the stored file. Without one, the file is stored as it is */
export const sealFileInfo = (key, userId, rowId, { filename, type, contentId, fileKey }) =>
  seal(key, "attachments", userId, rowId, { head: { filename, type, contentId, fileKey } });

/** For drafts and templates */
export const sealContent = (key, table, userId, rowId, content) => seal(key, table, userId, rowId, { body: content });

/** The same as stableId on the server */
export async function makeStableId(...parts) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 36);
}
