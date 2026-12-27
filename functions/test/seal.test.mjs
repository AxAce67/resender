// Needs no server. Run: npm run test:seal
import assert from "node:assert/strict";
import { test } from "node:test";
import * as seal from "../src/seal.js";

const alice = await seal.createKeyPair();
const bob = await seal.createKeyPair();
const aliceKey = await seal.importPrivateKey(alice.privateKey);
const bobKey = await seal.importPrivateKey(bob.privateKey);
const context = seal.rowContext("emails", "alice", "mail1");
const parts = {
  head: { subject: "来週の打ち合わせ 📅", snippet: "" },
  words: "火曜の14時".repeat(5000),
  body: { html: `<p>${"é".repeat(300_000)}</p>` }
};
const fails = (work) => assert.rejects(work, seal.SealError);

/** Changes one bit in the middle */
function damage(text) {
  const bytes = Buffer.from(text, "base64");
  bytes[bytes.length >> 1] ^= 1;
  return bytes.toString("base64");
}

test("a sealed row opens to what went in, and shows none of it", async () => {
  const row = await seal.sealRow(alice.publicKey, context, parts);
  assert.deepEqual(Object.keys(row).sort(), ["sealed_body", "sealed_head", "sealed_key", "sealed_words"]);
  const open = await seal.openRow(aliceKey, context, row);
  for (const [name, value] of Object.entries(parts)) assert.deepEqual(await open(name), value);
  const stored = Object.values(row)
    .map((value) => Buffer.from(value, "base64").toString("latin1"))
    .join("");
  for (const word of ["打ち合わせ", "subject", "<p>"]) {
    assert.ok(!stored.includes(Buffer.from(word).toString("latin1")), word);
  }
  assert.ok(row.sealed_words.length < parts.words.length, "long text is compressed");
});

test("sealing twice gives different results", async () => {
  const [first, second] = await Promise.all([1, 2].map(() => seal.sealRow(alice.publicKey, context, parts)));
  for (const name of Object.keys(first)) assert.notEqual(first[name], second[name]);
});

test("a row does not open for someone else, in another place, or after a change", async () => {
  const row = await seal.sealRow(alice.publicKey, context, parts);
  await fails(seal.openRow(bobKey, context, row));
  for (const moved of [
    ["emails", "alice", "mail2"],
    ["emails", "bob", "mail1"],
    ["drafts", "alice", "mail1"]
  ]) {
    await fails(seal.openRow(aliceKey, seal.rowContext(...moved), row));
  }
  await fails(seal.openRow(aliceKey, context, { ...row, sealed_key: damage(row.sealed_key) }));
  const changed = await seal.openRow(aliceKey, context, { ...row, sealed_head: damage(row.sealed_head) });
  await fails(changed("head"));
  const swapped = await seal.openRow(aliceKey, context, { ...row, sealed_head: row.sealed_words });
  await fails(swapped("head"));
  const other = await seal.sealRow(alice.publicKey, context, parts);
  const mixed = await seal.openRow(aliceKey, context, { ...row, sealed_body: other.sealed_body });
  await fails(mixed("body"));
});

test("the parts of a context cannot run into each other", () => {
  assert.notEqual(seal.rowContext("a", "b c", "d"), seal.rowContext("a", "b", "c d"));
});

test("files open only with their own key", async () => {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(60_000));
  const key = seal.createFileKey();
  const sealed = await seal.sealFile(key, bytes);
  assert.equal(sealed.length, bytes.length + seal.FILE_OVERHEAD);
  assert.deepEqual(await seal.openFile(key, sealed), bytes);
  await fails(seal.openFile(seal.createFileKey(), sealed));
  sealed[100] ^= 1;
  await fails(seal.openFile(key, sealed));
});

test("the password gives the same keys every time, and the server's part says nothing about the other", async () => {
  const first = await seal.readPassword("Correct-horse-1", "Aki@Example.com ");
  const again = await seal.readPassword("Correct-horse-1", "aki@example.com");
  assert.equal(first.login, again.login);
  assert.match(first.login, /^[A-Za-z0-9+/]{43}=$/);
  const locked = await seal.lockPrivateKey(first.key, alice.privateKey, "k1");
  assert.equal(await seal.unlockPrivateKey(again.key, locked, "k1"), alice.privateKey);
  await fails(seal.unlockPrivateKey(again.key, locked, "k2"));
  const loginAsKey = await globalThis.crypto.subtle.importKey(
    "raw",
    Buffer.from(first.login, "base64"),
    "AES-GCM",
    false,
    ["decrypt"]
  );
  await fails(seal.unlockPrivateKey(loginAsKey, locked, "k1"));
  await assert.rejects(globalThis.crypto.subtle.exportKey("raw", first.key), "the key cannot be taken out");
  for (const [password, email] of [
    ["Correct-horse-2", "aki@example.com"],
    ["Correct-horse-1", "bob@example.com"]
  ]) {
    const other = await seal.readPassword(password, email);
    assert.notEqual(other.login, first.login);
    await fails(seal.unlockPrivateKey(other.key, locked, "k1"));
  }
});

test("full-width characters in a password match the usual ones", async () => {
  const [plain, wide] = await Promise.all(
    ["Pass-word1", "Ｐａｓｓ－ｗｏｒｄ１"].map((password) => seal.readPassword(password, "a@example.com"))
  );
  assert.equal(plain.login, wide.login);
});

test("a recovery code works however it is typed", async () => {
  const code = seal.createRecoveryCode();
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.notEqual(code, seal.createRecoveryCode());
  const locked = await seal.lockPrivateKey(await seal.readRecoveryCode(code), alice.privateKey, "k1");
  const typed = ` ${code.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l")} `;
  assert.equal(await seal.unlockPrivateKey(await seal.readRecoveryCode(typed), locked, "k1"), alice.privateKey);
  await fails(seal.unlockPrivateKey(await seal.readRecoveryCode(seal.createRecoveryCode()), locked, "k1"));
  for (const wrong of ["", code.slice(1), `${code}0`, `U${code.slice(1)}`]) {
    assert.equal(await seal.readRecoveryCode(wrong), null);
  }
});
