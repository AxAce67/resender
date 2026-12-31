/** Keeps the search data between visits, encrypted with a key that stays in this browser. Everything here may fail harmlessly */
type Meta = { id: "owner"; userId: string; key: CryptoKey };
type Pack = { id: number; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

const NAME = "resender-mail";
const { subtle } = crypto;

let database: Promise<IDBDatabase> | null = null;
let key: CryptoKey | null = null;
let generation = 0;

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("meta", { keyPath: "id" });
      request.result.createObjectStore("packs", { keyPath: "id" });
    };
    request.onsuccess = () => {
      // Another tab is logging out and deletes everything
      request.result.onversionchange = () => {
        request.result.close();
        generation++;
        database = null;
        key = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function run<T>(
  table: "meta" | "packs",
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
) {
  const transaction = (await connect()).transaction(table, mode);
  const request = action(transaction.objectStore(table));
  return new Promise<T>((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

export async function readPacks<T>(userId: string): Promise<Map<number, T>> {
  const current = ++generation;
  key = null;
  const meta = await run<Meta | undefined>("meta", "readonly", (store) => store.get("owner"));
  if (current !== generation) return new Map();
  if (meta?.userId !== userId) {
    const next = await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    if (current !== generation) return new Map();
    await run("packs", "readwrite", (store) => store.clear());
    if (current !== generation) return new Map();
    await run("meta", "readwrite", (store) => store.put({ id: "owner", userId, key: next } satisfies Meta));
    if (current === generation) key = next;
    return new Map();
  }
  key = meta.key;
  const packs = new Map<number, T>();
  // Bound temporary ciphertext and recover damaged packs from the server individually.
  const pageSize = 16;
  let range: IDBKeyRange | undefined;
  const decoder = new TextDecoder();
  while (current === generation) {
    const page = await run<Pack[]>("packs", "readonly", (store) => store.getAll(range, pageSize));
    for (const { id, iv, data } of page) {
      if (current !== generation) return new Map();
      try {
        const bytes = await subtle.decrypt({ name: "AES-GCM", iv }, meta.key, data);
        packs.set(id, JSON.parse(decoder.decode(bytes)) as T);
      } catch {
        // The next synchronization fetches the missing rows.
      }
    }
    if (page.length < pageSize) break;
    range = IDBKeyRange.lowerBound(page.at(-1)!.id, true);
  }
  if (current !== generation) return new Map();
  return packs;
}

export async function writePack(id: number, content: unknown) {
  const current = generation;
  if (!key) return;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(content)));
  if (current !== generation) return;
  await run("packs", "readwrite", (store) => store.put({ id, iv, data } satisfies Pack));
}

export async function deletePacks() {
  generation++;
  key = null;
  (await database?.catch(() => null))?.close();
  database = null;
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(NAME);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}
