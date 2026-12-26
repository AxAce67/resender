import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createPath, Link, useLocation, useNavigate, useSearchParams, type Path } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { AuthLayout } from "../components/auth-layout";
import { FormField } from "../components/form-field";
import { t } from "../../lib/i18n";

const schema = z.object({
  email: z.string().email(t.common.badEmail),
  password: z.string().min(8, t.login.shortPassword)
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [search] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<FormValues>({
    resolver: zodResolver(schema)
  });

  const from = (location.state as { from?: Partial<Path> } | null)?.from;

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
    } catch (error) {
      setServerError(toErrorMessage(error));
      return;
    }

    navigate(from ? createPath(from) : "/inbox", { replace: true });
  }

  return (
    <AuthLayout title={t.common.logIn} footer={isSignupOpen && <Link to="/signup">{t.login.createAccount}</Link>}>
      {search.has("deleted") && <p className="alert mb-4">{t.deleteAccount.done}</p>}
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
          autoComplete="current-password"
          error={errors.password?.message}
        />
        {serverError && <p className="alert text-danger">{serverError}</p>}
        <button disabled={isSubmitting} className="btn btn-primary w-full">
          {t.common.logIn}
        </button>
      </form>
      <Link to="/reset-password" className="mt-3 block py-2 text-center text-sm text-muted hover:text-ink">
        {t.login.forgot}
      </Link>
    </AuthLayout>
  );
}
