import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { emptyDraft } from "./compose-draft";
import { saveAfterLeaving, saveDraft, type Draft } from "./drafts";
import { t } from "./i18n";
import { notify } from "./notify";

export function useAutosave(draftId: string, initial: Draft, draft: Draft, reopen: (id: string) => void) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("");
  const latest = useRef(draft);
  const savedContent = useRef(initial.isUnsaved ? "" : toContent(initial));
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const isClosed = useRef(false);

  const save = useCallback(
    (force = false) => {
      const content = toContent(latest.current);
      if (isClosed.current || (!force && content === savedContent.current)) return queue.current;
      const snapshot = latest.current;
      savedContent.current = content;
      setStatus(t.common.saving);
      queue.current = queue.current.then(async () => {
        try {
          await saveDraft(draftId, snapshot);
          setStatus(t.composer.saved);
          return true;
        } catch {
          savedContent.current = "";
          setStatus(t.composer.notSaved);
          return false;
        }
      });
      return queue.current;
    },
    [draftId]
  );

  useEffect(() => {
    latest.current = draft;
    const timer = window.setTimeout(() => void save(), 1200);
    return () => window.clearTimeout(timer);
  }, [draft, save]);

  useEffect(
    () => () => {
      if (isClosed.current) return;
      void saveAfterLeaving(draftId, latest.current, save()).then((isSaved) => {
        void queryClient.invalidateQueries({ queryKey: ["drafts"] });
        void queryClient.invalidateQueries({ queryKey: ["sidebar-counts"] });
        if (!isSaved) notify(t.composer.lost, { label: t.composer.open, run: () => reopen(draftId) }, 60_000);
      });
    },
    [save, queryClient, draftId, reopen]
  );

  const close = useCallback(() => {
    isClosed.current = true;
    return queue.current;
  }, []);

  return { status, save, close, latest };
}

const toContent = (draft: Draft) =>
  JSON.stringify({ ...emptyDraft, ...draft, id: undefined, updatedAt: undefined, isUnsaved: undefined });
