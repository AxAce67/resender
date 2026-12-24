import type { QueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "./appwrite";
import { deleteDraft, deleteOwnFiles, saveDraft, type Draft } from "./drafts";
import { notify } from "./notify";
import { t } from "./i18n";

export async function discardDraft(queryClient: QueryClient, userId: string, id: string, draft: Draft) {
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["drafts"] });
    void queryClient.invalidateQueries({ queryKey: ["sidebar-counts"] });
  };
  try {
    await deleteDraft(id);
  } catch (error) {
    notify(t.discardDraft.failed(toErrorMessage(error)));
    refresh();
    return;
  }
  refresh();
  const timer = window.setTimeout(() => void deleteOwnFiles(draft.attachments), 7000);
  notify(t.discardDraft.done, {
    label: t.common.undo,
    run: () => {
      window.clearTimeout(timer);
      saveDraft(userId, id, draft).then(refresh, (error) => notify(t.discardDraft.undoFailed(toErrorMessage(error))));
    }
  });
}
