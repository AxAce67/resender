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

function DeleteMailbox({ mailbox, onClose }: { mailbox: Mailbox; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteMailbox(mailbox.id),
    onSuccess: (saved) => {
      queryClient.setQueryData(["resend-config", user?.id], saved);
      notify("受信箱を削除しました");
      void reassignMails(queryClient);
      onClose();
    }
  });
  return (
    <Dialog title={`「${mailbox.name}」を削除しますか？`} onClose={onClose}>
      <p className="mt-3 text-sm leading-6 text-muted">
        届いたメールは消えません。「受信トレイ」や、同じドメインのほかの受信箱で読めます。差出人の名前と署名は消えます。
      </p>
      {remove.error && <p className="alert mt-4 text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          やめる
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          受信箱を削除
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
      if (!changed) notify("分け直すメールはありませんでした");
    }
  });

  if (editing && config) {
    return (
      <SettingsSection title="受信箱を編集">
        <MailboxForm
          config={config}
          mailbox={editing}
          submitLabel="受信箱を保存"
          onSaved={() => {
            notify("受信箱を保存しました");
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection
      title="受信箱と差出人"
      description="アドレスごとに受信箱を分け、それぞれに差出人の名前と署名を決められます。どの受信箱のメールも、「受信トレイ」ではまとめて読めます。"
      action={
        canSend && (
          <Link to="/mailboxes/new" className="btn btn-primary">
            <Plus size={17} />
            受信箱を追加
          </Link>
        )
      }
    >
      {isLoading && <p className="text-sm text-muted">読み込み中...</p>}
      {error && <p className="alert text-danger">設定を取得できませんでした: {toErrorMessage(error)}</p>}
      {config && !canSend && (
        <EmptyNote>
          先に、
          <Link to="/mailboxes/new" className="font-medium text-ink underline underline-offset-4">
            Resendと接続
          </Link>
          してください。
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
                        いつも使う
                      </span>
                    )}
                  </p>
                  <p className="wrap-anywhere text-muted">{describeMailbox(mailbox)}</p>
                </div>
                {unfinished.includes(mailbox.domain) && (
                  <Link
                    to={`/mailboxes/new?${new URLSearchParams({ step: "dns", domain: mailbox.domain, box: mailbox.id })}`}
                    aria-label={`受信箱「${mailbox.name}」の設定を続ける`}
                    className="btn h-8"
                  >
                    設定を続ける
                  </Link>
                )}
                <button
                  onClick={() => setEditing(mailbox)}
                  aria-label={`受信箱「${mailbox.name}」を編集`}
                  title="編集"
                  className="icon-btn"
                >
                  <Pencil size={17} />
                </button>
                {config.mailboxes.length > 1 && (
                  <button
                    onClick={() => setDeleting(mailbox)}
                    aria-label={`受信箱「${mailbox.name}」を削除`}
                    title="削除"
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
              {reassign.isPending ? "分け直しています..." : "届いているメールを分け直す"}
            </button>
          )}
        </>
      )}
      {deleting && <DeleteMailbox mailbox={deleting} onClose={() => setDeleting(null)} />}
    </SettingsSection>
  );
}
