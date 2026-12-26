import { AuthenticationFactor, AuthenticatorType } from "appwrite";
import { account, callApi, isAppwriteError, UserError } from "./appwrite";
import { t } from "./i18n";

const tidy = (code: string) => code.replace(/[\s-]/g, "");

async function check<T>(action: () => Promise<T>, message = t.twoStep.wrongCode) {
  try {
    return await action();
  } catch (error) {
    // Also the answer to a code that was already used
    if (isAppwriteError(error, "user_invalid_token")) throw new UserError(message);
    throw error;
  }
}

/** Proves that the person has the phone, or one of the recovery codes */
export const enterCode = (code: string, isRecovery = false) =>
  check(
    async () => {
      const factor = isRecovery ? AuthenticationFactor.Recoverycode : AuthenticationFactor.Totp;
      const { $id: challengeId } = await account.createMfaChallenge({ factor });
      await account.updateMfaChallenge({ challengeId, otp: tidy(code) });
    },
    isRecovery ? t.twoStep.wrongRecovery : t.twoStep.wrongCode
  );

export async function startTwoStep() {
  const create = () => account.createMfaAuthenticator({ type: AuthenticatorType.Totp });
  const { secret, uri } = await create().catch(async (error: unknown) => {
    // An earlier setup was interrupted after the app was registered
    if (!isAppwriteError(error, "user_authenticator_already_verified")) throw error;
    await callApi("POST", "/account/two-step/reset");
    return create();
  });
  return { secret, uri };
}

/** Turns two-step login on, and returns the recovery codes to show once */
export async function finishTwoStep(code: string) {
  await check(() => account.updateMfaAuthenticator({ type: AuthenticatorType.Totp, otp: tidy(code) }));
  const { recoveryCodes } = await callApi<{ recoveryCodes: string[] }>("POST", "/account/recovery-codes");
  await account.updateMFA({ mfa: true });
  return recoveryCodes;
}

export async function turnTwoStepOff(code: string, isRecovery: boolean) {
  await enterCode(code, isRecovery);
  await account.updateMFA({ mfa: false });
  await account.deleteMfaAuthenticator({ type: AuthenticatorType.Totp });
}

export async function replaceRecoveryCodes(code: string) {
  await enterCode(code);
  const { recoveryCodes } = await account.updateMfaRecoveryCodes();
  return recoveryCodes;
}

/** What the person typed into CodeField */
export function readCode(form: HTMLFormElement) {
  const data = new FormData(form);
  return { code: String(data.get("code")), isRecovery: Boolean(data.get("isRecovery")) };
}
