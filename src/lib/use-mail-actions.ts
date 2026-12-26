import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "./appwrite";
import { isOwnAddress } from "./mailboxes";
import { formatShortDateTime, parseAddress } from "./format";
import { labelEmails, pendingSchedule, updateEmails, type EmailChanges, type EmailSummary } from "./mail";
import { notify } from "./notify";
import { setSenderRule, type SenderRule } from "./senders";
import { useResendConfig } from "./use-resend-config";
import { t } from "./i18n";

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
        notify(t.mailActions.failed(toErrorMessage(error)));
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
        notify(t.mailActions.senderFailed(toErrorMessage(error)));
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
        label: t.common.undo,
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
      archive: (mails: EmailSummary[]) => move(mails, "archive", t.mailActions.archived),
      async trash(mails: EmailSummary[]) {
        // Resend would still send it, and nothing here would show that
        const [waiting, others] = [mails.filter(pendingSchedule), mails.filter((mail) => !pendingSchedule(mail))];
        if (others.length) await move(others, "trash", t.mailActions.trashed);
        if (waiting.length) notify(t.mailActions.cancelFirst);
      },
      snooze: (mails: EmailSummary[], until: string) =>
        move(mails, "snoozed", t.mailActions.snoozed(formatShortDateTime(until)), until),
      async markSpam(mails: EmailSummary[]) {
        const targets = mails.filter((mail) => mail.folder !== "sent" && !isOwn(mail));
        if (!targets.length) return notify(t.mailActions.ownMail);
        const saving = setRule(targets, "blocked");
        await move(
          targets,
          "spam",
          t.mailActions.markedSpam,
          null,
          () => void saving.then(() => setRule(targets, null))
        );
      },
      async unmarkSpam(mails: EmailSummary[]) {
        void setRule(mails, "allowed");
        await move(mails, "inbox", t.mailActions.movedToInbox);
      },
      async restore(mails: EmailSummary[]) {
        const groups = Map.groupBy(mails, (mail) => (isOwn(mail) ? "sent" : "inbox"));
        for (const [folder, group] of groups) {
          await move(group, folder, folder === "sent" ? t.mailActions.movedToSent : t.mailActions.movedToInbox);
        }
      }
    };
  }, [run, update, domains, queryClient]);
}
