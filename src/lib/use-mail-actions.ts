import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "./appwrite";
import { isOwnAddress } from "./mailboxes";
import { formatShortDateTime, parseAddress } from "./format";
import { labelEmails, updateEmails, type EmailChanges, type EmailSummary } from "./mail";
import { notify } from "./notify";
import { setSenderRule, type SenderRule } from "./senders";
import { useResendConfig } from "./use-resend-config";

let updating = 0;
export const isUpdatingMail = () => updating > 0;

export function useMailActions() {
  const queryClient = useQueryClient();
  const domains = useResendConfig().config?.domains;

  const run = useCallback(
    async (
      mails: EmailSummary[],
      apply: (row: EmailSummary) => EmailSummary,
      request: (ids: string[]) => Promise<void>
    ) => {
      if (!mails.length) return false;
      const ids = mails.map((mail) => mail.$id);
      updating++;
      // Update the screen without waiting for the response. On failure, the final refetch restores it
      for (const queryKey of [["emails"], ["thread"]]) {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueriesData<EmailSummary[]>({ queryKey }, (rows) =>
          rows?.map((row) => (ids.includes(row.$id) ? apply(row) : row))
        );
      }
      try {
        await request(ids);
        return true;
      } catch (error) {
        notify(`操作に失敗しました: ${toErrorMessage(error)}`);
        return false;
      } finally {
        updating--;
        for (const key of ["emails", "thread", "sidebar-counts"]) {
          void queryClient.invalidateQueries({ queryKey: [key] });
        }
      }
    },
    [queryClient]
  );
  const update = useCallback(
    (mails: EmailSummary[], changes: EmailChanges) =>
      run(
        mails,
        (row) => ({ ...row, ...changes }),
        (ids) => updateEmails(ids, changes)
      ),
    [run]
  );

  return useMemo(() => {
    const isOwn = (mail: EmailSummary) => isOwnAddress(domains ?? [], mail.from_address);

    async function setRule(mails: EmailSummary[], rule: SenderRule) {
      const addresses = [...new Set(mails.map((mail) => parseAddress(mail.from_address).address.toLowerCase()))];
      try {
        await setSenderRule(addresses, rule);
        void queryClient.invalidateQueries({ queryKey: ["blocked-senders"] });
      } catch (error) {
        notify(`差出人の指定を保存できませんでした: ${toErrorMessage(error)}`);
      }
    }

    async function move(
      mails: EmailSummary[],
      folder: string,
      message: string,
      until: string | null = null,
      onUndo?: () => void
    ) {
      if (!(await update(mails, { folder, snoozed_until: until }))) return;
      notify(message, {
        label: "元に戻す",
        run: () => {
          onUndo?.();
          const groups = Map.groupBy(mails, (mail) => JSON.stringify([mail.folder, mail.snoozed_until]));
          for (const [previous, group] of groups) {
            const [folder, snoozed_until] = JSON.parse(previous) as [string, string | null];
            void update(group, { folder, snoozed_until });
          }
        }
      });
    }

    return {
      update,
      setLabel: (mails: EmailSummary[], id: string, on: boolean) =>
        run(
          mails,
          (row) => {
            const others = (row.labels ?? []).filter((label) => label !== id);
            return { ...row, labels: on ? [...others, id] : others };
          },
          (ids) => labelEmails(ids, id, on)
        ),
      archive: (mails: EmailSummary[]) => move(mails, "archive", "アーカイブしました"),
      trash: (mails: EmailSummary[]) => move(mails, "trash", "ゴミ箱に移動しました"),
      snooze: (mails: EmailSummary[], until: string) =>
        move(mails, "snoozed", `${formatShortDateTime(until)}に受信トレイへ戻します`, until),
      async markSpam(mails: EmailSummary[]) {
        const targets = mails.filter((mail) => mail.folder !== "sent" && !isOwn(mail));
        if (!targets.length) return notify("自分が送ったメールは、迷惑メールにできません");
        const saving = setRule(targets, "blocked");
        await move(
          targets,
          "spam",
          "迷惑メールに移し、差出人をブロックしました",
          null,
          () => void saving.then(() => setRule(targets, null))
        );
      },
      async unmarkSpam(mails: EmailSummary[]) {
        void setRule(mails, "allowed");
        await move(mails, "inbox", "受信トレイに戻しました");
      },
      async restore(mails: EmailSummary[]) {
        const groups = Map.groupBy(mails, (mail) => (isOwn(mail) ? "sent" : "inbox"));
        for (const [folder, group] of groups) {
          await move(group, folder, folder === "sent" ? "送信済みに戻しました" : "受信トレイに戻しました");
        }
      }
    };
  }, [run, update, domains, queryClient]);
}
