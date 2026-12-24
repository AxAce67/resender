import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { Toast } from "../../lib/notify";

export function Toaster() {
  const [toast, setToast] = useState<Toast | null>(null);
  const isComposing = useLocation().pathname === "/compose";

  useEffect(() => {
    let timer = 0;
    const onToast = (event: Event) => {
      const next = (event as CustomEvent<Toast>).detail;
      setToast(next);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setToast(null), next.duration);
    };
    window.addEventListener("mail-toast", onToast);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mail-toast", onToast);
    };
  }, []);

  return (
    <div
      role="status"
      className={`pointer-events-none fixed inset-x-4 z-50 flex justify-center lg:right-6 lg:justify-end ${isComposing ? "bottom-30" : "bottom-21 lg:bottom-6"}`}
    >
      {toast && (
        <p className="pointer-events-auto flex min-h-11 max-w-md items-center gap-4 rounded-lg bg-ink px-4 py-2 text-sm text-surface shadow-lg">
          {toast.message}
          {toast.action && (
            <button
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
              className="-mr-1 shrink-0 rounded px-1 py-1 font-semibold underline underline-offset-4"
            >
              {toast.action.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
