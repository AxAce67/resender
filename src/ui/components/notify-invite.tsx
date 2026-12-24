import { Bell } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { notify } from "../../lib/notify";
import { useNotifySetup } from "../../lib/notify-setup";

export function NotifyInvite() {
  const { canInvite, change, closeInvite } = useNotifySetup();
  if (!canInvite && !change.isPending && !change.error) return null;
  return (
    <section aria-label="通知の案内" className="border-b border-line px-5 py-3.5 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Bell size={16} aria-hidden className="shrink-0" />
        新しいメールを通知しますか？
      </p>
      <p className="mt-1 text-xs leading-5 text-muted">
        Resenderを閉じていても届きます。設定の「表示と通知」でいつでも変えられます。
      </p>
      {change.error && <p className="mt-2 text-xs leading-5 text-danger">{toErrorMessage(change.error)}</p>}
      <div className="mt-2.5 flex gap-2">
        {!change.error && (
          <button
            disabled={change.isPending}
            onClick={() =>
              change.mutate(true, {
                onSuccess: (setup) =>
                  notify(
                    setup?.state === "push"
                      ? "通知をオンにしました"
                      : "タブを開いている間だけ通知します。理由は設定の「表示と通知」にあります"
                  )
              })
            }
            className="btn btn-primary h-8 px-3 text-xs"
          >
            {change.isPending ? "設定中..." : "オンにする"}
          </button>
        )}
        <button
          disabled={change.isPending}
          onClick={() => {
            closeInvite();
            change.reset();
          }}
          className="btn h-8 px-3 text-xs"
        >
          {change.error ? "閉じる" : "今はしない"}
        </button>
      </div>
    </section>
  );
}
