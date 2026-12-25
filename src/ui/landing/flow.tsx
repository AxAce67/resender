import type { ReactNode } from "react";
import { Users } from "lucide-react";
import { t } from "../../lib/i18n";
import { Mark } from "../components/brand";
import { ResendLogo } from "./resend-logo";

const text = t.landing.how;
const nodes: Array<{ name: string; picture: ReactNode; receiving: string; sending: string }> = [
  {
    name: text.other,
    picture: <Users size={34} strokeWidth={1.6} aria-hidden />,
    receiving: text.receive1,
    sending: text.send3
  },
  {
    name: "Resend",
    picture: (
      <span aria-hidden>
        <ResendLogo kind="icon" className="h-20" />
      </span>
    ),
    receiving: text.receive2,
    sending: text.send2
  },
  { name: "Resender", picture: <Mark className="size-12" />, receiving: text.receive3, sending: text.send1 }
];

const Line = () => (
  <span
    aria-hidden
    className="mail-line relative mx-auto h-14 w-3 md:absolute md:top-10 md:left-[calc(50%+3.5rem)] md:h-3 md:w-[calc(100%-7rem)]"
  />
);

export function Flow() {
  return (
    <ol className="mt-14 grid md:grid-cols-3">
      {nodes.map(({ name, picture, receiving, sending }, index) => (
        <li key={name} className="relative flex flex-col items-center md:px-5">
          <div className="flex size-24 items-center justify-center rounded-3xl border border-line bg-surface shadow-sm">
            {picture}
          </div>
          <h3 className="mt-4 text-lg font-bold">{name}</h3>
          <dl className="mt-4 w-full max-w-sm space-y-3 text-sm leading-6">
            {[
              [text.receiving, receiving],
              [text.sending, sending]
            ].map(([when, what]) => (
              <div key={when} className="grid grid-cols-[5.5rem_1fr] gap-3">
                <dt className="text-muted">{when}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          {index < nodes.length - 1 && <Line />}
        </li>
      ))}
    </ol>
  );
}
