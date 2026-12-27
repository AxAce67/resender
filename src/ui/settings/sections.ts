import {
  ArrowDownUp,
  CircleUserRound,
  Filter,
  Inbox,
  NotebookPen,
  Plane,
  PlugZap,
  ShieldAlert,
  SunMoon,
  Tag,
  Users
} from "lucide-react";
import { t } from "../../lib/i18n";

export const settingsSections = [
  { id: "connection", label: t.settingsSections.connection, icon: PlugZap },
  { id: "mailboxes", label: t.settingsSections.mailboxes, icon: Inbox },
  { id: "templates", label: t.settingsSections.templates, icon: NotebookPen },
  { id: "contacts", label: t.settingsSections.contacts, icon: Users },
  { id: "labels", label: t.common.labels, icon: Tag },
  { id: "filters", label: t.settingsSections.filters, icon: Filter },
  { id: "vacation", label: t.settingsSections.vacation, icon: Plane },
  { id: "blocked", label: t.settingsSections.blocked, icon: ShieldAlert },
  { id: "display", label: t.settingsSections.display, icon: SunMoon },
  { id: "transfer", label: t.settingsSections.transfer, icon: ArrowDownUp },
  { id: "account", label: t.settingsSections.account, icon: CircleUserRound }
] as const;
