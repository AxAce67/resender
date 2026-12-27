import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { confirmCode, hasSentCode, sendCode } from "../../lib/confirm-email";
import { t } from "../../lib/i18n";
import { AuthLayout } from "./auth-layout";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { LogOut } from "./log-out";

/** Shown after signing up, until the code from the email has been entered */
export function ConfirmPage({ user }: { user: { id: string; email: string } }) {
  const { refreshUser } = useAuth();
  const [isLeaving, setIsLeaving] = useState(false);
  const confirm = useMutation({
    mutationFn: async (code: string) => {
      await confirmCode(user.id, code);
      await refreshUser();
    }
  });
  const send = useMutation<void, Error, { isAgain: boolean }>({
    mutationFn: async () => {
      await sendCode(user.id);
      await refreshUser();
    },
    onMutate: () => confirm.reset()
  });
  const { mutate } = send;
  useEffect(() => {
    if (!hasSentCode(user.id)) mutate({ isAgain: false });
  }, [user.id, mutate]);
  const error = send.error ?? confirm.error;

  return (
    <AuthLayout title={t.confirmEmail.title} footer={<LogOut />}>
      {!send.error && <p className="mb-5 text-sm leading-6 wrap-anywhere">{t.confirmEmail.text(user.email)}</p>}
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.reset();
          confirm.mutate(String(new FormData(event.currentTarget).get("code")));
        }}
      >
        <input
          name="code"
          aria-label={t.confirmEmail.code}
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="\s*[0-9]{3}\s?[0-9]{3}\s*"
          title={t.confirmEmail.code}
          maxLength={9}
          className="field h-14 text-center font-mono text-2xl tracking-[0.3em] sm:text-2xl"
        />
        {error && (
          <p role="alert" className="alert text-danger">
            {toErrorMessage(error)}
          </p>
        )}
        <button disabled={confirm.isPending} className="btn btn-primary w-full">
          {confirm.isPending ? t.twoStep.checking : t.confirmEmail.confirm}
        </button>
      </form>
      <div className="mt-5 text-xs leading-5 text-muted [&_button]:block [&_button]:py-1.5 [&_button]:underline [&_button]:underline-offset-4 [&_button:hover]:text-ink">
        <p>{t.confirmEmail.hint}</p>
        <p role="status">{send.isSuccess && send.variables.isAgain && t.confirmEmail.sent}</p>
        <button disabled={send.isPending} onClick={() => mutate({ isAgain: true })} className="mt-1">
          {t.confirmEmail.again}
        </button>
        <button onClick={() => setIsLeaving(true)}>{t.confirmEmail.wrongAddress}</button>
      </div>
      {isLeaving && <DeleteAccountDialog onClose={() => setIsLeaving(false)} />}
    </AuthLayout>
  );
}
