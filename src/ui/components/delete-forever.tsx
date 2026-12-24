import { useQueryClient } from "@tanstack/react-query";
import { deleteForever, refreshAfterDeleting, type EmailSummary } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { ConfirmDialog } from "./confirm-dialog";
import { t } from "../../lib/i18n";

type DeleteForeverDialogProps = { mails: EmailSummary[]; onClose: () => void; onDone: () => void };

export function DeleteForeverDialog({ mails, onClose, onDone }: DeleteForeverDialogProps) {
  const queryClient = useQueryClient();
  return (
    <ConfirmDialog
      title={t.deleteForever.title(mails.length)}
      action={t.deleteForever.action}
      busyLabel={t.common.deleting}
      onClose={onClose}
      onConfirm={async () => {
        const ids = mails.map(({ $id }) => $id);
        for (let i = 0; i < ids.length; i += 100) await deleteForever(ids.slice(i, i + 100));
        onDone();
        refreshAfterDeleting(queryClient);
        notify(t.deleteForever.done);
      }}
    >
      <p>{t.deleteForever.text}</p>
    </ConfirmDialog>
  );
}
