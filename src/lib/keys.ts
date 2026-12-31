import { useSyncExternalStore } from "react";
import {
  createKeyPair,
  createRecoveryCode,
  importPrivateKey,
  lockPrivateKey,
  openRow,
  readPassword,
  readRecoveryCode,
  rowContext,
  SealError,
  sealRow,
  unlockPrivateKey
} from "../../functions/src/seal";
import { account, callApi, isAppwriteError, UserError } from "./appwrite";
import { isDemo } from "./demo-mode";
import { catchUp, resetMailMemory } from "./mail-store";
import { deletePacks } from "./pack-storage";
import { getOwner, setOwner } from "./open-rows";
import { cancelKeyWrites, forgetDeviceKeys, readDeviceKeys, saveDeviceKeys, type StoredKey } from "./device-keys";
import { t } from "./i18n";

type ServerKey = {
  id: string;
  publicKey: string;
  byPassword: string;
  /** null: no recovery key has been made */
  byRecovery: string | null;
  byNext: string | null;
  isCurrent: boolean;
};
type Password = Awaited<ReturnType<typeof readPassword>>;

/**
 * new: there is no key yet. password: the password is needed to open the key.
 * recovery: the password was changed without the key, so the recovery key is needed. lost: the same, but there is none
 */
export type KeyStatus = "opening" | "new" | "signInAgain" | "password" | "recovery" | "lost" | "ready";

let status: KeyStatus = "opening";
let ring = new Map<string, CryptoKey>();
let current: { id: string; publicKey: string } | null = null;
/** From logging in until the key is open */
let typed: Password | null = null;
const listeners = new Set<() => void>();

function setStatus(next: KeyStatus) {
  status = next;
  for (const listener of listeners) listener();
}

export const useKeyStatus = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status
  );

const fetchKeys = async () => (await callApi<{ keys: ServerKey[] }>("GET", "/keys")).keys;

/** Turns the wrong key into null, and leaves other failures alone */
const orNull = <T>(work: Promise<T>) =>
  work.catch((error: unknown) => {
    if (error instanceof SealError) return null;
    throw error;
  });

/** Everything this browser can open, starting from what it already holds */
async function followChain(userId: string, rows: ServerKey[], held: Map<string, string>) {
  for (let isGrowing = true; isGrowing;) {
    isGrowing = false;
    for (const row of rows) {
      if (held.has(row.id) || !row.byNext) continue;
      const { by, ...sealed } = JSON.parse(row.byNext) as { by: string };
      const next = held.get(by);
      if (!next) continue;
      const open = await openRow(await importPrivateKey(next), rowContext("keys", userId, row.id), sealed);
      held.set(row.id, await open<string>("private"));
      isGrowing = true;
    }
  }
}

/** Lets the current key open the older ones, so that other browsers get them too */
async function extendChain(userId: string, rows: ServerKey[], held: Map<string, string>) {
  const now = rows.find(({ isCurrent }) => isCurrent);
  if (!now) return;
  for (const { id, byNext } of rows) {
    const privateKey = held.get(id);
    if (id === now.id || byNext || !privateKey) continue;
    const sealed = await sealRow(now.publicKey, rowContext("keys", userId, id), { private: privateKey });
    await callApi("POST", "/keys/chain", { id, byNext: JSON.stringify({ by: now.id, ...sealed }) });
  }
}

async function activate(userId: string, keys: StoredKey[]) {
  const opened = await Promise.all(
    keys.map(async ({ id, privateKey }) => [id, await importPrivateKey(privateKey)] as const)
  );
  if (getOwner() !== userId) return;
  ring = new Map(opened);
  current = keys.find(({ isCurrent }) => isCurrent) ?? null;
  typed = null;
  checked.clear();
  setStatus("ready");
  // Mail that was closed until now becomes searchable
  void catchUp().catch(() => undefined);
}

async function finish(userId: string, rows: ServerKey[], held: Map<string, string>) {
  await followChain(userId, rows, held);
  await extendChain(userId, rows, held);
  const keys = rows.flatMap(({ id, publicKey, isCurrent }) => {
    const privateKey = held.get(id);
    return privateKey ? [{ id, publicKey, isCurrent, privateKey }] : [];
  });
  if (getOwner() !== userId) return;
  await saveDeviceKeys(userId, keys);
  await activate(userId, keys);
}

const readHeld = async (userId: string) =>
  new Map((await readDeviceKeys(userId)).map(({ id, privateKey }) => [id, privateKey]));

export async function openKeys(userId: string) {
  setOwner(userId);
  if (isDemo) {
    const { publicKey, privateKey } = await createKeyPair();
    return activate(userId, [{ id: "demo", publicKey, privateKey, isCurrent: true }]);
  }
  const stored = await readDeviceKeys(userId);
  if (getOwner() !== userId) return;
  if (!typed && stored.some(({ isCurrent }) => isCurrent)) return activate(userId, stored);

  const rows = await fetchKeys();
  const now = rows.find(({ isCurrent }) => isCurrent);
  if (getOwner() !== userId) return;
  if (!now) return setStatus(typed ? "new" : "signInAgain");
  if (!typed) return setStatus("password");
  const held = new Map(stored.map(({ id, privateKey }) => [id, privateKey]));
  const byPassword = await orNull(unlockPrivateKey(typed.key, now.byPassword, now.id));
  if (byPassword) held.set(now.id, byPassword);
  const privateKey = held.get(now.id);
  if (getOwner() !== userId) return;
  if (!privateKey) return setStatus(now.byRecovery ? "recovery" : "lost");
  if (!byPassword) await relock(now.id, privateKey, typed);
  await finish(userId, rows, held);
}

const relock = async (id: string, privateKey: string, { key, login }: Password) =>
  callApi("POST", "/keys/relock", { id, byPassword: await lockPrivateKey(key, privateKey, id), password: login });

/** Changes the password without email. Logs out every other browser, and keeps this one */
export async function changePassword(user: { id: string; email: string }, old: string, password: string) {
  const now = (await fetchKeys()).find(({ isCurrent }) => isCurrent);
  const privateKey = now && (await readHeld(user.id)).get(now.id);
  if (!privateKey) throw new UserError(t.keys.signInAgainText);
  const [before, after] = [await readPassword(old, user.email), await readPassword(password, user.email)];
  try {
    await account.updatePassword({ password: after.login, oldPassword: before.login });
  } catch (error) {
    if (isAppwriteError(error, "user_invalid_credentials")) throw new UserError(t.keys.wrongPassword);
    throw error;
  }
  for (let left = 3; ; left -= 1) {
    try {
      return await relock(now.id, privateKey, after);
    } catch {
      // This browser still holds the key, so logging in here with the new password repairs it
      if (left === 1) throw new UserError(t.changePassword.unfinished);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}

/** Returns the value to log in with. The password itself never leaves the browser */
export async function takePassword(password: string, email: string) {
  const result = await readPassword(password, email);
  typed = result;
  return result.login;
}

export async function enterPassword(userId: string, email: string, password: string) {
  const now = (await fetchKeys()).find(({ isCurrent }) => isCurrent);
  const result = await readPassword(password, email);
  if (now && !(await orNull(unlockPrivateKey(result.key, now.byPassword, now.id)))) {
    throw new UserError(t.keys.wrongPassword);
  }
  typed = result;
  await openKeys(userId);
}

async function openByRecovery(row: ServerKey, code: string) {
  const key = await readRecoveryCode(code);
  if (!key) throw new UserError(t.keys.badCode);
  const privateKey = row.byRecovery && (await orNull(unlockPrivateKey(key, row.byRecovery, row.id)));
  if (!privateKey) throw new UserError(t.keys.wrongCode);
  return privateKey;
}

export async function recover(userId: string, code: string) {
  const rows = await fetchKeys();
  const now = rows.find(({ isCurrent }) => isCurrent);
  if (!now || !typed) return openKeys(userId);
  const privateKey = await openByRecovery(now, code);
  await relock(now.id, privateKey, typed);
  await finish(userId, rows, new Map([[now.id, privateKey]]));
}

export type NewKey = { code: string; save: (hasCode: boolean) => Promise<void> };

/** Nothing is stored until save, which leaves the recovery key out if the person didn't keep it */
export async function prepareKey(userId: string): Promise<NewKey> {
  const code = createRecoveryCode();
  const id = crypto.randomUUID();
  const { publicKey, privateKey } = await createKeyPair();
  const recoveryKey = (await readRecoveryCode(code))!;
  return {
    code,
    save: async (hasCode) => {
      if (!typed) return openKeys(userId);
      const replaces = (await fetchKeys()).find(({ isCurrent }) => isCurrent)?.id ?? null;
      await callApi("PUT", "/keys", {
        id,
        publicKey,
        byPassword: await lockPrivateKey(typed.key, privateKey, id),
        byRecovery: hasCode ? await lockPrivateKey(recoveryKey, privateKey, id) : null,
        replaces: replaces === id ? null : replaces,
        password: typed.login
      });
      await finish(userId, await fetchKeys(), (await readHeld(userId)).set(id, privateKey));
    }
  };
}

export async function replaceRecoveryKey(email: string, password: string) {
  const now = (await fetchKeys()).find(({ isCurrent }) => isCurrent);
  const { key, login } = await readPassword(password, email);
  const privateKey = now && (await orNull(unlockPrivateKey(key, now.byPassword, now.id)));
  if (!privateKey) throw new UserError(t.keys.wrongPassword);
  const code = createRecoveryCode();
  const byRecovery = await lockPrivateKey((await readRecoveryCode(code))!, privateKey, now.id);
  await callApi("POST", "/keys/relock", { id: now.id, byRecovery, password: login });
  return code;
}

/** hasOld: there is mail that stays closed until an earlier recovery key is entered */
export async function readRecoveryState() {
  const rows = await fetchKeys();
  return {
    hasCode: rows.some(({ isCurrent, byRecovery }) => isCurrent && byRecovery),
    hasOld: rows.some(({ id, byRecovery }) => !ring.has(id) && byRecovery)
  };
}

export async function openOldKey(userId: string, code: string) {
  const rows = await fetchKeys();
  let found: { row: ServerKey; privateKey: string } | null = null;
  let problem: unknown = null;
  for (const row of rows.filter(({ id, byRecovery }) => !ring.has(id) && byRecovery)) {
    try {
      found = { row, privateKey: await openByRecovery(row, code) };
      break;
    } catch (error) {
      problem = error;
    }
  }
  if (!found) throw problem ?? new UserError(t.keys.wrongCode);
  await finish(userId, rows, (await readHeld(userId)).set(found.row.id, found.privateKey));
}

const checked = new Set<string | null>();

/** A key that isn't here may belong to a pair made in another browser. "null": the server refused the current one */
export function checkUnknownKey(userId: string, id: string | null) {
  if (checked.has(id)) return;
  checked.add(id);
  void (async () => {
    const rows = await fetchKeys();
    const now = rows.find(({ isCurrent }) => isCurrent);
    if (getOwner() !== userId) return;
    if (now && !ring.has(now.id)) return setStatus("password");
    const row = rows.find((key) => key.id === id);
    if (row?.byNext) await finish(userId, rows, await readHeld(userId));
  })().catch(() => checked.delete(id));
}

export const SIGNED_OUT = "resender.signedOut";

export function clearSessionMemory() {
  cancelKeyWrites();
  checked.clear();
  ring = new Map();
  current = null;
  typed = null;
  setStatus("opening");
  setOwner("");
  resetMailMemory();
}

/** Only the tab ending the session removes shared storage. */
export async function forgetKeys() {
  clearSessionMemory();
  if (isDemo) return;
  try {
    localStorage.setItem(SIGNED_OUT, crypto.randomUUID());
  } catch {
    // Storage may be disabled. Still clear this tab and the local databases.
  }
  await Promise.all([forgetDeviceKeys(), deletePacks().catch(() => undefined)]);
}

export const getCurrentKey = () => {
  if (!current) throw new Error("The key is not open");
  return current;
};
export const getPrivateKey = (id: string) => ring.get(id) ?? null;
