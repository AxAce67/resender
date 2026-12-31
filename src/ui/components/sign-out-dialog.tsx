import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { isDemo } from "../../lib/demo-mode";
import { useAuth } from "../../lib/auth-context";
import { hasUnsentMail } from "../../lib/outbox";
import { Dialog } from "./dialog";
import { t } from "../../lib/i18n";

export function SignOutDialog({ onClose }: { onClose: () => void }) {
  const { user, signOut } = useAuth();
  const [isHoldingMail] = useState(hasUnsentMail);
  const leave = useMutation({ mutationFn: signOut });
  return (
    <Dialog title={t.signOut.title} onClose={onClose}>
      <div className="mt-3 space-y-2 text-sm leading-6 text-muted">
        <p className="wrap-anywhere">{t.signOut.nextTime(user?.email ?? "")}</p>
        {!isDemo && <p>{t.signOut.otherTabs}</p>}
        {isHoldingMail && <p className="font-medium text-ink">{t.signOut.pendingMail}</p>}
      </div>
      {leave.error && <p className="alert mt-4 text-danger">{t.signOut.failed}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn">
          {t.common.cancel}
        </button>
        <button disabled={leave.isPending} onClick={() => leave.mutate()} className="btn btn-primary">
          {leave.isPending ? t.signOut.pending : t.common.logOut}
        </button>
      </div>
    </Dialog>
  );
}
