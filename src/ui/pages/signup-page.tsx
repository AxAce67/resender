import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router-dom";
import { createAccount, toErrorMessage } from "../../lib/appwrite";
import { readPassword } from "../../../functions/src/seal";
import { useAuth } from "../../lib/auth-context";
import { newPassword } from "../../lib/password";
import { isSignupOpen } from "../../lib/signup";
import { AuthLayout } from "../components/auth-layout";
import { FormField } from "../components/form-field";
import { HumanCheck, siteKey } from "../components/human-check";
import { t } from "../../lib/i18n";

const schema = z
  .object({
    email: z.string().email(t.common.badEmail),
    password: newPassword,
    confirm: z.string(),
    agreed: z.literal(true, {
      error: t.signUp.mustAgree
    })
  })
  .refine((values) => values.password === values.confirm, { path: ["confirm"], error: t.resetPassword.mismatch });

type FormValues = z.infer<typeof schema>;

export function SignupPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<FormValues>({
    resolver: zodResolver(schema)
  });

  async function onSubmit(values: FormValues) {
    if (siteKey && !token) {
      setServerError(t.signUp.checkFirst);
      return;
    }
    setServerError(null);
    try {
      const { login } = await readPassword(values.password, values.email);
      await createAccount({ email: values.email, password: login, token });
      await signIn(values.email, values.password);
    } catch (error) {
      setServerError(toErrorMessage(error));
      // A token works only once
      setToken(null);
      setAttempt((count) => count + 1);
      return;
    }

    navigate("/inbox", { replace: true });
  }

  if (!isSignupOpen) {
    return (
      <AuthLayout title={t.signUp.title} footer={<Link to="/login">{t.common.backToLogIn}</Link>}>
        <p className="text-sm leading-relaxed text-muted">{t.common.signUpClosed}</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t.signUp.title} footer={<Link to="/login">{t.common.backToLogIn}</Link>}>
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormField
          {...register("email")}
          label={t.common.email}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
        />
        <FormField
          {...register("password")}
          label={t.common.password}
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint={t.common.passwordHint}
        />
        <FormField
          {...register("confirm")}
          label={t.signUp.confirm}
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" {...register("agreed")} />
          <span>
            {t.signUp.agreeBefore}
            <Link to="/terms" target="_blank" className="underline underline-offset-4">
              {t.legal.terms}
            </Link>
            {t.signUp.agreeBetween}
            <Link to="/privacy" target="_blank" className="underline underline-offset-4">
              {t.legal.privacy}
            </Link>
            {t.signUp.agreeAfter}
          </span>
        </label>
        {errors.agreed && <p className="text-xs text-danger">{errors.agreed.message}</p>}
        {siteKey && (
          <HumanCheck key={attempt} onToken={setToken} onError={() => setServerError(t.signUp.checkFailed)} />
        )}
        {serverError && (
          <p role="alert" className="alert text-danger">
            {serverError}
          </p>
        )}
        <button disabled={isSubmitting} className="btn btn-primary w-full">
          {t.common.create}
        </button>
      </form>
    </AuthLayout>
  );
}
