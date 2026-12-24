import { useEffect } from "react";

export function useShortcuts(shortcuts: Record<string, (() => void) | false | undefined>) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (target?.closest("input:not([type=checkbox]), textarea, select, dialog, [contenteditable=true]")) return;
      if (document.querySelector("dialog[open]")) return;
      const run = shortcuts[event.key];
      if (!run) return;
      event.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
}
