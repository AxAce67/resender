import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth-context";
import { hasUnsentMail } from "../../lib/outbox";
import { Dialog } from "./dialog";

export function SignOutDialog({ onClose }: { onClose: () => void }) {
  const { user, signOut } = useAuth();
  const [isHoldingMail] = useState(hasUnsentMail);
  const leave = useMutation({ mutationFn: signOut });
  return (
    <Dialog title="ログアウトしますか？" onClose={onClose}>
      <div className="mt-3 space-y-2 text-sm leading-6 text-muted">
        <p className="wrap-anywhere">次に使うときは、{user?.email} でログインします。</p>
        {isHoldingMail && (
          <p className="font-medium text-ink">
            送信を取り消せるメールが残っています。ログアウトすると、すぐに送信されます。
          </p>
        )}
      </div>
      {leave.error && <p className="alert mt-4 text-danger">ログアウトできませんでした。もう一度お試しください。</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn">
          やめる
        </button>
        <button disabled={leave.isPending} onClick={() => leave.mutate()} className="btn btn-primary">
          {leave.isPending ? "ログアウト中..." : "ログアウト"}
        </button>
      </div>
    </Dialog>
  );
}
