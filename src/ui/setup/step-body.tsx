import type { ReactNode } from "react";

export function StepBody({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h1 className="text-2xl leading-snug font-bold wrap-anywhere">{title}</h1>
      {lead && <p className="mt-2 text-sm leading-7 text-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}
