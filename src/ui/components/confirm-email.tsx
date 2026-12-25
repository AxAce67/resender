import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { account, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { lang, t } from "../../lib/i18n";

/** Goes away by itself once the button in the email has been used, even in another tab or on another device */
export function ConfirmEmail() {
  const { user, refreshUser } = useAuth();
  const resend = useMutation({
    mutationFn: () => account.createEmailVerification({ url: `${window.location.origin}/verify-email?lang=${lang}` })
  });

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void refreshUser().catch(() => undefined);
    };
    const timer = window.setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refreshUser]);

  return (
    <div className="rounded-xl border border-line p-5 text-sm leading-6">
      <h2 className="font-bold">{t.confirmEmail.title}</h2>
      <p className="mt-1.5 wrap-anywhere text-muted">{t.confirmEmail.text(user?.email ?? "")}</p>
      <p className="mt-1.5 text-muted">{t.confirmEmail.hint}</p>
      <div role="status">
        {resend.isSuccess && <p className="alert mt-4">{t.confirmEmail.sent}</p>}
        {resend.error && <p className="alert mt-4 text-danger">{toErrorMessage(resend.error)}</p>}
      </div>
      <button disabled={resend.isPending} onClick={() => resend.mutate()} className="btn mt-4">
        {t.verifyEmail.resend}
      </button>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        {t.confirmEmail.wrongBefore}
        <Link to="/settings/account" className="underline underline-offset-2">
          {t.confirmEmail.wrongLink}
        </Link>
        {t.confirmEmail.wrongAfter}
      </p>
    </div>
  );
}
