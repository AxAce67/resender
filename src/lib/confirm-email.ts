import { account, isAppwriteError, UserError } from "./appwrite";
import { t } from "./i18n";

const KEY = "resender.codeSent";
const LIFETIME = 15 * 60 * 1000;

/** Whether a code that still works was sent from this browser */
export function hasSentCode(userId: string) {
  const [id, time] = (localStorage.getItem(KEY) ?? "").split(" ");
  return id === userId && Date.now() - Number(time) < LIFETIME;
}

/** Sends the 6-digit code. An address confirmed elsewhere in the meantime is fine */
export async function sendCode(userId: string) {
  localStorage.setItem(KEY, `${userId} ${Date.now()}`);
  try {
    await account.createEmailVerificationOTP();
  } catch (error) {
    if (isAppwriteError(error, "user_email_already_verified")) return;
    localStorage.removeItem(KEY);
    throw error;
  }
}

export async function confirmCode(userId: string, code: string) {
  try {
    await account.updateEmailVerificationOTP({ userId, secret: code.replace(/\s/g, "") });
  } catch (error) {
    if (isAppwriteError(error, "user_invalid_token")) throw new UserError(t.confirmEmail.wrongCode);
    throw error;
  }
  localStorage.removeItem(KEY);
}
