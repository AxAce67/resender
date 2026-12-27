type Key = { id: string; publicKey: string };
type Columns = { sealed_key: string; key_id: string };

export function htmlToText(html: string): string;
export function makeSnippet(text: string | null | undefined, html: string | null | undefined): string;
export function searchTextOf(text: string | null, html: string | null): string | null;
export function sealEmail(
  key: Key,
  userId: string,
  rowId: string,
  mail: { subject: string; text: string; html: string }
): Promise<Columns & { sealed_head: string; sealed_words: string; sealed_body?: string }>;
export function sealFileInfo(
  key: Key,
  userId: string,
  rowId: string,
  file: { filename: string; type: string; contentId: string | null; fileKey: string | null }
): Promise<Columns & { sealed_head: string }>;
export function sealContent(
  key: Key,
  table: "drafts" | "templates",
  userId: string,
  rowId: string,
  content: unknown
): Promise<Columns & { sealed_body: string }>;
export function makeStableId(...parts: unknown[]): Promise<string>;
