import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { account, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { usePageLang } from "../../lib/use-page-lang";
import { AuthLayout } from "../components/auth-layout";

const texts = {
  ja: {
    title: "メールアドレスの確認",
    confirm: "メールアドレスを確認する",
    done: "メールアドレスを確認しました。",
    badLink: "リンクが正しくありません。",
    resend: "確認メールをもう一度送る",
    resent: "確認メールを送りました。届いたメールのボタンを押してください。",
    toInbox: "受信トレイへ",
    toLogin: "ログインへ"
  },
  en: {
    title: "Confirm your email address",
    confirm: "Confirm email address",
    done: "Your email address is confirmed.",
    badLink: "This link isn’t valid.",
    resend: "Send the email again",
    resent: "We sent a new email. Use the button in it to confirm your address.",
    toInbox: "Go to inbox",
    toLogin: "Go to log in"
  }
};

export function VerifyEmailPage() {
  const { user, refreshUser } = useAuth();
  const [searchParams] = useSearchParams();
  const lang = usePageLang();
  const t = texts[lang];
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
      setError(toErrorMessage(e, lang));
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
    <AuthLayout title={t.title} footer={<Link to={user ? "/inbox" : "/login"}>{user ? t.toInbox : t.toLogin}</Link>}>
      {status === "done" || status === "resent" ? (
        <p role="status" className="alert">
          {status === "done" ? t.done : t.resent}
        </p>
      ) : (
        <div className="space-y-4">
          {(error || !hasLink) && <p className="alert text-danger">{error ?? t.badLink}</p>}
          {canResend ? (
            <button onClick={() => void onResend()} disabled={status === "working"} className="btn btn-primary w-full">
              {t.resend}
            </button>
          ) : (
            hasLink && (
              <button
                onClick={() => void onVerify()}
                disabled={status === "working"}
                className="btn btn-primary w-full"
              >
                {t.confirm}
              </button>
            )
          )}
        </div>
      )}
    </AuthLayout>
  );
}
