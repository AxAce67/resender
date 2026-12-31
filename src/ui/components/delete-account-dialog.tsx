import { useState, type FormEvent } from "react";
import { callApi, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { readPassword } from "../../../functions/src/seal";
import { forgetUnsavedDrafts } from "../../lib/drafts";
import { forgetKeys } from "../../lib/keys";
import { discardOutbox } from "../../lib/outbox";
import { isDemo } from "../../lib/demo-mode";
import { turnPushOff } from "../../lib/push";
import { t } from "../../lib/i18n";
import { Dialog } from "./dialog";
import { FormField } from "./form-field";

export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      const { login } = await readPassword(password, user!.email);
      for (;;) {
        const { isDone } = await callApi<{ isDone: boolean }>("POST", "/account/delete", { password: login });
        if (isDone) break;
      }
    } catch (reason) {
      setError(reason);
      setIsBusy(false);
      return;
    }
    discardOutbox();
    forgetUnsavedDrafts();
    await forgetKeys();
    if (!isDemo) await turnPushOff().catch(() => undefined);
    // Loading the page again clears everything kept in memory
    window.location.replace("/login?deleted=1");
  }

  return (
    <Dialog title={t.deleteAccount.title} onClose={() => !isBusy && onClose()}>
      <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-4">
        <div className="space-y-2 text-sm leading-6 text-muted">
          <p className="wrap-anywhere">{t.deleteAccount.text(user?.email ?? "")}</p>
          <p>{t.deleteAccount.resend}</p>
        </div>
        <FormField
          label={t.common.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error !== null && <p className="alert text-danger">{toErrorMessage(error)}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={isBusy} onClick={onClose} className="btn">
            {t.common.cancel}
          </button>
          <button disabled={isBusy || !password} className="btn btn-primary">
            {isBusy ? t.common.deleting : t.deleteAccount.action}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
