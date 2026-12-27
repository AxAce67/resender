import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { searchEmails } from "../../lib/mail";
import { useMailStore } from "../../lib/mail-store";
import { useMailboxes } from "../../lib/mailboxes";
import { describeFilters, hasSearch, readSearch, searchPath } from "../../lib/search";
import { keepSameList, usePaging } from "../../lib/use-paging";
import { MailWorkspace } from "../components/mail-workspace";
import { t } from "../../lib/i18n";

export function SearchPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const { mailboxes } = useMailboxes();
  const filters = readSearch(searchParams);
  const isActive = hasSearch(filters);
  const key = searchPath(filters);
  const { limit, showMore } = usePaging(key);
  const queryKey = ["emails", user?.id, "search", key, limit];
  const query = useQuery({
    queryKey,
    placeholderData: keepSameList(queryKey),
    enabled: Boolean(user && isActive),
    queryFn: () => searchEmails(user!.id, filters, new URLSearchParams(window.location.search).get("open"), limit)
  });
  const store = useMailStore();
  // A new browser gets the newest mail first
  const isPreparing = isActive && !store.isReady && store.total > store.done;
  const chips = describeFilters(filters, mailboxes);

  return (
    <MailWorkspace
      key={key}
      title={filters.text ? t.searchPage.titleFor(filters.text) : isActive ? t.searchPage.title : t.common.search}
      note={
        <>
          {isPreparing && (
            <p role="status" className="border-b border-line px-5 py-2.5 text-xs leading-5 text-muted">
              {t.searchPage.preparing(store.done, store.total)}
            </p>
          )}
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-2.5 text-xs">
              {chips.map(({ label, rest }) => (
                <Link
                  key={label}
                  to={searchPath(rest)}
                  aria-label={t.searchPage.removeFilter(label)}
                  className="flex h-7 max-w-full items-center gap-1.5 rounded-full bg-hover pr-2 pl-3 font-medium hover:text-ink"
                >
                  <span className="truncate">{label}</span>
                  <X size={13} className="shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </>
      }
      empty={isActive ? t.searchPage.noResults : t.searchPage.start}
      mails={query.data ?? []}
      isLoading={query.isLoading || (isActive && !store.isReady && !query.data?.length)}
      isFetching={query.isFetching}
      error={query.error}
      expandMails
      onRefresh={() => void query.refetch()}
      onMore={query.isPlaceholderData || (query.data?.length ?? 0) >= limit ? showMore : undefined}
      isLoadingMore={query.isPlaceholderData}
    />
  );
}
