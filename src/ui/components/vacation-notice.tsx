import { Plane } from "lucide-react";
import { Link } from "react-router-dom";
import { t } from "../../lib/i18n";
import { isAway, useVacation } from "../../lib/vacation";

/** Replies go out on their own, so say so where the mail is */
export function VacationNotice() {
  const { data } = useVacation();
  if (!data || !isAway(data)) return null;
  return (
    <section
      aria-label={t.settingsSections.vacation}
      className="flex items-center gap-2 border-b border-line py-2 pr-3 pl-5 text-xs"
    >
      <Plane size={15} aria-hidden className="shrink-0 text-muted" />
      <p className="mr-auto min-w-0">{t.vacation.active}</p>
      <Link to="/settings/vacation" className="btn h-8 shrink-0 px-3 text-xs">
        {t.common.settings}
      </Link>
    </section>
  );
}
