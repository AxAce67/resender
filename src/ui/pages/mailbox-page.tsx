import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { unfinishedDomains, useConnection } from "../../lib/connection";
import { useLabels } from "../../lib/labels";
import { emptyFolder, listFolder, listLabeled, listStarred, refreshAfterDeleting } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { useMailboxes } from "../../lib/mailboxes";
import { isSetupPostponed, resumePath } from "../../lib/setup";
import { keepSameList, usePaging } from "../../lib/use-paging";
import { useResendConfig } from "../../lib/use-resend-config";
import { ConfirmDialog } from "../components/confirm-dialog";
import { MailboxSelect } from "../components/mailbox-select";
import { MailWorkspace } from "../components/mail-workspace";
import { NotifyInvite } from "../components/notify-invite";
import { SetupNotice } from "../components/setup-notice";
import { VacationNotice } from "../components/vacation-notice";
import { t } from "../../lib/i18n";

const folders: Record<string, { title: string; empty: string }> = {
  inbox: { title: t.common.inbox, empty: t.folders.inboxEmpty },
  starred: { title: t.common.starred, empty: t.folders.starredEmpty },
  snoozed: { title: t.common.snoozed, empty: t.folders.snoozedEmpty },
  sent: { title: t.common.sent, empty: t.folders.sentEmpty },
  archive: { title: t.common.archive, empty: t.folders.archiveEmpty },
  spam: {
    title: t.common.spam,
    empty: t.folders.spamEmpty
  },
  trash: { title: t.common.trash, empty: t.folders.trashEmpty }
};

function EmptyFolder({ folder, title }: { folder: "trash" | "spam"; title: string }) {
  const queryClient = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-2 text-xs text-muted">
      <p>{t.folders.keptForever}</p>
      <button onClick={() => setIsAsking(true)} className="btn h-8 px-3 text-xs">
        {t.folders.empty(title)}
      </button>
      {isAsking && (
        <ConfirmDialog
          title={t.folders.emptyTitle(title)}
          action={t.folders.emptyAction}
          busyLabel={t.common.deleting}
          onClose={() => setIsAsking(false)}
          onConfirm={async () => {
            await emptyFolder(folder).finally(() => refreshAfterDeleting(queryClient));
            notify(t.folders.emptied(title));
          }}
        >
          <p>{t.folders.emptyText(title)}</p>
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
  const { limit, showMore } = usePaging(folder + labelId + mailboxId);
  const queryKey = ["emails", user?.id, folder, labelId, mailboxId, limit];
  const query = useQuery({
    queryKey,
    placeholderData: keepSameList(queryKey),
    enabled: Boolean(user),
    queryFn: () =>
      folder === "label"
        ? listLabeled(user!.id, labelId, mailboxId, limit)
        : folder === "starred"
          ? listStarred(user!.id, mailboxId, limit)
          : listFolder(user!.id, folder, mailboxId, limit),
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
        title={t.folders.almostTitle}
        description={t.folders.almostText(unfinished[0])}
        to={resumePath(unfinished[0], config.mailboxes)}
        action={t.common.continueSetup}
      />
    );
  }
  if (isEmptyInbox && config && !canReceive) {
    return <SetupNotice title={t.folders.connectTitle} description={t.common.connectText} />;
  }

  const { title, empty } = folders[folder] ?? {
    title: labels?.find(({ $id }) => $id === labelId)?.name ?? t.common.labels,
    empty: t.folders.labelEmpty
  };
  return (
    <MailWorkspace
      key={folder + labelId + mailboxId}
      title={title}
      scope={
        <MailboxSelect
          label={t.folders.filterByMailbox}
          allLabel={t.common.all}
          value={mailboxId}
          onChange={(id) => setSearchParams(id ? { box: id } : {})}
        />
      }
      empty={empty}
      note={
        folder === "inbox"
          ? canReceive && (
              <>
                <VacationNotice />
                <NotifyInvite />
              </>
            )
          : (folder === "trash" || folder === "spam") &&
            mails.length > 0 && <EmptyFolder folder={folder} title={title} />
      }
      mails={mails}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      onRefresh={() => void query.refetch()}
      onMore={query.isPlaceholderData || (query.data?.length ?? 0) >= limit ? showMore : undefined}
      isLoadingMore={query.isPlaceholderData}
    />
  );
}
