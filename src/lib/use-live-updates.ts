import { useEffect, useEffectEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createRealtime } from "./appwrite";
import type { Delivery } from "./deliveries";
import { notifyDesktop } from "./desktop-notify";
import { parseAddress } from "./format";
import { useAuth } from "./auth-context";
import type { Email } from "./mail";
import { catchUp, noteChange, onStoreChange, startMailStore } from "./mail-store";
import { openSummary } from "./open-rows";
import { notify } from "./notify";
import { notifySetupQuery } from "./notify-setup";
import { isPushOn } from "./push";
import { isUpdatingMail } from "./use-mail-actions";
import { t } from "./i18n";
import { databaseId } from "./place";

export function useLiveUpdates() {
  const userId = useAuth().user!.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const open = useEffectEvent((path: string) => void navigate(path));

  useEffect(() => {
    // Let the first page appear before fetching everything for the search
    const timer = window.setTimeout(() => void startMailStore(userId).catch(() => undefined), 1500);
    let hiddenAt = 0;
    // Changes were missed while there was no connection
    const onOnline = () => void catchUp().catch(() => undefined);
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (Date.now() - hiddenAt > 60_000) onOnline();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    const stop = onStoreChange(() => void queryClient.invalidateQueries({ queryKey: ["emails", userId, "search"] }));
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      stop();
    };
  }, [queryClient, userId]);

  useEffect(() => {
    const realtime = createRealtime();
    let timer = 0;
    realtime
      .subscribe<Email>(`databases.${databaseId}.tables.emails.rows`, ({ events, payload }) => {
        noteChange(payload.$id);
        if (payload.folder === "inbox" && payload.resend_id && events.some((name) => name.endsWith(".create"))) {
          const { name } = parseAddress(payload.from_address);
          notify(t.liveUpdates.newMail(name));
          void isPushOn().then((isOn) => {
            if (isOn) return;
            void openSummary(payload).then(({ subject }) =>
              notifyDesktop(payload.$id, name, subject || t.common.noSubject, () =>
                open(`/inbox?${new URLSearchParams({ open: payload.thread_id })}`)
              )
            );
          });
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          if (isUpdatingMail()) return;
          for (const key of ["emails", "thread", "sidebar-counts"]) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
        }, 300);
      })
      .catch((error: unknown) => console.warn("Could not connect to live updates", error));

    realtime
      .subscribe<Delivery>(`databases.${databaseId}.tables.deliveries.rows`, ({ events, payload }) => {
        void queryClient.invalidateQueries({ queryKey: ["deliveries", payload.email_id] });
        if (payload.status !== "bounced" || events.some((name) => name.endsWith(".delete"))) return;
        notify(t.liveUpdates.bounced(payload.address), { label: t.liveUpdates.view, run: () => open("/sent") });
      })
      .catch(() => undefined);

    const onMessage = ({ data }: MessageEvent<{ type?: string; url?: string }>) => {
      if (data?.type === "open" && data.url?.startsWith("/")) open(data.url);
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    void queryClient.prefetchQuery(notifySetupQuery);

    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      void realtime.disconnect();
    };
  }, [queryClient]);
}
