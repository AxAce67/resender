import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { deleteMailbox, describeMailbox, reassignMails, type Mailbox } from "../../lib/mailboxes";
import { unfinishedDomains, useConnection } from "../../lib/connection";
import { notify } from "../../lib/notify";
import { useResendConfig } from "../../lib/use-resend-config";
import { Dialog } from "../components/dialog";
import { MailboxForm } from "../components/mailbox-form";
import { EmptyNote, SettingsSection } from "./section";
import { t } from "../../lib/i18n";

function DeleteMailbox({ mailbox, onClose }: { mailbox: Mailbox; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteMailbox(mailbox.id),
    onSuccess: (saved) => {
      queryClient.setQueryData(["resend-config", user?.id], saved);
      notify(t.mailboxSettings.deleted);
      void reassignMails(queryClient);
      onClose();
    }
  });
  return (
    <Dialog title={t.mailboxSettings.deleteTitle(mailbox.name)} onClose={onClose}>
      <p className="mt-3 text-sm leading-6 text-muted">{t.mailboxSettings.deleteText}</p>
      {remove.error && <p className="alert mt-4 text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          {t.common.cancel}
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          {t.mailboxSettings.deleteAction}
        </button>
      </div>
    </Dialog>
  );
}

export function MailboxSettings() {
  const queryClient = useQueryClient();
  const { config, canSend, isLoading, error } = useResendConfig();
  const { data: connection } = useConnection();
  const unfinished = unfinishedDomains(connection);
  const [editing, setEditing] = useState<Mailbox | null>(null);
  const [deleting, setDeleting] = useState<Mailbox | null>(null);
  const reassign = useMutation({
    mutationFn: () => reassignMails(queryClient),
    onSuccess: (changed) => {
      if (!changed) notify(t.mailboxSettings.nothingToSort);
    }
  });

  if (editing && config) {
    return (
      <SettingsSection title={t.mailboxSettings.editTitle}>
        <MailboxForm
          config={config}
          mailbox={editing}
          submitLabel={t.mailboxSettings.save}
          onSaved={() => {
            notify(t.mailboxSettings.saved);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection
      title={t.mailboxSettings.title}
      description={t.mailboxSettings.text}
      action={
        canSend && (
          <Link to="/mailboxes/new" className="btn btn-primary">
            <Plus size={17} />
            {t.common.addMailbox}
          </Link>
        )
      }
    >
      {isLoading && <p className="text-sm text-muted">{t.common.loading}</p>}
      {error && (
        <p className="alert text-danger">
          {t.common.settingsFailed} {toErrorMessage(error)}
        </p>
      )}
      {config && !canSend && (
        <EmptyNote>
          {t.mailboxSettings.firstBefore}
          <Link to="/mailboxes/new" className="font-medium text-ink underline underline-offset-4">
            {t.mailboxSettings.firstLink}
          </Link>
          {t.mailboxSettings.firstAfter}
        </EmptyNote>
      )}
      {config && canSend && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {config.mailboxes.map((mailbox, index) => (
              <li key={mailbox.id} className="flex items-center gap-1 border-line py-3 pr-2 pl-4 text-sm">
                <div className="min-w-0 flex-1 leading-6">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="truncate">{mailbox.name}</span>
                    {index === 0 && config.mailboxes.length > 1 && (
                      <span className="shrink-0 rounded-full bg-selected px-2 text-[0.6875rem] leading-5">
                        {t.mailboxSettings.isDefault}
                      </span>
                    )}
                  </p>
                  <p className="wrap-anywhere text-muted">{describeMailbox(mailbox)}</p>
                </div>
                {unfinished.includes(mailbox.domain) && (
                  <Link
                    to={`/mailboxes/new?${new URLSearchParams({ step: "dns", domain: mailbox.domain, box: mailbox.id })}`}
                    aria-label={t.mailboxSettings.continueSetup(mailbox.name)}
                    className="btn h-8"
                  >
                    {t.common.continueSetup}
                  </Link>
                )}
                <button
                  onClick={() => setEditing(mailbox)}
                  aria-label={t.mailboxSettings.edit(mailbox.name)}
                  title={t.common.edit}
                  className="icon-btn"
                >
                  <Pencil size={17} />
                </button>
                {config.mailboxes.length > 1 && (
                  <button
                    onClick={() => setDeleting(mailbox)}
                    aria-label={t.mailboxSettings.delete(mailbox.name)}
                    title={t.common.delete}
                    className="icon-btn"
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {config.mailboxes.length > 1 && (
            <button disabled={reassign.isPending} onClick={() => reassign.mutate()} className="btn mt-6">
              {reassign.isPending ? t.mailboxSettings.sorting : t.mailboxSettings.sort}
            </button>
          )}
        </>
      )}
      {deleting && <DeleteMailbox mailbox={deleting} onClose={() => setDeleting(null)} />}
    </SettingsSection>
  );
}
