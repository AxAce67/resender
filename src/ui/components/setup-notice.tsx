import { PlugZap } from "lucide-react";
import { Link } from "react-router-dom";
import { t } from "../../lib/i18n";

type SetupNoticeProps = { title: string; description: string; to?: string; action?: string };

export function SetupNotice({
  title,
  description,
  to = "/mailboxes/new",
  action = t.common.connect
}: SetupNoticeProps) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <div className="max-w-md">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-selected text-ink">
          <PlugZap size={26} />
        </span>
        <h2 className="mt-5 text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
        <Link to={to} className="btn btn-primary mt-6">
          {action}
        </Link>
      </div>
    </div>
  );
}
