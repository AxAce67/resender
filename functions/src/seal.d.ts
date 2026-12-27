export class SealError extends Error {}

export type SealedRow = { sealed_key: string } & Record<`sealed_${string}`, string>;

export function createKeyPair(): Promise<{ publicKey: string; privateKey: string }>;
export function importPrivateKey(text: string): Promise<CryptoKey>;
export function rowContext(table: string, userId: string, rowId: string): string;
export function sealRow<Name extends string>(
  publicKey: string,
  context: string,
  parts: Record<Name, unknown>
): Promise<{ sealed_key: string } & Record<`sealed_${Name}`, string>>;
export function openRow(privateKey: CryptoKey, context: string, row: object): Promise<<T>(name: string) => Promise<T>>;

export const FILE_OVERHEAD: number;
export function createFileKey(): string;
export function sealFile(key: string, bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>>;
export function openFile(key: string, bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>>;

export function readPassword(password: string, email: string): Promise<{ login: string; key: CryptoKey }>;
export function createRecoveryCode(): string;
export function readRecoveryCode(code: string): Promise<CryptoKey | null>;
export function lockPrivateKey(key: CryptoKey, privateKey: string, keyId: string): Promise<string>;
export function unlockPrivateKey(key: CryptoKey, locked: string, keyId: string): Promise<string>;
