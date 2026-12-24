import { CircleUserRound, Filter, Inbox, NotebookPen, PlugZap, ShieldAlert, SunMoon, Tag } from "lucide-react";

export const settingsSections = [
  { id: "connection", label: "Resendとの接続", icon: PlugZap },
  { id: "mailboxes", label: "受信箱と差出人", icon: Inbox },
  { id: "templates", label: "定型文", icon: NotebookPen },
  { id: "labels", label: "ラベル", icon: Tag },
  { id: "filters", label: "自動振り分け", icon: Filter },
  { id: "blocked", label: "ブロック", icon: ShieldAlert },
  { id: "display", label: "表示と通知", icon: SunMoon },
  { id: "account", label: "アカウント", icon: CircleUserRound }
] as const;
