import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";
import { hasStatusPage } from "../../lib/status";
import { t } from "../../lib/i18n";

export function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link to="/">
        <Brand />
      </Link>
      <div className="mt-7 w-full max-w-sm rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <h1 className="mb-6 text-xl font-bold">{title}</h1>
        {children}
      </div>
      {footer && (
        <div className="mt-3 text-sm text-muted [&_a]:inline-block [&_a]:py-2 [&_a]:underline [&_a]:underline-offset-4">
          {footer}
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 text-xs text-muted">
        <Link to="/terms" className="py-2 hover:text-ink">
          {t.legal.terms}
        </Link>
        <Link to="/privacy" className="py-2 hover:text-ink">
          {t.legal.privacy}
        </Link>
        {hasStatusPage && (
          <Link to="/status" className="py-2 hover:text-ink">
            {t.status.title}
          </Link>
        )}
        <LanguageSwitch />
      </div>
      <p className="mt-4 max-w-sm text-center text-xs leading-6 text-muted">{t.common.unofficial}</p>
    </main>
  );
}
