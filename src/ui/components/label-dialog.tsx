import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "../../lib/appwrite";
import { labelColors, saveLabel, useLabels } from "../../lib/labels";
import type { EmailSummary } from "../../lib/mail";
import { useMailActions } from "../../lib/use-mail-actions";
import { Dialog } from "./dialog";

export function LabelDialog({ mails: initial, onClose }: { mails: EmailSummary[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const actions = useMailActions();
  const { data: labels = [], isLoading } = useLabels();
  const [name, setName] = useState("");
  const [mails, setMails] = useState(initial);
  function setLabel(id: string, on: boolean) {
    setMails(
      mails.map((mail) => {
        const others = (mail.labels ?? []).filter((label) => label !== id);
        return { ...mail, labels: on ? [...others, id] : others };
      })
    );
    void actions.setLabel(mails, id, on);
  }
  const create = useMutation({
    mutationFn: async () => {
      const { id } = await saveLabel({ name, color: labelColors[labels.length % labelColors.length][0] });
      await queryClient.invalidateQueries({ queryKey: ["labels"] });
      return id;
    },
    onSuccess: (id) => {
      setName("");
      setLabel(id, true);
    }
  });

  return (
    <Dialog title="ラベル" onClose={onClose}>
      <div className="mt-3 max-h-64 overflow-y-auto">
        {isLoading && <p className="py-2 text-sm text-muted">読み込み中...</p>}
        {labels.map(({ $id, name, color }) => {
          const count = mails.filter((mail) => mail.labels?.includes($id)).length;
          return (
            <label
              key={$id}
              className="flex h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-hover"
            >
              <input
                type="checkbox"
                checked={count > 0 && count === mails.length}
                ref={(input) => {
                  if (input) input.indeterminate = count > 0 && count < mails.length;
                }}
                onChange={(event) => setLabel($id, event.target.checked)}
                className="size-4"
              />
              <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              <span className="truncate">{name}</span>
            </label>
          );
        })}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
        className="mt-3 border-t border-line pt-4"
      >
        <label htmlFor="new-label" className="mb-1.5 block text-sm font-medium">
          新しいラベルを作って付ける
        </label>
        <div className="flex gap-2">
          <input
            id="new-label"
            required
            maxLength={40}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field min-w-0 flex-1"
          />
          <button disabled={create.isPending} className="btn btn-primary">
            作成
          </button>
        </div>
        {create.error && <p className="mt-2 text-xs text-danger">{toErrorMessage(create.error)}</p>}
      </form>
    </Dialog>
  );
}
