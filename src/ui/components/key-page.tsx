import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";
import { enterPassword, openKeys, prepareKey, recover, type KeyStatus, type NewKey } from "../../lib/keys";
import { AuthLayout } from "./auth-layout";
import { FormField } from "./form-field";
import { SaveCodes } from "./save-codes";
import { Toaster } from "./toaster";

type User = { id: string; email: string };

function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="alert mt-4 text-danger">
      {toErrorMessage(error)}
    </p>
  );
}

function LogOut() {
  const { signOut } = useAuth();
  const leave = useMutation({ mutationFn: signOut });
  return (
    <button onClick={() => leave.mutate()} disabled={leave.isPending}>
      <span className="underline underline-offset-4">{t.common.logOut}</span>
    </button>
  );
}

function NewKeyPage({ user }: { user: User }) {
  const [key, setKey] = useState<NewKey | null>(null);
  const [error, setError] = useState<unknown>(null);
  const save = useMutation({
    mutationFn: ({ made, hasCode }: { made: NewKey; hasCode: boolean }) => made.save(hasCode)
  });
  useEffect(() => {
    let isCurrent = true;
    prepareKey(user.id).then((made) => isCurrent && setKey(made), setError);
    return () => {
      isCurrent = false;
    };
  }, [user.id]);
  return (
    <AuthLayout title={t.keys.saveTitle} footer={<LogOut />}>
      {key && (
        <SaveCodes
          codes={[key.code]}
          text={t.keys.saveText}
          fileTitle={t.keys.fileTitle}
          fileName="resender-recovery-key.txt"
          isBusy={save.isPending}
          onDone={() => save.mutate({ made: key, hasCode: true })}
          later={{ text: t.keys.laterText, run: () => save.mutate({ made: key, hasCode: false }) }}
        />
      )}
      <Problem error={error ?? save.error} />
      <Toaster />
    </AuthLayout>
  );
}

function PasswordPage({ user }: { user: User }) {
  const open = useMutation({ mutationFn: (password: string) => enterPassword(user.id, user.email, password) });
  return (
    <AuthLayout title={t.keys.openTitle} footer={<LogOut />}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          open.mutate(String(new FormData(event.currentTarget).get("password")));
        }}
      >
        <p className="text-sm leading-6">{t.keys.openText}</p>
        {/* Lets password managers find the right entry */}
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <FormField name="password" label={t.common.password} type="password" autoComplete="current-password" required />
        <Problem error={open.error} />
        <button disabled={open.isPending} className="btn btn-primary w-full">
          {open.isPending ? t.keys.opening : t.keys.open}
        </button>
      </form>
    </AuthLayout>
  );
}

function RecoveryPage({ user, hasCode }: { user: User; hasCode: boolean }) {
  const [step, setStep] = useState<"code" | "ask" | "new">(hasCode ? "code" : "ask");
  const open = useMutation({ mutationFn: (code: string) => recover(user.id, code) });
  if (step === "new") return <NewKeyPage user={user} />;
  if (step === "ask") {
    return (
      <AuthLayout title={hasCode ? t.keys.startOverTitle : t.keys.lostTitle} footer={<LogOut />}>
        <p className="text-sm leading-6">{hasCode ? t.keys.startOverText : t.keys.lostText}</p>
        <p className="mt-3 text-sm leading-6">{t.keys.otherBrowser}</p>
        {hasCode && (
          <button onClick={() => setStep("code")} className="btn btn-primary mt-6 w-full">
            {t.keys.recoverTitle}
          </button>
        )}
        <button onClick={() => setStep("new")} className={hasCode ? "btn mt-2 w-full" : "btn btn-primary mt-6 w-full"}>
          {hasCode ? t.keys.startOver : t.keys.goOn}
        </button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title={t.keys.recoverTitle} footer={<LogOut />}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          open.mutate(String(new FormData(event.currentTarget).get("code")));
        }}
      >
        <p className="text-sm leading-6">{t.keys.recoverText}</p>
        <FormField name="code" label={t.keys.code} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <Problem error={open.error} />
        <button disabled={open.isPending} className="btn btn-primary w-full">
          {open.isPending ? t.keys.opening : t.keys.open}
        </button>
      </form>
      <button
        onClick={() => setStep("ask")}
        className="mt-3 block w-full py-2 text-center text-sm text-muted hover:text-ink"
      >
        {t.keys.noCode}
      </button>
    </AuthLayout>
  );
}

/** Shown after logging in, until this browser can open the person's mail */
export function KeyPage({ status, user }: { status: Exclude<KeyStatus, "ready">; user: User }) {
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (status === "opening") openKeys(user.id).catch(setError);
  }, [status, user.id, attempt]);

  if (status === "new") return <NewKeyPage user={user} />;
  if (status === "password") return <PasswordPage user={user} />;
  if (status === "recovery" || status === "lost") return <RecoveryPage user={user} hasCode={status === "recovery"} />;
  if (status === "signInAgain") {
    return (
      <AuthLayout title={t.keys.signInAgainTitle} footer={<LogOut />}>
        <p className="text-sm leading-6">{t.keys.signInAgainText}</p>
      </AuthLayout>
    );
  }
  if (!error) {
    return (
      <div role="status" className="p-6 text-sm text-muted">
        {t.common.loading}
      </div>
    );
  }
  return (
    <div className="p-6 text-sm">
      <p role="alert">{toErrorMessage(error)}</p>
      <button
        onClick={() => {
          setError(null);
          setAttempt(attempt + 1);
        }}
        className="btn mt-4"
      >
        {t.mailboxes.retry}
      </button>
    </div>
  );
}
