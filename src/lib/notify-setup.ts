import { useState } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toErrorMessage, UserError } from "./appwrite";
import { isNotifyOn, isNotifySupported, turnNotifyOff, turnNotifyOn } from "./desktop-notify";
import { isPushSupported, turnPushOff, turnPushOn } from "./push";

type NotifySetup = { state: "off" | "push" | "open-only"; problem?: string };

const waitLimit = 40_000;

function describeProblem(error: unknown) {
  if (error instanceof UserError) return toErrorMessage(error);
  if ("brave" in navigator) {
    return "Braveが通知サービスを止めています。Braveの設定の「プライバシーとセキュリティ」で「プッシュ通知にGoogleのサービスを使用する」をオンにし、Braveを開き直してください。";
  }
  return "ブラウザが通知サービスにつながりませんでした。ブラウザを再起動してから、もう一度試してください。シークレットウィンドウでは使えません。";
}

/**
 * When notifications are on, subscribes this browser to push.
 * Checked on every visit, for browsers that turned them on before push existed or whose subscription has changed.
 */
async function connectNotify(): Promise<NotifySetup> {
  if (!isNotifyOn()) return { state: "off" };
  if (!isPushSupported()) return { state: "open-only" };
  let timer = 0;
  try {
    await Promise.race([
      turnPushOn(),
      new Promise((_, reject) => (timer = window.setTimeout(() => reject(new Error("timeout")), waitLimit)))
    ]);
    return { state: "push" };
  } catch (error) {
    console.warn("Push", error);
    return { state: "open-only", problem: describeProblem(error) };
  } finally {
    window.clearTimeout(timer);
  }
}

export const notifySetupQuery = queryOptions({
  queryKey: ["notify-setup"],
  queryFn: connectNotify,
  staleTime: Infinity,
  gcTime: Infinity
});

const INVITE_KEY = "resender.notify-invite";

export function useNotifySetup() {
  const queryClient = useQueryClient();
  const { data, isFetching, refetch } = useQuery(notifySetupQuery);
  const [isInviteClosed, setIsInviteClosed] = useState(() => localStorage.getItem(INVITE_KEY) === "closed");

  function closeInvite() {
    localStorage.setItem(INVITE_KEY, "closed");
    setIsInviteClosed(true);
  }

  const change = useMutation({
    mutationFn: async (next: boolean) => {
      if (next && !(await turnNotifyOn())) {
        throw new UserError(
          "ブラウザで通知が許可されていません。アドレスバーの横にあるサイトの設定から許可してください。"
        );
      }
      if (!next) {
        turnNotifyOff();
        await turnPushOff();
      }
      localStorage.setItem(INVITE_KEY, "closed");
      await queryClient.refetchQueries({ queryKey: notifySetupQuery.queryKey });
      return queryClient.getQueryData(notifySetupQuery.queryKey);
    }
  });

  return {
    setup: data,
    isOn: change.isPending ? change.variables : isNotifyOn(),
    isBusy: isFetching || change.isPending,
    change,
    retry: refetch,
    closeInvite,
    canInvite: !isInviteClosed && isNotifySupported() && Notification.permission !== "denied" && data?.state === "off"
  };
}
