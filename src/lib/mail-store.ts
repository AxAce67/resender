// The server can't read mail, so this browser searches it. All mail is kept in memory, and encrypted on the disk.
import { Query, type Models } from "appwrite";
import { useSyncExternalStore } from "react";
import { db } from "./appwrite";
import { isDemo } from "./demo-mode";
import { getPrivateKey } from "./keys";
import type { EmailSummary } from "./mail";
import { openSummary, openWords } from "./open-rows";
import { deletePacks, readPacks, writePack } from "./pack-storage";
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

function packWithRoom() {
  const counts = new Map<number, number>();
  for (const { pack } of mails.values()) counts.set(pack, (counts.get(pack) ?? 0) + 1);
  const last = Math.max(0, ...counts.keys());
  return (counts.get(last) ?? 0) < PER_PACK ? last : last + 1;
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
  const groups = Map.groupBy(mails.values(), ({ pack }) => pack);
  for (const pack of packs) {
    if (current !== session) return;
    await writePack(pack, groups.get(pack) ?? []).catch(() => undefined);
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

async function take(row: Row, pack: number): Promise<StoredMail> {
  const known = mails.get(row.$id);
  const opened = await openSummary(row);
  let words = known?.words ?? "";
  if ("sealed_words" in row || "text_body" in row) {
    const stored = await openWords(row);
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
    pack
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
      let pack = packWithRoom();
      let room = PER_PACK - [...mails.values()].filter((mail) => mail.pack === pack).length;
      const places = rows.map(({ $id }) => {
        const known = mails.get($id);
        if (known) return known.pack;
        if (!room) {
          pack += 1;
          room = PER_PACK;
        }
        room -= 1;
        return pack;
      });
      const taken = await Promise.all(rows.map((row, index) => take(row, places[index])));
      if (current !== session) return;
      for (const mail of taken) {
        mails.set(mail.$id, mail);
        markDirty(mail.pack);
      }
      const found = new Set(rows.map(({ $id }) => $id));
      forget(part.filter((id) => !found.has(id)));
      onProgress?.(part.length);
      report({});
    }
  }
}

function forget(ids: string[]) {
  for (const id of ids) {
    const mail = mails.get(id);
    if (!mail) continue;
    mails.delete(id);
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
  await update(
    changed.map(({ $id }) => $id),
    (count) => isFirst && report({ done: Math.min(status.done + count, rows.length) })
  );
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
      for (const { pack } of mails.values()) dirty.add(pack);
      if (dirty.size) markDirty([...dirty][0]);
      await new Promise<void>((resolve) => (releaseLock = resolve));
    })
    .catch(() => undefined);
}

export function startMailStore(userId: string) {
  if (ready && owner === userId) return ready;
  owner = userId;
  const current = session;
  ready = (async () => {
    if (!isDemo) {
      const packs = await readPacks<StoredMail[]>(userId).catch(() => new Map<number, StoredMail[]>());
      if (current !== session) return;
      for (const mail of [...packs.values()].flat()) mails.set(mail.$id, mail);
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
  await ready;
  await synchronize();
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
  await startMailStore(userId);
  await catchUp();
  return [...mails.values()];
}

export async function forgetMailStore() {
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
  if (!isDemo) await deletePacks().catch(() => undefined);
}
