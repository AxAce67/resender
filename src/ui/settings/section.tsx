import type { ReactNode } from "react";

type SettingsSectionProps = { title: string; description?: ReactNode; action?: ReactNode; children?: ReactNode };

export function SettingsSection({ title, description, action, children }: SettingsSectionProps) {
  return (
    <section className="[&+&]:mt-10 [&+&]:border-t [&+&]:border-line [&+&]:pt-8">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-xl font-bold">{title}</h2>
          {description && <p className="mt-2 text-sm leading-6 text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-6">{children}</div>}
    </section>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line px-5 py-8 text-center text-sm leading-6 text-muted">
      {children}
    </p>
  );
}
