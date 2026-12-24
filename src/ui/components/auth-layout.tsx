import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";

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
      <div className="mt-6">
        <LanguageSwitch />
      </div>
    </main>
  );
}
