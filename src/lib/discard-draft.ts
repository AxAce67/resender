import type { QueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "./appwrite";
import { deleteDraft, deleteOwnFiles, saveDraft, type Draft } from "./drafts";
import { notify } from "./notify";

export async function discardDraft(queryClient: QueryClient, userId: string, id: string, draft: Draft) {
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["drafts"] });
    void queryClient.invalidateQueries({ queryKey: ["sidebar-counts"] });
  };
  try {
    await deleteDraft(id);
  } catch (error) {
    notify(`破棄できませんでした: ${toErrorMessage(error)}`);
    refresh();
    return;
  }
  refresh();
  const timer = window.setTimeout(() => void deleteOwnFiles(draft.attachments), 7000);
  notify("下書きを破棄しました", {
    label: "元に戻す",
    run: () => {
      window.clearTimeout(timer);
      saveDraft(userId, id, draft).then(refresh, (error) => notify(`元に戻せませんでした: ${toErrorMessage(error)}`));
    }
  });
}
