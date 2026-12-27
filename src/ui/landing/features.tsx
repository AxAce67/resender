import type { ReactNode } from "react";
import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const text = t.landing.features;

const Shown = ({ title, children, picture }: { title: string; children: ReactNode; picture: ReactNode }) => (
  <div>
    <div className="flex h-60 items-center justify-center overflow-hidden rounded-xl bg-[#1a1a1a] px-5 sm:h-64">
      {picture}
    </div>
    <h3 className="mt-4 font-bold">{title}</h3>
    <p className="mt-1 text-sm leading-7 text-pretty text-muted">{children}</p>
  </div>
);

export function Features() {
  return (
    <>
      <div className="grid gap-x-8 gap-y-10 md:grid-cols-[1.3fr_1fr]">
        <Shown
          title={text.bounceTitle}
          picture={<Screenshot name="bounce" alt={text.bounceAlt} width={1760} height={856} className="rounded-lg" />}
        >
          {text.bounceText}
        </Shown>
        <Shown
          title={text.undoTitle}
          picture={
            <Screenshot
              name="undo"
              alt={text.undoAlt}
              width={1500}
              height={1240}
              className="max-w-72 self-end rounded-t-lg"
            />
          }
        >
          {text.undoText}
        </Shown>
      </div>
      <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 text-sm leading-6 md:grid-cols-3 md:gap-x-8">
        {text.more.map(([name, does]) => (
          <div key={name}>
            <dt className="font-bold">{name}</dt>
            <dd className="text-muted">{does}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
