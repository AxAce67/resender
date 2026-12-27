import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { readPassword } from "../../../functions/src/seal";
import { account, isAppwriteError, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { newPassword } from "../../lib/password";
import { lang, t } from "../../lib/i18n";
import { AuthLayout } from "../components/auth-layout";
import { FormField } from "../components/form-field";

function RequestForm() {
  const schema = useMemo(() => z.object({ email: z.email(t.resetPassword.badEmail) }), [lang]);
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
      await account.createRecovery({
        email,
        // The new password is mixed with the address. What follows # is not sent to any server when the link is opened
        url: `${window.location.origin}/reset-password?lang=${lang}#${encodeURIComponent(email)}`
      });
    } catch (error) {
      // Show the same message for unknown addresses, so nobody can find out who is registered
      if (!isAppwriteError(error, "user_not_found")) {
        setServerError(toErrorMessage(error));
        return;
      }
    }
    setMessage(t.resetPassword.sent);
  });

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <FormField
        {...register("email")}
        label={t.resetPassword.email}
        type="email"
        autoComplete="email"
        error={errors.email?.message}
      />
      {serverError && <p className="alert text-danger">{serverError}</p>}
      {message && <p className="alert">{message}</p>}
      <button disabled={isSubmitting} className="btn btn-primary w-full">
        {t.resetPassword.send}
      </button>
    </form>
  );
}

function readAddress() {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

function NewPasswordForm({ userId, secret }: { userId: string; secret: string }) {
  const schema = useMemo(
    () =>
      z
        .object({ email: z.email(t.resetPassword.badAddress), password: newPassword, confirm: z.string() })
        .refine((values) => values.password === values.confirm, { path: ["confirm"], error: t.resetPassword.mismatch }),
    [lang]
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const { signIn } = useAuth();
  const [address] = useState(readAddress);
  const [done, setDone] = useState<"signedIn" | "changed" | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: address, password: "", confirm: "" }
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setServerError(null);
    try {
      const { login } = await readPassword(password, email);
      await account.updateRecovery({ userId, secret, password: login });
    } catch (error) {
      setServerError(toErrorMessage(error));
      return;
    }
    try {
      // Logging in right away lets a browser that can still open the mail lock it with the new password
      await account.deleteSession({ sessionId: "current" }).catch(() => undefined);
      await signIn(email, password);
      setDone("signedIn");
    } catch {
      setDone("changed");
    }
  });

  if (done) {
    return (
      <>
        <p role="status" className="alert">
          {t.resetPassword.done}
        </p>
        <Link to={done === "signedIn" ? "/inbox" : "/login"} className="btn btn-primary mt-4 w-full">
          {done === "signedIn" ? t.resetPassword.toInbox : t.resetPassword.toLogin}
        </Link>
      </>
    );
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div hidden={Boolean(address)}>
        <FormField
          {...register("email")}
          label={t.resetPassword.email}
          type="email"
          autoComplete="username"
          error={errors.email?.message}
        />
      </div>
      <FormField
        {...register("password")}
        label={t.resetPassword.password}
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        hint={t.resetPassword.hint}
      />
      <FormField
        {...register("confirm")}
        label={t.resetPassword.confirm}
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
      />
      {serverError && <p className="alert text-danger">{serverError}</p>}
      <button disabled={isSubmitting} className="btn btn-primary w-full">
        {t.resetPassword.change}
      </button>
      {serverError && (
        <Link to={`/reset-password?lang=${lang}`} className="block text-center text-sm underline underline-offset-4">
          {t.resetPassword.again}
        </Link>
      )}
    </form>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const userId = searchParams.get("userId");
  const secret = searchParams.get("secret");

  return (
    <AuthLayout title={t.resetPassword.title} footer={<Link to="/login">{t.resetPassword.back}</Link>}>
      {userId && secret ? <NewPasswordForm userId={userId} secret={secret} /> : <RequestForm />}
    </AuthLayout>
  );
}
