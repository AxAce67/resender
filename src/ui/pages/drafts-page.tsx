import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { listDrafts, type SavedDraft } from "../../lib/drafts";
import { formatListDate } from "../../lib/format";
import { discardDraft } from "../../lib/discard-draft";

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
    void discardDraft(queryClient, user!.id, draft.id, draft);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-13 shrink-0 items-center border-b border-line px-5">
        <h1 className="text-base font-bold">下書き</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-24 lg:pb-0">
        {isLoading && <p className="p-5 text-sm text-muted">読み込み中...</p>}
        {error && <p className="alert m-4 text-danger">下書きを取得できませんでした: {toErrorMessage(error)}</p>}
        {data?.length === 0 && (
          <p className="px-6 py-20 text-center text-sm text-muted">書きかけのメールは、自動でここに保存されます。</p>
        )}
        <ul>
          {data?.map((draft) => (
            <li
              key={draft.id}
              className="relative flex items-center gap-3 border-b border-line px-5 py-3.5 hover:bg-hover/60"
            >
              <Link
                to={`/compose?${new URLSearchParams({ draft: draft.id })}`}
                aria-label={`下書き ${draft.subject || "(件名なし)"}`}
                className="absolute inset-0 focus-visible:-outline-offset-2"
              />
              <div className="pointer-events-none min-w-0 flex-1">
                <p className="truncate text-sm">{draft.to || <span className="text-muted">宛先なし</span>}</p>
                <p className="mt-0.5 truncate text-sm">
                  <span className="font-semibold">{draft.subject || "(件名なし)"}</span>
                  <span className="ml-2 text-xs text-muted">{draft.body.trim().slice(0, 120)}</span>
                </p>
              </div>
              {draft.attachments.some(({ isInline }) => !isInline) && (
                <Paperclip size={14} aria-label="添付あり" className="shrink-0 text-muted" />
              )}
              <time dateTime={draft.updatedAt} className="shrink-0 text-xs text-muted">
                {formatListDate(draft.updatedAt)}
              </time>
              <button
                onClick={() => onDiscard(draft)}
                aria-label={`下書き「${draft.subject || "(件名なし)"}」を破棄`}
                title="破棄"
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
