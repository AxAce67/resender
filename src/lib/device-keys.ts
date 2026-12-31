/** Keeps private keys in this browser, encrypted with a key that scripts can use but not read */
export type StoredKey = { id: string; publicKey: string; isCurrent: boolean; privateKey: string };
type Row = { userId: string; key: CryptoKey; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

const TABLE = "keys";
const { subtle } = crypto;
let generation = 0;

export function cancelKeyWrites() {
  generation++;
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("resender-keys", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: "userId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(TABLE, mode);
      const request = action(transaction.objectStore(TABLE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** Without storage, as in some private windows, the password is asked for again after a reload */
export async function saveDeviceKeys(userId: string, keys: StoredKey[]) {
  const current = generation;
  const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(keys)));
  await run("readwrite", (store) => {
    if (current !== generation) throw new Error("Session ended");
    return store.put({ userId, key, iv, data } satisfies Row);
  }).catch(() => undefined);
}

export async function readDeviceKeys(userId: string): Promise<StoredKey[]> {
  try {
    const row = await run<Row | undefined>("readonly", (store) => store.get(userId));
    if (!row) return [];
    const bytes = await subtle.decrypt({ name: "AES-GCM", iv: row.iv }, row.key, row.data);
    return JSON.parse(new TextDecoder().decode(bytes)) as StoredKey[];
  } catch {
    return [];
  }
}

export const forgetDeviceKeys = () => run("readwrite", (store) => store.clear()).catch(() => undefined);
