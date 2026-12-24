import { useQueryClient } from "@tanstack/react-query";
import { deleteForever, refreshMails, type EmailSummary } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { ConfirmDialog } from "./confirm-dialog";

type DeleteForeverDialogProps = { mails: EmailSummary[]; onClose: () => void; onDone: () => void };

export function DeleteForeverDialog({ mails, onClose, onDone }: DeleteForeverDialogProps) {
  const queryClient = useQueryClient();
  return (
    <ConfirmDialog
      title={`${mails.length}通を完全に削除しますか？`}
      action="完全に削除する"
      busyLabel="削除中..."
      onClose={onClose}
      onConfirm={async () => {
        const ids = mails.map(({ $id }) => $id);
        for (let i = 0; i < ids.length; i += 100) await deleteForever(ids.slice(i, i + 100));
        onDone();
        refreshMails(queryClient);
        notify("完全に削除しました");
      }}
    >
      <p>添付ファイルも消えます。元に戻せません。</p>
    </ConfirmDialog>
  );
}
