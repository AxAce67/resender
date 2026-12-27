import { Account, AppwriteException, Client, ExecutionMethod, Functions, Realtime, Storage, TablesDB } from "appwrite";
import { lang, t } from "./i18n";

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT;
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID;

if (!endpoint || !projectId) {
  throw new Error("Set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID in .env.local.");
}

const client = new Client().setEndpoint(endpoint).setProject(projectId).setLocale(lang);
export let account = new Account(client);
export let db = new TablesDB(client);
export let storage = new Storage(client);
const functions = new Functions(client);
export let createRealtime = () => new Realtime(client);

export class UserError extends Error {}

type Method = "GET" | "POST" | "PUT" | "PATCH";

export const callApi = <T>(method: Method, path: string, body?: unknown) => run<T>("mail-api", method, path, body);

export const createAccount = (values: { email: string; password: string; token: string | null }) =>
  run<{ ok: true }>("signup", "POST", "/", values);

let runFunction = async (functionId: string, method: Method, path: string, body?: unknown): Promise<unknown> => {
  const execution = await functions.createExecution({
    functionId,
    method: method as ExecutionMethod,
    xpath: path,
    body: body === undefined ? undefined : JSON.stringify(body),
    async: false,
    headers: { "x-resender-lang": lang }
  });

  let data: unknown = null;
  try {
    data = JSON.parse(execution.responseBody);
  } catch {
    // Handled as a failure below
  }
  if (data === null || execution.responseStatusCode >= 400) {
    const message = (data as { error?: string } | null)?.error;
    throw new UserError(message ?? t.errors.noResponse, { cause: execution.responseStatusCode });
  }
  return data;
};

const run = <T>(...request: Parameters<typeof runFunction>) => runFunction(...request) as Promise<T>;

export type Backend = {
  account: Account;
  db: TablesDB;
  storage: Storage;
  createRealtime: () => Realtime;
  runFunction: typeof runFunction;
};

/** For the sample inbox, which must never reach the server */
export function replaceBackend(backend: Backend) {
  ({ account, db, storage, createRealtime, runFunction } = backend);
}

const messages: Record<string, string> = {
  user_invalid_credentials: t.errors.badCredentials,
  user_blocked: t.errors.blocked,
  user_count_exceeded: t.errors.signUpClosed,
  user_already_exists: t.errors.cannotRegister,
  user_email_already_exists: t.errors.cannotRegister,
  user_invalid_token: t.errors.badLink,
  general_rate_limit_exceeded: t.errors.tooManyAttempts,
  general_smtp_disabled: t.errors.noSmtp
};

export function isAppwriteError(error: unknown, type: string) {
  return error instanceof AppwriteException && error.type === type;
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof AppwriteException && error.type) return messages[error.type] ?? error.message;
  return t.errors.connection;
}
