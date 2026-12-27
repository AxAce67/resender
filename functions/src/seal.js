// Encrypts mail so that only its owner can read it. The browser uses this same file.
// Each row gets its own key, which is locked with the owner's public key. Uses only Web Crypto.
const { subtle } = globalThis.crypto;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CURVE = { name: "ECDH", namedCurve: "P-256" };
const PUBLIC_BYTES = 65;
const IV_BYTES = 12;
const PASSWORD_ROUNDS = 600_000;
// Compressing anything shorter makes it longer
const MIN_COMPRESSED = 600;

export class SealError extends Error {}

function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

function join(...parts) {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

const through = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const random = (length) => globalThis.crypto.getRandomValues(new Uint8Array(length));

/** "context" says what the bytes are and whose. Opening them as anything else fails */
async function lock(key, bytes, context) {
  const iv = random(IV_BYTES);
  const algorithm = { name: "AES-GCM", iv, additionalData: encoder.encode(context) };
  return join(iv, new Uint8Array(await subtle.encrypt(algorithm, key, bytes)));
}

async function unlock(key, bytes, context) {
  const algorithm = { name: "AES-GCM", iv: bytes.subarray(0, IV_BYTES), additionalData: encoder.encode(context) };
  try {
    return new Uint8Array(await subtle.decrypt(algorithm, key, bytes.subarray(IV_BYTES)));
  } catch (cause) {
    throw new SealError("Wrong key or changed data", { cause });
  }
}

const importAes = (bytes) => subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
const importPublic = (bytes) => subtle.importKey("raw", bytes, CURVE, false, []);

async function expand(secret, salt, info) {
  const key = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  const algorithm = { name: "HKDF", hash: "SHA-256", salt, info: encoder.encode(info) };
  return new Uint8Array(await subtle.deriveBits(algorithm, key, 256));
}

async function sharedKey(privateKey, publicKey, ephemeral, context) {
  const secret = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256));
  return importAes(await expand(secret, ephemeral, `resender row ${context}`));
}

/** Both as text. The private one must be locked before it leaves the browser */
export async function createKeyPair() {
  const pair = await subtle.generateKey(CURVE, true, ["deriveBits"]);
  return {
    publicKey: toBase64(new Uint8Array(await subtle.exportKey("raw", pair.publicKey))),
    privateKey: toBase64(new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey)))
  };
}

export const importPrivateKey = (text) => subtle.importKey("pkcs8", fromBase64(text), CURVE, false, ["deriveBits"]);

// --- Rows ---

export const rowContext = (table, userId, rowId) => JSON.stringify([table, userId, rowId]);

/** Turns { head: ..., body: ... } into { sealed_key, sealed_head, sealed_body } */
export async function sealRow(publicKey, context, parts) {
  const owner = await importPublic(fromBase64(publicKey));
  const pair = await subtle.generateKey(CURVE, false, ["deriveBits"]);
  const ephemeral = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const secret = random(32);
  const key = await importAes(secret);
  const locked = await lock(await sharedKey(pair.privateKey, owner, ephemeral, context), secret, context);
  const sealed = { sealed_key: toBase64(join(ephemeral, locked)) };
  await Promise.all(
    Object.entries(parts).map(async ([name, value]) => {
      const plain = encoder.encode(JSON.stringify(value));
      const isLong = plain.length >= MIN_COMPRESSED;
      const bytes = isLong ? await through(plain, new CompressionStream("gzip")) : plain;
      const packed = join(Uint8Array.of(isLong ? 1 : 0), bytes);
      sealed[`sealed_${name}`] = toBase64(await lock(key, packed, `${context} ${name}`));
    })
  );
  return sealed;
}

/** Returns a function that opens one part of the row at a time */
export async function openRow(privateKey, context, row) {
  const bytes = fromBase64(row.sealed_key);
  const ephemeral = bytes.slice(0, PUBLIC_BYTES);
  const sender = await importPublic(ephemeral).catch((cause) => {
    throw new SealError("Changed data", { cause });
  });
  const shared = await sharedKey(privateKey, sender, ephemeral, context);
  const key = await importAes(await unlock(shared, bytes.subarray(PUBLIC_BYTES), context));
  return async (name) => {
    const packed = await unlock(key, fromBase64(row[`sealed_${name}`]), `${context} ${name}`);
    const plain = packed[0] ? await through(packed.subarray(1), new DecompressionStream("gzip")) : packed.subarray(1);
    return JSON.parse(decoder.decode(plain));
  };
}

// --- Files. The key is kept in the sealed row of each email or draft that has the file ---

export const createFileKey = () => toBase64(random(32));
export const sealFile = async (key, bytes) => lock(await importAes(fromBase64(key)), bytes, "file");
export const openFile = async (key, bytes) => unlock(await importAes(fromBase64(key)), bytes, "file");
/** How much longer a file gets */
export const FILE_OVERHEAD = IV_BYTES + 16;

// --- The password and the recovery code ---

/** "login" goes to the server in place of the password. "key" never leaves the browser */
export async function readPassword(password, email) {
  const base = await subtle.importKey("raw", encoder.encode(password.normalize("NFKC")), "PBKDF2", false, [
    "deriveBits"
  ]);
  const salt = await subtle.digest("SHA-256", encoder.encode(`resender ${email.trim().toLowerCase()}`));
  const algorithm = { name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ROUNDS };
  const secret = new Uint8Array(await subtle.deriveBits(algorithm, base, 256));
  const none = new Uint8Array();
  return {
    login: toBase64(await expand(secret, none, "resender login")),
    key: await importAes(await expand(secret, none, "resender password key"))
  };
}

// Without I, L, O and U, which are easy to misread
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const createRecoveryCode = () =>
  Array.from(random(28), (byte) => LETTERS[byte % 32])
    .join("")
    .replace(/.{4}(?=.)/g, "$&-");

/** Returns null if this can't be a recovery code */
export async function readRecoveryCode(code) {
  const letters = code.normalize("NFKC").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (letters.length !== 28 || [...letters].some((letter) => !LETTERS.includes(letter))) return null;
  return importAes(await expand(encoder.encode(letters), new Uint8Array(), "resender recovery key"));
}

/** Locks the private key with the key from a password or a recovery code */
export const lockPrivateKey = async (key, privateKey, keyId) =>
  toBase64(await lock(key, fromBase64(privateKey), `private key ${keyId}`));
export const unlockPrivateKey = async (key, locked, keyId) =>
  toBase64(await unlock(key, fromBase64(locked), `private key ${keyId}`));
