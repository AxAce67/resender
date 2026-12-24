import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { unfinishedDomains, useConnection } from "../../lib/connection";
import { useLabels } from "../../lib/labels";
import { emptyFolder, listFolder, listLabeled, listStarred, refreshMails } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { useMailboxes } from "../../lib/mailboxes";
import { isSetupPostponed, resumePath } from "../../lib/setup";
import { useResendConfig } from "../../lib/use-resend-config";
import { ConfirmDialog } from "../components/confirm-dialog";
import { MailboxSelect } from "../components/mailbox-select";
import { MailWorkspace } from "../components/mail-workspace";
import { NotifyInvite } from "../components/notify-invite";
import { SetupNotice } from "../components/setup-notice";

const folders: Record<string, { title: string; empty: string }> = {
  inbox: { title: "受信トレイ", empty: "受信トレイは空です。" },
  starred: { title: "スター付き", empty: "大事なメールにスターを付けると、ここに集まります。" },
  snoozed: { title: "スヌーズ中", empty: "時間が来るまで隠しておきたいメールを、スヌーズできます。" },
  sent: { title: "送信済み", empty: "送信したメールはまだありません。" },
  archive: { title: "アーカイブ", empty: "受信トレイから片付けたメールが、ここに入ります。" },
  spam: {
    title: "迷惑メール",
    empty: "ブロックした差出人や、怪しいところのあるメールが、ここに入ります。"
  },
  trash: { title: "ゴミ箱", empty: "ゴミ箱は空です。" }
};

function EmptyFolder({ folder, title }: { folder: "trash" | "spam"; title: string }) {
  const queryClient = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-2 text-xs text-muted">
      <p>自動では消えません。</p>
      <button onClick={() => setIsAsking(true)} className="btn h-8 px-3 text-xs">
        {title}を空にする
      </button>
      {isAsking && (
        <ConfirmDialog
          title={`${title}を空にしますか？`}
          action="すべて削除する"
          busyLabel="削除中..."
          onClose={() => setIsAsking(false)}
          onConfirm={async () => {
            await emptyFolder(folder).finally(() => refreshMails(queryClient));
            notify(`${title}を空にしました`);
          }}
        >
          <p>{title}のメールと添付ファイルを、すべての受信箱の分まで完全に削除します。元に戻せません。</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export function MailboxPage({ folder: fixedFolder }: { folder?: string }) {
  const { user } = useAuth();
  const { id: labelId = "" } = useParams();
  const { data: labels } = useLabels();
  const [searchParams, setSearchParams] = useSearchParams();
  const { mailboxes } = useMailboxes();
  const mailboxId = mailboxes.find(({ id }) => id === searchParams.get("box"))?.id ?? "";
  const folder = fixedFolder ?? "label";
  const { config, canReceive } = useResendConfig();
  const query = useQuery({
    queryKey: ["emails", user?.id, folder, labelId, mailboxId],
    enabled: Boolean(user),
    queryFn: () =>
      folder === "label"
        ? listLabeled(user!.id, labelId, mailboxId)
        : folder === "starred"
          ? listStarred(user!.id, mailboxId)
          : listFolder(user!.id, folder, mailboxId),
    refetchInterval: 60_000
  });
  const mails = (query.data ?? []).filter((mail) => {
    if (folder !== "starred" && folder !== "label") return mail.folder === folder;
    if (mail.folder === "trash" || mail.folder === "spam") return false;
    return folder === "starred" ? mail.is_starred : Boolean(mail.labels?.includes(labelId));
  });

  const isEmptyInbox = folder === "inbox" && Boolean(query.data) && !mails.length;
  const { data: connection } = useConnection(isEmptyInbox && canReceive);
  const unfinished = unfinishedDomains(connection);

  if (isEmptyInbox && config && !config.mailboxes.length && !isSetupPostponed(user!.id)) {
    return <Navigate to="/mailboxes/new" replace />;
  }
  if (isEmptyInbox && config && unfinished.length > 0 && unfinished.length === config.domains.length) {
    return (
      <SetupNotice
        title="メールが届くまで、あと少しです"
        description={`${unfinished[0]} のDNSの設定が残っています。登録が済んでいれば、確認が終わるのを待つだけです。`}
        to={resumePath(unfinished[0], config.mailboxes)}
        action="設定を続ける"
      />
    );
  }
  if (isEmptyInbox && config && !canReceive) {
    return (
      <SetupNotice
        title="Resendとつなぐと、ここにメールが届きます"
        description="ResendのAPIキーと、使いたいアドレスを用意してください。残りは画面の案内どおりに進めれば終わります。"
      />
    );
  }

  const { title, empty } = folders[folder] ?? {
    title: labels?.find(({ $id }) => $id === labelId)?.name ?? "ラベル",
    empty: "このラベルの付いたメールはありません。"
  };
  return (
    <MailWorkspace
      key={folder + labelId + mailboxId}
      title={title}
      scope={
        <MailboxSelect
          label="受信箱で絞り込む"
          allLabel="すべて"
          value={mailboxId}
          onChange={(id) => setSearchParams(id ? { box: id } : {})}
        />
      }
      empty={empty}
      note={
        folder === "inbox"
          ? canReceive && <NotifyInvite />
          : (folder === "trash" || folder === "spam") &&
            mails.length > 0 && <EmptyFolder folder={folder} title={title} />
      }
      mails={mails}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      onRefresh={() => void query.refetch()}
    />
  );
}
