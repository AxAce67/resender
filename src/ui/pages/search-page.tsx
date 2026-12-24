import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { searchEmails, searchLimit } from "../../lib/mail";
import { useMailboxes } from "../../lib/mailboxes";
import { describeFilters, hasSearch, readSearch, searchPath } from "../../lib/search";
import { MailWorkspace } from "../components/mail-workspace";

export function SearchPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const { mailboxes } = useMailboxes();
  const filters = readSearch(searchParams);
  const isActive = hasSearch(filters);
  const key = searchPath(filters);
  const query = useQuery({
    queryKey: ["emails", user?.id, "search", key],
    enabled: Boolean(user && isActive),
    queryFn: () => searchEmails(user!.id, filters, new URLSearchParams(window.location.search).get("open"))
  });
  const chips = describeFilters(filters, mailboxes);
  const isCut = query.data?.length === searchLimit;

  return (
    <MailWorkspace
      key={key}
      title={filters.text ? `「${filters.text}」の検索結果` : isActive ? "検索結果" : "検索"}
      note={
        (chips.length > 0 || isCut) && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-2.5 text-xs">
            {chips.map(({ label, rest }) => (
              <Link
                key={label}
                to={searchPath(rest)}
                aria-label={`条件「${label}」を外す`}
                className="flex h-7 max-w-full items-center gap-1.5 rounded-full bg-hover pr-2 pl-3 font-medium hover:text-ink"
              >
                <span className="truncate">{label}</span>
                <X size={13} className="shrink-0" />
              </Link>
            ))}
            {isCut && <p className="w-full text-muted">新しい{searchLimit}通までを表示しています。</p>}
          </div>
        )
      }
      empty={
        isActive
          ? "一致するメールはありません。言葉を短くするか、条件を減らしてみてください。"
          : "上の検索欄に、件名、差出人、宛先、本文の言葉を入力してください。"
      }
      mails={query.data ?? []}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      expandMails
      onRefresh={() => void query.refetch()}
    />
  );
}
