import { lazy, Suspense, type ComponentType } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import { isReceiving, useConnection } from "../../lib/connection";
import { ConnectionSettings } from "../settings/connection-settings";
import { AccountSettings, BlockedSettings, DisplaySettings } from "../settings/general-settings";
import { FilterSettings, LabelSettings } from "../settings/rule-settings";
import { settingsSections } from "../settings/sections";
import { MailboxSettings } from "../settings/mailbox-settings";
import { ContactSettings } from "../settings/contact-settings";
import { VacationSettings } from "../settings/vacation-settings";
import { t } from "../../lib/i18n";

const TemplateSettings = lazy(() =>
  import("../settings/template-settings").then(({ TemplateSettings }) => ({ default: TemplateSettings }))
);

const TransferSettings = lazy(() =>
  import("../settings/transfer-settings").then(({ TransferSettings }) => ({ default: TransferSettings }))
);

const contents: Record<(typeof settingsSections)[number]["id"], ComponentType> = {
  connection: ConnectionSettings,
  mailboxes: MailboxSettings,
  templates: TemplateSettings,
  labels: LabelSettings,
  filters: FilterSettings,
  contacts: ContactSettings,
  vacation: VacationSettings,
  blocked: BlockedSettings,
  display: DisplaySettings,
  transfer: TransferSettings,
  account: AccountSettings
};

export function SettingsPage() {
  const { section } = useParams();
  const { data: connection } = useConnection();
  const current = section ? settingsSections.find(({ id }) => id === section) : settingsSections[0];
  if (!current) return <Navigate to="/settings" replace />;
  const Content = contents[current.id];

  return (
    <div className="grid h-full min-h-0 lg:grid-cols-[248px_minmax(0,1fr)]">
      <nav
        aria-label={t.settingsPage.sections}
        className={`min-h-0 overflow-y-auto border-line px-3 py-5 lg:block lg:border-r ${section ? "hidden" : ""}`}
      >
        <h1 className="px-3 pb-3 text-xl font-bold lg:text-base">{t.common.settings}</h1>
        <ul className="space-y-0.5">
          {settingsSections.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <NavLink
                to={`/settings/${id}`}
                className={({ isActive }) =>
                  `flex h-13 items-center gap-3 rounded-lg px-3 text-sm lg:h-10 ${
                    isActive
                      ? "bg-selected font-semibold"
                      : `hover:bg-hover ${id === current.id ? "lg:bg-selected lg:font-semibold" : ""}`
                  }`
                }
              >
                <Icon size={18} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {id === "connection" && connection && connection.key !== "unreachable" && !isReceiving(connection) && (
                  <span className="rounded-full bg-ink px-2 py-0.5 text-[0.6875rem] font-semibold text-surface">
                    {t.settingsPage.unfinished}
                  </span>
                )}
                <ChevronRight size={17} aria-hidden className="text-muted lg:hidden" />
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className={`min-h-0 overflow-y-auto lg:block ${section ? "" : "hidden"}`}>
        <div className="mx-auto max-w-2xl px-5 pt-4 pb-16 sm:px-8 lg:pt-9">
          <h1 className="sr-only lg:hidden">{t.common.settings}</h1>
          <Link to="/settings" className="btn mb-5 -ml-3 border-transparent px-3 lg:hidden">
            <ArrowLeft size={17} />
            {t.common.settings}
          </Link>
          <Suspense key={current.id} fallback={<p className="text-sm text-muted">{t.common.loading}</p>}>
            <Content />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
