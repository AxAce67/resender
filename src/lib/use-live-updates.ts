import { useEffect, useEffectEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createRealtime } from "./appwrite";
import type { Delivery } from "./deliveries";
import { notifyDesktop } from "./desktop-notify";
import { parseAddress } from "./format";
import type { Email } from "./mail";
import { notify } from "./notify";
import { notifySetupQuery } from "./notify-setup";
import { isPushOn } from "./push";
import { isUpdatingMail } from "./use-mail-actions";
import { t } from "./i18n";
import { databaseId } from "./place";

export function useLiveUpdates() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const open = useEffectEvent((path: string) => void navigate(path));

  useEffect(() => {
    const realtime = createRealtime();
    let timer = 0;
    realtime
      .subscribe<Email>(`databases.${databaseId}.tables.emails.rows`, ({ events, payload }) => {
        if (payload.folder === "inbox" && payload.resend_id && events.some((name) => name.endsWith(".create"))) {
          const { name } = parseAddress(payload.from_address);
          notify(t.liveUpdates.newMail(name));
          void isPushOn().then((isOn) => {
            if (isOn) return;
            notifyDesktop(payload.$id, name, payload.subject || t.common.noSubject, () =>
              open(`/inbox?${new URLSearchParams({ open: payload.thread_id })}`)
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
