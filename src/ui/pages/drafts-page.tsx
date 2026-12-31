import { lazy, Suspense } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { listDrafts, type SavedDraft } from "../../lib/drafts";
import { formatListDate, parseAddress, splitAddresses } from "../../lib/format";
import { keepSameList, usePaging } from "../../lib/use-paging";
import { Avatar } from "../components/avatar";
import { discardDraft } from "../../lib/discard-draft";
import { t } from "../../lib/i18n";

const Composer = lazy(() => import("../components/composer").then(({ Composer }) => ({ default: Composer })));

export function DraftsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get("open");
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { limit, showMore } = usePaging(user?.id ?? "");
  const queryKey = ["drafts", user?.id, limit];
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey,
    enabled: Boolean(user),
    placeholderData: keepSameList(queryKey),
    queryFn: () => listDrafts(user!.id, limit)
  });

  function onDiscard(draft: SavedDraft) {
    queryClient.setQueryData<SavedDraft[]>(queryKey, (rows) => rows?.filter((row) => row.id !== draft.id));
    void discardDraft(queryClient, draft.id, draft);
  }

  const setOpen = (id: string | null) => setSearchParams(id ? { open: id } : {});
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
      <section
        aria-label={t.common.drafts}
        className={`min-h-0 flex-col border-line lg:flex lg:border-r ${openId ? "hidden" : "flex"}`}
      >
        <div className="flex h-13 shrink-0 items-center border-b border-line px-5">
          <h1 className="text-base font-bold">{t.common.drafts}</h1>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-2 pb-24 lg:pb-2">
          {isLoading && <p className="p-5 text-sm text-muted">{t.common.loading}</p>}
          {error && (
            <p className="alert m-4 text-danger">
              {t.draftsPage.failed} {toErrorMessage(error)}
            </p>
          )}
          {data?.length === 0 && (
            <p className="px-6 py-20 text-center text-sm leading-relaxed text-muted">{t.draftsPage.empty}</p>
          )}
          <ul>
            {data?.map((draft) => {
              const isOpen = draft.id === openId;
              const names = splitAddresses(draft.to)
                .filter((address) => address.trim())
                .map((address) => parseAddress(address).name);
              return (
                <li
                  key={draft.id}
                  className={`group relative mx-2 flex gap-3 rounded-lg px-3 py-3 ${isOpen ? "bg-selected" : "hover:bg-hover"}`}
                >
                  <Link
                    to={`/drafts?${new URLSearchParams({ open: draft.id })}`}
                    aria-label={t.draftsPage.open(draft.subject || t.common.noSubject)}
                    aria-current={isOpen || undefined}
                    className="absolute inset-0 focus-visible:-outline-offset-2"
                  />
                  <Avatar name={names[0] ?? "?"} />
                  <div className="pointer-events-none min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className={`truncate text-sm ${names.length ? "font-medium" : "text-muted"}`}>
                        {names.join(", ") || t.draftsPage.noRecipient}
                      </p>
                      <time dateTime={draft.updatedAt} className="ml-auto shrink-0 text-xs text-muted">
                        {formatListDate(draft.updatedAt)}
                      </time>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-muted">{draft.subject || t.common.noSubject}</p>
                    <div className="mt-0.5 flex h-5 items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-xs leading-5 text-muted">
                        {draft.body.trim().slice(0, 120) || t.mailList.noText}
                      </p>
                      {draft.attachments.some(({ isInline }) => !isInline) && (
                        <Paperclip size={14} aria-label={t.common.hasAttachment} className="shrink-0 text-muted" />
                      )}
                      {!isOpen && (
                        <button
                          onClick={() => onDiscard(draft)}
                          aria-label={t.draftsPage.discard(draft.subject || t.common.noSubject)}
                          title={t.draftsPage.discardShort}
                          className="pointer-events-auto relative -m-1.5 shrink-0 p-1.5 text-muted hover:text-ink"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {data && data.length >= limit && (
            <button onClick={showMore} disabled={isFetching} className="btn mx-auto mt-4 flex">
              {isFetching ? t.common.loading : t.mailList.showMore}
            </button>
          )}
        </div>
      </section>
      <div className={`min-h-0 min-w-0 ${openId ? "" : "hidden lg:block"}`}>
        {openId ? (
          <Suspense fallback={<p className="p-6 text-sm text-muted">{t.common.loading}</p>}>
            <Composer
              key={openId}
              draftId={openId}
              emailId={null}
              mailboxId={null}
              mode="reply"
              onLeave={() => setOpen(null)}
            />
          </Suspense>
        ) : (
          Boolean(data?.length) && (
            <p className="flex h-full items-center justify-center p-6 text-sm text-muted">{t.draftsPage.pick}</p>
          )
        )}
      </div>
    </div>
  );
}
