import { Bell, X } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { notify } from "../../lib/notify";
import { useNotifySetup } from "../../lib/notify-setup";
import { t } from "../../lib/i18n";

export function NotifyInvite() {
  const { canInvite, change, closeInvite } = useNotifySetup();
  if (!canInvite && !change.isPending && !change.error) return null;
  return (
    <section aria-label={t.notifyInvite.label} className="border-b border-line py-2 pr-2 pl-5 text-xs">
      <div className="flex items-center gap-2">
        <Bell size={15} aria-hidden className="shrink-0 text-muted" />
        <p className="mr-auto min-w-0" title={t.notifyInvite.text}>
          {t.notifyInvite.title}
        </p>
        {!change.error && (
          <button
            disabled={change.isPending}
            onClick={() =>
              change.mutate(true, {
                onSuccess: (setup) => notify(setup?.state === "push" ? t.notifyInvite.on : t.notifyInvite.openOnly)
              })
            }
            className="btn h-8 shrink-0 px-3 text-xs"
          >
            {change.isPending ? t.common.settingUp : t.common.turnOn}
          </button>
        )}
        <button
          disabled={change.isPending}
          onClick={() => {
            closeInvite();
            change.reset();
          }}
          aria-label={change.error ? t.common.close : t.notifyInvite.notNow}
          title={change.error ? t.common.close : t.notifyInvite.notNow}
          className="icon-btn size-8"
        >
          <X size={16} />
        </button>
      </div>
      {change.error && <p className="mt-1 pr-3 leading-5 text-danger">{toErrorMessage(change.error)}</p>}
    </section>
  );
}
