import { useState, type ReactNode } from "react";
import { toErrorMessage } from "../../lib/appwrite";
import { Dialog } from "./dialog";
import { t } from "../../lib/i18n";

type ConfirmDialogProps = {
  title: string;
  children: ReactNode;
  action: string;
  busyLabel: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
};

export function ConfirmDialog({ title, children, action, busyLabel, onConfirm, onClose }: ConfirmDialogProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function confirm() {
    setIsBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (reason) {
      setError(reason);
      setIsBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="mt-3 text-sm leading-6 text-muted">{children}</div>
      {error !== null && <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          {t.common.cancel}
        </button>
        <button disabled={isBusy} onClick={() => void confirm()} className="btn btn-primary">
          {isBusy ? busyLabel : action}
        </button>
      </div>
    </Dialog>
  );
}
