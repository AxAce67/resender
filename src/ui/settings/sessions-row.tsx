import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Models } from "appwrite";
import { account, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isDemo } from "../../lib/demo-mode";
import { formatShortDateTime } from "../../lib/format";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";
import { Dialog } from "../components/dialog";

const nameOf = ({ clientName, osName }: Models.Session) =>
  [clientName, osName].filter(Boolean).join(" / ") || t.sessions.unknown;

export function SessionsRow() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["sessions", user?.id],
    queryFn: async () => {
      const { sessions } = await account.listSessions();
      return sessions.sort((a, b) => Number(b.current) - Number(a.current) || b.$createdAt.localeCompare(a.$createdAt));
    },
    enabled: Boolean(user) && !isDemo
  });
  const end = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((sessionId) => account.deleteSession({ sessionId }))),
    onSuccess: () => notify(t.sessions.ended),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["sessions"] })
  });
  const others = data?.filter(({ current }) => !current) ?? [];
  const problem = error ?? end.error;

  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-line px-4 py-3">
      <dt className="w-32 text-muted">{t.sessions.title}</dt>
      <dd className="flex min-w-0 flex-1 basis-48 items-center justify-end gap-2">
        <span className="mr-auto">{data && t.sessions.count(data.length)}</span>
        <button onClick={() => setIsOpen(true)} className="btn h-9">
          {t.sessions.view}
        </button>
        {isOpen && (
          <Dialog title={t.sessions.title} onClose={() => setIsOpen(false)}>
            <ul className="mt-2 divide-y divide-line text-sm">
              {data?.map((session) => (
                <li key={session.$id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 leading-6">
                    <p className="font-bold wrap-anywhere">{nameOf(session)}</p>
                    <p className="text-xs leading-5 text-muted">
                      {[session.countryName, t.sessions.since(formatShortDateTime(session.$createdAt))]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {session.current ? (
                    <span className="shrink-0 text-xs text-muted">{t.sessions.current}</span>
                  ) : (
                    <button
                      disabled={end.isPending}
                      onClick={() => end.mutate([session.$id])}
                      className="btn h-9 shrink-0 px-3 text-xs"
                    >
                      {t.sessions.end}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {problem && (
              <p role="alert" className="alert mt-2 text-danger">
                {toErrorMessage(problem)}
              </p>
            )}
            <p className="mt-2 text-xs leading-5 text-muted">{t.sessions.note}</p>
            {others.length > 1 && (
              <button
                disabled={end.isPending}
                onClick={() => end.mutate(others.map(({ $id }) => $id))}
                className="btn mt-4 w-full"
              >
                {t.sessions.endOthers}
              </button>
            )}
          </Dialog>
        )}
      </dd>
    </div>
  );
}
