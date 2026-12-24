import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { account, isAppwriteError, toErrorMessage } from "../../lib/appwrite";
import type { Lang } from "../../lib/lang";
import { newPassword } from "../../lib/password";
import { usePageLang } from "../../lib/use-page-lang";
import { AuthLayout } from "../components/auth-layout";
import { FormField } from "../components/form-field";

const texts = {
  ja: {
    title: "パスワードの再設定",
    back: "ログインへ戻る",
    email: "メールアドレス",
    badEmail: "メールアドレスが不正です",
    send: "再設定用のメールを送る",
    sent: "登録済みのアドレスであれば、再設定用のメールが届きます。",
    password: "新しいパスワード",
    hint: "8文字以上で、英字、数字、記号を含めてください。",
    confirm: "新しいパスワード（確認）",
    mismatch: "パスワードが一致しません",
    change: "パスワードを変更",
    done: "パスワードを変更しました。新しいパスワードでログインしてください。",
    again: "再設定用のメールをもう一度送る"
  },
  en: {
    title: "Reset your password",
    back: "Back to log in",
    email: "Email address",
    badEmail: "Enter a valid email address",
    send: "Send reset email",
    sent: "If this address is registered, you’ll get an email with a reset link.",
    password: "New password",
    hint: "Use at least 8 characters, with a letter, a number and a symbol.",
    confirm: "Confirm new password",
    mismatch: "The passwords don’t match",
    change: "Change password",
    done: "Your password has been changed. Log in with your new password.",
    again: "Send the reset email again"
  }
};

function RequestForm({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const schema = useMemo(() => z.object({ email: z.email(texts[lang].badEmail) }), [lang]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setServerError(null);
    setMessage(null);
    try {
      await account.createRecovery({ email, url: `${window.location.origin}/reset-password?lang=${lang}` });
    } catch (error) {
      // Show the same message for unknown addresses, so nobody can find out who is registered
      if (!isAppwriteError(error, "user_not_found")) {
        setServerError(toErrorMessage(error, lang));
        return;
      }
    }
    setMessage(t.sent);
  });

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <FormField
        {...register("email")}
        label={t.email}
        type="email"
        autoComplete="email"
        error={errors.email?.message}
      />
      {serverError && <p className="alert text-danger">{serverError}</p>}
      {message && <p className="alert">{message}</p>}
      <button disabled={isSubmitting} className="btn btn-primary w-full">
        {t.send}
      </button>
    </form>
  );
}

function NewPasswordForm({ userId, secret, lang }: { userId: string; secret: string; lang: Lang }) {
  const t = texts[lang];
  const schema = useMemo(
    () =>
      z
        .object({ password: newPassword(lang), confirm: z.string() })
        .refine((values) => values.password === values.confirm, { path: ["confirm"], error: texts[lang].mismatch }),
    [lang]
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" }
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    setServerError(null);
    try {
      await account.updateRecovery({ userId, secret, password });
      setIsDone(true);
    } catch (error) {
      setServerError(toErrorMessage(error, lang));
    }
  });

  if (isDone) {
    return (
      <p role="status" className="alert">
        {t.done}
      </p>
    );
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <FormField
        {...register("password")}
        label={t.password}
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        hint={t.hint}
      />
      <FormField
        {...register("confirm")}
        label={t.confirm}
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
      />
      {serverError && <p className="alert text-danger">{serverError}</p>}
      <button disabled={isSubmitting} className="btn btn-primary w-full">
        {t.change}
      </button>
      {serverError && (
        <Link to={`/reset-password?lang=${lang}`} className="block text-center text-sm underline underline-offset-4">
          {t.again}
        </Link>
      )}
    </form>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const lang = usePageLang();
  const t = texts[lang];
  const userId = searchParams.get("userId");
  const secret = searchParams.get("secret");

  return (
    <AuthLayout title={t.title} footer={<Link to="/login">{t.back}</Link>}>
      {userId && secret ? <NewPasswordForm userId={userId} secret={secret} lang={lang} /> : <RequestForm lang={lang} />}
    </AuthLayout>
  );
}
