// The server can't read mail, so this browser searches it. All mail is kept in memory, and encrypted on the disk.
import { Query, type Models } from "appwrite";
import { useSyncExternalStore } from "react";
import { db } from "./appwrite";
import { isDemo } from "./demo-mode";
import { getPrivateKey } from "./keys";
import type { EmailSummary } from "./mail";
import { openSearchRow } from "./open-rows";
import { readPacks, writePack } from "./pack-storage";
import { databaseId } from "./place";

export type StoredMail = Omit<EmailSummary, "$sequence" | "$tableId" | "$databaseId" | "$permissions"> & {
  cc_addresses: string[] | null;
  recipients: string | null;
  key_id: string | null;
  /** The body, ready to be compared. See toSearchable */
  words: string;
  pack: number;
};
type Row = EmailSummary & {
  cc_addresses: string[] | null;
  recipients: string | null;
  key_id: string | null;
  sealed_key: string | null;
  sealed_words?: string | null;
  text_body?: string | null;
  search_text?: string | null;
};

const columns = [
  "$id",
  "$createdAt",
  "$updatedAt",
  "thread_id",
  "from_address",
  "to_addresses",
  "cc_addresses",
  "recipients",
  "subject",
  "snippet",
  "folder",
  "is_read",
  "is_starred",
  "has_attachments",
  "date",
  "sorted_at",
  "snoozed_until",
  "scheduled_at",
  "labels",
  "mailboxes",
  "delivery",
  "sealed_key",
  "key_id",
  "sealed_head"
];
const wordColumns = ["sealed_words", "text_body", "search_text"];
const MAX_WORDS = 200_000;
const PER_PACK = 250;
const BATCH = 100;

export const toSearchable = (text: string) => text.normalize("NFKC").toLowerCase();

let mails = new Map<string, StoredMail>();
let owner = "";
/** Changes when someone logs out, so that work in progress stops */
let session = 0;
let ready: Promise<void> | null = null;
let waiting = new Set<string>();
let timer = 0;
let dirty = new Set<number>();
let saveTimer = 0;
let isWriter = false;
let releaseLock: (() => void) | null = null;

export type StoreStatus = { isReady: boolean; done: number; total: number; version: number };
let status: StoreStatus = { isReady: false, done: 0, total: 0, version: 0 };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function report(changes: Partial<StoreStatus>) {
  status = { ...status, ...changes, version: status.version + 1 };
  for (const listener of listeners) listener();
}
export const useMailStore = () => useSyncExternalStore(subscribe, () => status);
export const onStoreChange = subscribe;

// Allocate only after decryption, so overlapping updates agree on each mail's pack.
const members = new Map<number, Set<string>>();
let lastPack = 0;
function remember(mail: StoredMail) {
  const known = mails.get(mail.$id);
  if (known) mail.pack = known.pack;
  else if (mail.pack < 0) {
    if ((members.get(lastPack)?.size ?? 0) >= PER_PACK) lastPack++;
    mail.pack = lastPack;
  }
  lastPack = Math.max(lastPack, mail.pack);
  if (!members.has(mail.pack)) members.set(mail.pack, new Set());
  members.get(mail.pack)!.add(mail.$id);
  mails.set(mail.$id, mail);
}

function markDirty(pack: number) {
  dirty.add(pack);
  if (!isWriter || saveTimer) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    void savePacks();
  }, 2000);
}

async function savePacks() {
  const packs = dirty;
  const current = session;
  dirty = new Set();

  for (const pack of packs) {
    if (current !== session) return;
    const entries = Array.from(members.get(pack) ?? [], (id) => mails.get(id)!);
    await writePack(pack, entries).catch(() => undefined);
  }
}

async function fetchRows(ids: string[], withWords: boolean) {
  const { rows } = await db.listRows<Row>({
    databaseId,
    tableId: "emails",
    queries: [
      Query.equal("$id", ids),
      Query.equal("user_id", owner),
      Query.select(withWords ? [...columns, ...wordColumns] : columns),
      Query.limit(BATCH)
    ],
    total: false
  });
  return rows;
}

const canOpenNow = (mail: StoredMail) => Boolean(mail.isLocked && mail.key_id && getPrivateKey(mail.key_id));

async function take(row: Row): Promise<StoredMail> {
  const known = mails.get(row.$id);
  const withWords = "sealed_words" in row || "text_body" in row;
  const { opened, words: stored } = await openSearchRow(row, withWords);
  let words = known?.words ?? "";
  if (withWords) {
    const text = stored ? (stored.text ?? stored.search) : (row.text_body ?? row.search_text);
    words = toSearchable((text ?? "").slice(0, MAX_WORDS));
  }
  return {
    ...(Object.fromEntries(
      columns
        .filter((name) => name !== "sealed_key" && name !== "sealed_head")
        .map((name) => [name, opened[name as keyof Row] ?? null])
    ) as unknown as StoredMail),
    ...(opened.isLocked && { isLocked: true }),
    words,
    pack: -1
  };
}

/** Fetches some emails again, or for the first time */
async function update(ids: string[], onProgress?: (count: number) => void) {
  const current = session;
  const isKnown = (id: string) => mails.has(id) && !canOpenNow(mails.get(id)!);
  for (const [withWords, group] of [
    [false, ids.filter(isKnown)],
    [true, ids.filter((id) => !isKnown(id))]
  ] as const) {
    for (let i = 0; i < group.length; i += BATCH) {
      const part = group.slice(i, i + BATCH);
      const rows = await fetchRows(part, withWords);
      if (current !== session) return;
      const taken = await Promise.all(rows.map(take));
      if (current !== session) return;
      for (const mail of taken) {
        remember(mail);
        markDirty(mail.pack);
      }
      const found = new Set(rows.map(({ $id }) => $id));
      forget(part.filter((id) => !found.has(id)));
      if (onProgress) onProgress(part.length);
      else report({});
    }
  }
}

function forget(ids: string[]) {
  for (const id of ids) {
    const mail = mails.get(id);
    if (!mail) continue;
    mails.delete(id);
    members.get(mail.pack)?.delete(id);
    markDirty(mail.pack);
  }
}

/** Compares everything with the server, newest first */
async function synchronize() {
  const current = session;
  const rows: Models.Row[] = [];
  for (;;) {
    const page = await db.listRows({
      databaseId,
      tableId: "emails",
      queries: [
        Query.equal("user_id", owner),
        Query.select(["$id", "$updatedAt"]),
        Query.orderDesc("sorted_at"),
        Query.limit(5000),
        ...(rows.length ? [Query.cursorAfter(rows.at(-1)!.$id)] : [])
      ],
      total: false
    });
    if (current !== session) return;
    rows.push(...page.rows);
    if (page.rows.length < 5000) break;
  }
  const present = new Set(rows.map(({ $id }) => $id));
  const gone = [...mails.keys()].filter((id) => !present.has(id));
  forget(gone);
  const changed = rows.filter(({ $id, $updatedAt }) => {
    const known = mails.get($id);
    return !known || known.$updatedAt !== $updatedAt || canOpenNow(known);
  });
  const isFirst = !status.isReady;
  if (isFirst) report({ total: rows.length, done: rows.length - changed.length });
  let done = rows.length - changed.length;
  let lastReport = 0;
  await update(changed.map(({ $id }) => $id), (count) => {
    done += count;
    // Every report also re-runs any open search. Show the first batch immediately.
    const now = performance.now();
    if (!lastReport || now - lastReport >= 500) {
      lastReport = now;
      report(isFirst ? { done } : {});
    }
  });
  if (current !== session || !(isFirst || changed.length || gone.length)) return;
  report({ isReady: true, done: rows.length, total: rows.length });
}

/** Only one tab writes to the disk. The others keep their own copy in memory */
function becomeWriter() {
  const current = session;
  void navigator.locks
    ?.request("resender-mail", async () => {
      if (current !== session) return;
      isWriter = true;
      if (dirty.size) markDirty([...dirty][0]);
      await new Promise<void>((resolve) => (releaseLock = resolve));
    })
    .catch(() => undefined);
}

export function startMailStore(userId: string) {
  if (owner && owner !== userId) resetMailMemory();
  if (ready && owner === userId) return ready;
  owner = userId;
  const current = session;
  ready = (async () => {
    if (!isDemo) {
      const packs = await readPacks<StoredMail[]>(userId).catch(() => new Map<number, StoredMail[]>());
      if (current !== session) return;
      for (const group of packs.values()) for (const mail of group) remember(mail);
    }
    if (mails.size) report({});
    await synchronize();
    if (!isDemo && current === session) becomeWriter();
  })();
  ready.catch(() => {
    if (current === session) ready = null;
  });
  return ready;
}

/** Something changed on the server */
export function noteChange(id: string) {
  if (!ready) return;
  waiting.add(id);
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const ids = [...waiting];
    waiting = new Set();
    void update(ids).catch(() => undefined);
  }, 200);
}

/** After a pause, such as sleep, changes may have been missed */
export async function catchUp() {
  if (!ready) return;
  const current = session;
  await ready;
  if (current === session) await synchronize();
}

/** Shows a change that the server has accepted without waiting to hear it back */
export function changeStored(ids: string[], change: (mail: StoredMail) => Partial<StoredMail>) {
  for (const id of ids) {
    const mail = mails.get(id);
    if (!mail) continue;
    mails.set(id, { ...mail, ...change(mail) });
    markDirty(mail.pack);
  }
}

export function removeStored(isGone: (mail: StoredMail) => boolean) {
  forget([...mails.values()].filter(isGone).map(({ $id }) => $id));
}

/** What is here so far. While a new browser is still fetching mail, that is the newest part */
export async function readStored() {
  if (isDemo) {
    await startMailStore(owner);
    await synchronize();
  }
  return [...mails.values()];
}

/** Waits until all mail is here */
export async function readAllStored(userId: string) {
  const wasReady = ready && owner === userId && status.isReady;
  const started = startMailStore(userId);
  const current = session;
  await started;
  if (current === session && wasReady) await catchUp();
  return current === session ? [...mails.values()] : [];
}

export function resetMailMemory() {
  owner = "";
  members.clear();
  lastPack = 0;
  session += 1;
  window.clearTimeout(timer);
  window.clearTimeout(saveTimer);
  timer = saveTimer = 0;
  mails = new Map();
  waiting = new Set();
  dirty = new Set();
  ready = null;
  isWriter = false;
  releaseLock?.();
  releaseLock = null;
  report({ isReady: false, done: 0, total: 0 });
}
