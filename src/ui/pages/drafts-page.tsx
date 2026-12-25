import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { listDrafts, type SavedDraft } from "../../lib/drafts";
import { formatListDate, parseAddress, splitAddresses } from "../../lib/format";
import { Avatar } from "../components/avatar";
import { discardDraft } from "../../lib/discard-draft";
import { t } from "../../lib/i18n";

export function DraftsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["drafts", user?.id];
  const { data, isLoading, error } = useQuery({
    queryKey,
    enabled: Boolean(user),
    queryFn: () => listDrafts(user!.id)
  });

  function onDiscard(draft: SavedDraft) {
    queryClient.setQueryData<SavedDraft[]>(queryKey, (rows) => rows?.filter((row) => row.id !== draft.id));
    void discardDraft(queryClient, draft.id, draft);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-13 shrink-0 items-center border-b border-line px-5">
        <h1 className="text-base font-bold">{t.common.drafts}</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-24 lg:pb-0">
        {isLoading && <p className="p-5 text-sm text-muted">{t.common.loading}</p>}
        {error && (
          <p className="alert m-4 text-danger">
            {t.draftsPage.failed} {toErrorMessage(error)}
          </p>
        )}
        {data?.length === 0 && <p className="px-6 py-20 text-center text-sm text-muted">{t.draftsPage.empty}</p>}
        <ul>
          {data?.map((draft) => (
            <li
              key={draft.id}
              className="relative flex items-center gap-3 border-b border-line px-5 py-3.5 hover:bg-hover/60"
            >
              <Link
                to={`/compose?${new URLSearchParams({ draft: draft.id })}`}
                aria-label={t.draftsPage.open(draft.subject || t.common.noSubject)}
                className="absolute inset-0 focus-visible:-outline-offset-2"
              />
              <Avatar name={parseAddress(splitAddresses(draft.to)[0]).name || "?"} />
              <div className="pointer-events-none min-w-0 flex-1">
                <p className="truncate text-sm">
                  {draft.to.replace(/,\s*$/, "") || <span className="text-muted">{t.draftsPage.noRecipient}</span>}
                </p>
                <p className="mt-0.5 truncate text-sm">
                  <span className="font-semibold">{draft.subject || t.common.noSubject}</span>
                  <span className="ml-2 text-xs text-muted">{draft.body.trim().slice(0, 120)}</span>
                </p>
              </div>
              {draft.attachments.some(({ isInline }) => !isInline) && (
                <Paperclip size={14} aria-label={t.common.hasAttachment} className="shrink-0 text-muted" />
              )}
              <time dateTime={draft.updatedAt} className="shrink-0 text-xs text-muted">
                {formatListDate(draft.updatedAt)}
              </time>
              <button
                onClick={() => onDiscard(draft)}
                aria-label={t.draftsPage.discard(draft.subject || t.common.noSubject)}
                title={t.draftsPage.discardShort}
                className="icon-btn relative"
              >
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
