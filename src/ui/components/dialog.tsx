import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { t } from "../../lib/i18n";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-xl border border-line bg-surface text-ink shadow-xl backdrop:bg-black/40"
    >
      <div className="p-5">
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="text-base font-bold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label={t.common.close} className="icon-btn">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
