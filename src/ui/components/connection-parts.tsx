import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Eye, EyeOff } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { saveKey } from "../../lib/connection";
import { notify } from "../../lib/notify";
import { useResendConfig } from "../../lib/use-resend-config";
import { ConfirmEmail } from "./confirm-email";
import { FormField } from "./form-field";
import { t } from "../../lib/i18n";

function OutsideLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-4"
    >
      {children}
      <ExternalLink size={14} aria-hidden />
      <span className="sr-only">{t.common.newTab}</span>
    </a>
  );
}

export const ResendLink = ({ path, children }: { path: string; children: ReactNode }) => (
  <OutsideLink href={`https://resend.com/${path}`}>{children}</OutsideLink>
);

export const NumberedStep = ({ number, title, children }: { number: number; title: string; children?: ReactNode }) => (
  <li className="flex gap-3 text-sm">
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-selected text-xs font-bold"
    >
      {number}
    </span>
    <div className="min-w-0 flex-1">
      <p className="leading-6 font-medium wrap-anywhere">{title}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  </li>
);

export function CopyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 border-line py-1.5 pr-1.5 pl-4">
      <dt className="w-20 shrink-0 text-xs text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 font-mono text-xs break-all">{value}</dd>
      <dd>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => notify(t.connectionParts.copied(label)),
              () => notify(t.connectionParts.copyFailed)
            )
          }
          aria-label={t.connectionParts.copy(label)}
          title={t.connectionParts.copyShort}
          className="icon-btn"
        >
          <Copy size={16} />
        </button>
      </dd>
    </div>
  );
}

export function KeyForm({
  submitLabel = t.common.next,
  onSaved,
  onCancel
}: {
  submitLabel?: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [isShown, setIsShown] = useState(false);
  const { user } = useAuth();
  const { config } = useResendConfig();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveKey(apiKey.trim()),
    onSuccess: (saved) => {
      queryClient.setQueryData(["resend-config", user?.id], saved);
      for (const key of ["connection", "domain-choices"]) queryClient.removeQueries({ queryKey: [key, user?.id] });
      onSaved();
    }
  });
  if (user && !user.emailVerified && !config?.hasApiKey) return <ConfirmEmail />;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
      className="space-y-5"
    >
      <p className="rounded-lg bg-hover px-3 py-2.5 text-sm leading-6">{t.common.unofficial}</p>
      <ol className="space-y-6">
        <NumberedStep number={1} title={t.connectionParts.openKeys}>
          <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer" className="btn">
            {t.connectionParts.openResend}
            <ExternalLink size={15} aria-hidden />
            <span className="sr-only">{t.common.newTab}</span>
          </a>
        </NumberedStep>
        <NumberedStep number={2} title={t.connectionParts.createKey}>
          <p className="leading-6 text-muted">
            {t.connectionParts.permissionBefore}
            <strong className="text-ink">Full access</strong>
            {t.connectionParts.permissionAfter}
          </p>
        </NumberedStep>
        <NumberedStep number={3} title={t.connectionParts.pasteKey}>
          <FormField
            label={t.connectionParts.apiKey}
            type={isShown ? "text" : "password"}
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="re_..."
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            error={save.error ? toErrorMessage(save.error) : undefined}
            hint={t.connectionParts.keyHint}
            action={
              <button
                type="button"
                onClick={() => setIsShown(!isShown)}
                aria-label={isShown ? t.connectionParts.hideKey : t.connectionParts.showKey}
                title={isShown ? t.connectionParts.hide : t.connectionParts.show}
                className="icon-btn"
              >
                {isShown ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            }
          />
        </NumberedStep>
      </ol>
      <div className="flex gap-2 pl-9">
        <button disabled={save.isPending} className="btn btn-primary px-6">
          {save.isPending ? t.common.checking : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn">
            {t.common.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
