import { Bell } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { notify } from "../../lib/notify";
import { useNotifySetup } from "../../lib/notify-setup";
import { t } from "../../lib/i18n";

export function NotifyInvite() {
  const { canInvite, change, closeInvite } = useNotifySetup();
  if (!canInvite && !change.isPending && !change.error) return null;
  return (
    <section aria-label={t.notifyInvite.label} className="border-b border-line px-5 py-3.5 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Bell size={16} aria-hidden className="shrink-0" />
        {t.notifyInvite.title}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted">{t.notifyInvite.text}</p>
      {change.error && <p className="mt-2 text-xs leading-5 text-danger">{toErrorMessage(change.error)}</p>}
      <div className="mt-2.5 flex gap-2">
        {!change.error && (
          <button
            disabled={change.isPending}
            onClick={() =>
              change.mutate(true, {
                onSuccess: (setup) => notify(setup?.state === "push" ? t.notifyInvite.on : t.notifyInvite.openOnly)
              })
            }
            className="btn btn-primary h-8 px-3 text-xs"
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
          className="btn h-8 px-3 text-xs"
        >
          {change.error ? t.common.close : t.notifyInvite.notNow}
        </button>
      </div>
    </section>
  );
}
