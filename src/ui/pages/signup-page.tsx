import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router-dom";
import { ID } from "appwrite";
import { account, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { newPassword } from "../../lib/password";
import { browserLang } from "../../lib/lang";
import { isSignupOpen } from "../../lib/signup";
import { AuthLayout } from "../components/auth-layout";
import { FormField } from "../components/form-field";

const schema = z.object({
  email: z.string().email("メールアドレスが不正です"),
  password: newPassword("ja"),
  agreed: z.literal(true, {
    error: "利用規約への同意が必要です"
  })
});

type FormValues = z.infer<typeof schema>;

export function SignupPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<FormValues>({
    resolver: zodResolver(schema)
  });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      await account.create({
        userId: ID.unique(),
        email: values.email,
        password: values.password
      });
      await signIn(values.email, values.password);
    } catch (error) {
      setServerError(toErrorMessage(error));
      return;
    }

    await account
      .createEmailVerification({ url: `${window.location.origin}/verify-email?lang=${browserLang}` })
      .catch((error) => console.warn("Could not send the verification email", error));
    navigate("/inbox", { replace: true });
  }

  if (!isSignupOpen) {
    return (
      <AuthLayout title="アカウントを作成" footer={<Link to="/login">ログインへ戻る</Link>}>
        <p className="text-sm leading-relaxed text-muted">現在、新規登録は受け付けていません。</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="アカウントを作成" footer={<Link to="/login">ログインへ戻る</Link>}>
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <FormField
          {...register("email")}
          label="メールアドレス"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
        />
        <FormField
          {...register("password")}
          label="パスワード"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint="8文字以上で、英字、数字、記号を含めてください。"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" {...register("agreed")} /> 利用規約に同意する
        </label>
        {errors.agreed && <p className="text-xs text-danger">{errors.agreed.message}</p>}
        {serverError && <p className="alert text-danger">{serverError}</p>}
        <button disabled={isSubmitting} className="btn btn-primary w-full">
          作成
        </button>
      </form>
    </AuthLayout>
  );
}
