import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import type { ResendConfig } from "../../lib/mail";
import { describeMailbox, saveMailbox, type Mailbox } from "../../lib/mailboxes";
import { Avatar } from "./avatar";
import { FormField } from "./form-field";
import { t } from "../../lib/i18n";

export type MailboxValues = Omit<Mailbox, "id"> & { isDefault: boolean };

export function MailboxForm({
  config,
  mailbox,
  draft,
  onDraft,
  isShort = false,
  submitLabel,
  onSaved,
  onCancel
}: {
  config: ResendConfig;
  mailbox: Mailbox;
  draft?: Partial<MailboxValues>;
  onDraft?: (values: Partial<MailboxValues>) => void;
  isShort?: boolean;
  submitLabel: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isFirst = mailbox.id === config.mailboxes[0].id;
  const { register, handleSubmit, control } = useForm<MailboxValues>({
    defaultValues: {
      ...mailbox,
      isDefault: isFirst,
      ...Object.fromEntries(Object.entries(draft ?? {}).filter(([, value]) => value !== undefined))
    }
  });
  const { local, domain } = mailbox;
  const [isOpen, setIsOpen] = useState(!isShort || Boolean(draft?.signature || mailbox.signature));
  const values = useWatch({ control });
  const { senderLocal, senderName, signature } = values;
  useEffect(() => {
    const { name, senderLocal, senderName, signature, isDefault } = values;
    onDraft?.({ name, senderLocal, senderName, signature, isDefault });
  }, [values, onDraft]);
  const save = useMutation({
    mutationFn: (values: MailboxValues) => saveMailbox({ ...values, id: mailbox.id }),
    onSuccess: (saved) => {
      queryClient.setQueryData(["resend-config", user?.id], saved);
      onSaved();
    }
  });
  const fallback = user?.email.split("@")[0] || "noreply";
  const address = `${local || senderLocal?.trim() || fallback}@${domain}`;
  const shownName = senderName?.trim() || address;

  return (
    <form className="space-y-6" onSubmit={handleSubmit((values) => save.mutate(values))}>
      {!isShort && (
        <>
          <FormField
            {...register("name")}
            label={t.mailboxForm.name}
            required
            maxLength={40}
            placeholder={t.mailboxForm.namePlaceholder}
          />
          <div>
            <p className="mb-1.5 text-sm font-medium">{t.mailboxForm.receives}</p>
            <p className="text-sm wrap-anywhere text-muted">{describeMailbox(mailbox)}</p>
          </div>
        </>
      )}
      <div className={isShort ? "space-y-6" : "space-y-6 border-t border-line pt-6"}>
        <FormField
          {...register("senderName")}
          label={t.mailboxForm.senderName}
          maxLength={78}
          autoComplete="name"
          placeholder={t.mailboxForm.senderPlaceholder}
        />
        {!local && !isShort && (
          <FormField
            {...register("senderLocal")}
            label={t.mailboxForm.localPart}
            maxLength={64}
            autoCapitalize="none"
            spellCheck={false}
            placeholder={fallback}
            hint={t.mailboxForm.localPartHint}
          />
        )}
        {isOpen ? (
          <>
            {isShort && (
              <FormField
                {...register("name")}
                label={t.mailboxForm.name}
                required
                maxLength={40}
                placeholder={t.mailboxForm.namePlaceholder}
              />
            )}
            <div>
              <label htmlFor="signature" className="mb-1.5 block text-sm font-medium">
                {t.mailboxForm.signature}
              </label>
              <textarea
                {...register("signature")}
                id="signature"
                rows={4}
                maxLength={2000}
                className="field h-auto py-2.5 leading-6"
              />
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="text-sm text-muted underline underline-offset-4 hover:text-ink"
          >
            {t.mailboxForm.more}
          </button>
        )}
        <figure>
          <figcaption className="mb-1.5 text-sm font-medium">{t.mailboxForm.preview}</figcaption>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <div className="flex items-center gap-3">
              <Avatar name={shownName} />
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold">{shownName}</p>
                {shownName !== address && <p className="truncate text-xs text-muted">{address}</p>}
              </div>
            </div>
            {isOpen && (
              <p className="mt-4 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
                <span className="text-muted">{t.mailboxForm.previewBody}</span>
                {signature?.trim() && `\n\n${signature.trimEnd()}`}
              </p>
            )}
          </div>
        </figure>
      </div>
      {!isFirst && isOpen && (
        <label className="flex items-center gap-2.5 text-sm">
          <input type="checkbox" {...register("isDefault")} className="size-4" />
          {t.mailboxForm.isDefault}
        </label>
      )}
      {save.error && <p className="alert text-danger">{toErrorMessage(save.error)}</p>}
      <div className="flex gap-2">
        <button disabled={save.isPending} className="btn btn-primary px-6">
          {save.isPending ? t.common.saving : submitLabel}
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
