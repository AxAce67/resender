import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { account, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { lang, t } from "../../lib/i18n";
import { AuthLayout } from "../components/auth-layout";

export function VerifyEmailPage() {
  const { user, refreshUser } = useAuth();
  const [searchParams] = useSearchParams();
  const userId = searchParams.get("userId");
  const secret = searchParams.get("secret");
  const [status, setStatus] = useState<"idle" | "working" | "done" | "resent">("idle");
  const [error, setError] = useState<string | null>(null);
  const hasLink = Boolean(userId && secret);
  const canResend = Boolean(user && !user.emailVerified) && (!hasLink || error !== null);

  async function run(action: () => Promise<unknown>, next: "done" | "resent") {
    setStatus("working");
    setError(null);
    try {
      await action();
      setStatus(next);
    } catch (e) {
      setError(toErrorMessage(e));
      setStatus("idle");
    }
  }
  async function onVerify() {
    await run(() => account.updateEmailVerification({ userId: userId!, secret: secret! }), "done");
    if (user) await refreshUser().catch(() => undefined);
  }
  const onResend = () =>
    run(
      () => account.createEmailVerification({ url: `${window.location.origin}/verify-email?lang=${lang}` }),
      "resent"
    );

  return (
    <AuthLayout
      title={t.verifyEmail.title}
      footer={<Link to={user ? "/inbox" : "/login"}>{user ? t.verifyEmail.toInbox : t.verifyEmail.toLogin}</Link>}
    >
      {status === "done" || status === "resent" ? (
        <p role="status" className="alert">
          {status === "done" ? t.verifyEmail.done : t.verifyEmail.resent}
        </p>
      ) : (
        <div className="space-y-4">
          {(error || !hasLink) && <p className="alert text-danger">{error ?? t.verifyEmail.badLink}</p>}
          {canResend ? (
            <button onClick={() => void onResend()} disabled={status === "working"} className="btn btn-primary w-full">
              {t.verifyEmail.resend}
            </button>
          ) : (
            hasLink && (
              <button
                onClick={() => void onVerify()}
                disabled={status === "working"}
                className="btn btn-primary w-full"
              >
                {t.verifyEmail.confirm}
              </button>
            )
          )}
        </div>
      )}
    </AuthLayout>
  );
}
