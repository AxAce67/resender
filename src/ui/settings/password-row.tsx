import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";
import { changePassword } from "../../lib/keys";
import { notify } from "../../lib/notify";
import { newPassword } from "../../lib/password";
import { Dialog } from "../components/dialog";
import { FormField } from "../components/form-field";

const schema = z
  .object({ old: z.string().min(1, t.login.enterPassword), password: newPassword, confirm: z.string() })
  .refine((values) => values.password === values.confirm, { path: ["confirm"], error: t.resetPassword.mismatch });

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({ resolver: zodResolver(schema), defaultValues: { old: "", password: "", confirm: "" } });
  const change = useMutation({
    mutationFn: ({ old, password }: { old: string; password: string }) => changePassword(user!, old, password),
    onSuccess: () => {
      notify(t.changePassword.done);
      void queryClient.invalidateQueries({ queryKey: ["sessions"] });
      onClose();
    }
  });
  return (
    <Dialog title={t.generalSettings.changePassword} onClose={() => !change.isPending && onClose()}>
      <form className="mt-3 space-y-4" onSubmit={handleSubmit((values) => change.mutate(values))}>
        <p className="text-sm leading-6 text-muted">{t.changePassword.note}</p>
        {/* Lets password managers update the right entry */}
        <input type="email" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        <FormField
          {...register("old")}
          label={t.changePassword.old}
          type="password"
          autoComplete="current-password"
          error={errors.old?.message}
        />
        <FormField
          {...register("password")}
          label={t.resetPassword.password}
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint={t.common.passwordHint}
        />
        <FormField
          {...register("confirm")}
          label={t.resetPassword.confirm}
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
        />
        {change.error && (
          <p role="alert" className="alert text-danger">
            {toErrorMessage(change.error)}
          </p>
        )}
        <button disabled={change.isPending} className="btn btn-primary w-full">
          {change.isPending ? t.twoStep.checking : t.resetPassword.change}
        </button>
        <Link to="/reset-password" className="block text-center text-sm text-muted hover:text-ink">
          {t.changePassword.forgot}
        </Link>
      </form>
    </Dialog>
  );
}

export function PasswordRow() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
      <dt className="w-32 text-muted">{t.common.password}</dt>
      <dd className="flex min-w-0 flex-1 items-center justify-end">
        <button onClick={() => setIsOpen(true)} className="btn h-9">
          {t.generalSettings.changePassword}
        </button>
        {isOpen && <PasswordDialog onClose={() => setIsOpen(false)} />}
      </dd>
    </div>
  );
}
