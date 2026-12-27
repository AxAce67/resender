import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createPath, Link, useLocation, useNavigate, useSearchParams, type Path } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { enterCode, readCode } from "../../lib/two-step";
import { AuthLayout } from "../components/auth-layout";
import { CodeField } from "../components/code-field";
import { FormField } from "../components/form-field";
import { t } from "../../lib/i18n";

const schema = z.object({
  email: z.string().email(t.common.badEmail),
  password: z.string().min(1, t.login.enterPassword)
});

type FormValues = z.infer<typeof schema>;

function CodePage({ onDone }: { onDone: () => void }) {
  const { refreshUser, cancelSignIn } = useAuth();
  const send = useMutation({
    mutationFn: async ({ code, isRecovery }: ReturnType<typeof readCode>) => {
      await enterCode(code, isRecovery);
      await refreshUser();
    },
    onSuccess: onDone
  });
  const cancel = useMutation({ mutationFn: cancelSignIn });
  const error = send.error ?? cancel.error;
  return (
    <AuthLayout title={t.twoStep.enterCode}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate(readCode(event.currentTarget));
        }}
      >
        <CodeField />
        {error && (
          <p role="alert" className="alert text-danger">
            {toErrorMessage(error)}
          </p>
        )}
        <button disabled={send.isPending} className="btn btn-primary w-full">
          {send.isPending ? t.twoStep.checking : t.common.logIn}
        </button>
      </form>
      <button
        onClick={() => cancel.mutate()}
        disabled={cancel.isPending}
        className="mt-3 block w-full py-2 text-center text-sm text-muted hover:text-ink"
      >
        {t.common.backToLogIn}
      </button>
    </AuthLayout>
  );
}

export function LoginPage() {
  const { signIn, needsCode } = useAuth();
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

  const goOn = () => void navigate(from ? createPath(from) : "/inbox", { replace: true });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      if (!(await signIn(values.email, values.password))) return;
    } catch (error) {
      setServerError(toErrorMessage(error));
      return;
    }

    goOn();
  }

  if (needsCode) return <CodePage onDone={goOn} />;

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
