import { browserLang, type Lang } from "./lang";
import { Account, AppwriteException, Client, ExecutionMethod, Functions, Realtime, Storage, TablesDB } from "appwrite";

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT;
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID;

if (!endpoint || !projectId) {
  throw new Error(
    "Set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID in .env.local."
  );
}

const client = new Client().setEndpoint(endpoint).setProject(projectId).setLocale(browserLang);
export const account = new Account(client);
export const db = new TablesDB(client);
export const storage = new Storage(client);
const functions = new Functions(client);
export const createRealtime = () => new Realtime(client);

export class UserError extends Error {}

export async function callApi<T>(method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: unknown): Promise<T> {
  const execution = await functions.createExecution({
    functionId: "mail-api",
    method: method as ExecutionMethod,
    xpath: path,
    body: body === undefined ? undefined : JSON.stringify(body),
    async: false
  });

  let data: unknown = null;
  try {
    data = JSON.parse(execution.responseBody);
  } catch {
    // Handled as a failure below
  }
  if (data === null || execution.responseStatusCode >= 400) {
    const message = (data as { error?: string } | null)?.error;
    throw new UserError(message ?? "サーバーから応答がありませんでした。");
  }
  return data as T;
}

const messages: Record<string, string> = {
  user_invalid_credentials: "メールアドレスまたはパスワードが違います。",
  user_blocked: "このアカウントは利用できません。",
  user_count_exceeded: "現在、新規登録は受け付けていません。",
  user_already_exists: "このメールアドレスは登録できません。すでに登録済みの場合はログインしてください。",
  user_email_already_exists: "このメールアドレスは登録できません。すでに登録済みの場合はログインしてください。",
  user_invalid_token: "リンクが無効か、有効期限が切れています。もう一度メールを送信してください。",
  general_rate_limit_exceeded: "試行回数が多すぎます。しばらく待ってからやり直してください。",
  general_smtp_disabled: "メール送信が設定されていないため、送信できませんでした。"
};

const englishMessages: Record<string, string> = {
  user_blocked: "This account can’t be used.",
  user_invalid_token: "This link is invalid or has expired. Request a new email and try again.",
  general_rate_limit_exceeded: "Too many attempts. Wait a while and try again.",
  general_smtp_disabled: "We couldn’t send the email because email sending isn’t set up."
};

export function isAppwriteError(error: unknown, type: string) {
  return error instanceof AppwriteException && error.type === type;
}

export function toErrorMessage(error: unknown, lang: Lang = "ja"): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof AppwriteException && error.type) {
    return (lang === "ja" ? messages : englishMessages)[error.type] ?? error.message;
  }
  return lang === "ja"
    ? "通信に失敗しました。接続を確認してやり直してください。"
    : "Connection failed. Check your network and try again.";
}
