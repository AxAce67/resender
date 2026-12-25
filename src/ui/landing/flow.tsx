import { useState, type ReactNode } from "react";
import { Mail, Users } from "lucide-react";
import { t } from "../../lib/i18n";
import { Mark } from "../components/brand";
import { ResendLogo } from "./resend-logo";

const text = t.landing.how;

const other = { name: text.other, picture: <Users size={38} strokeWidth={1.6} aria-hidden /> };
const resend = {
  name: "Resend",
  picture: (
    <span aria-hidden>
      <ResendLogo kind="icon" className="h-20" />
    </span>
  ) as ReactNode
};
const resender = { name: "Resender", picture: <Mark className="size-14" /> };

const directions = {
  receiving: {
    label: text.receiving,
    steps: [
      { ...other, what: text.receive1 },
      { ...resend, what: text.receive2 },
      { ...resender, what: text.receive3 }
    ]
  },
  sending: {
    label: text.sending,
    steps: [
      { ...resender, what: text.send1 },
      { ...resend, what: text.send2 },
      { ...other, what: text.send3 }
    ]
  }
};
type Direction = keyof typeof directions;

export function Flow() {
  const [direction, setDirection] = useState<Direction>("receiving");
  return (
    <div className="mt-10 rounded-3xl bg-canvas p-5 sm:p-10">
      <div className="mx-auto flex w-fit rounded-xl bg-selected p-1">
        {(Object.keys(directions) as Direction[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={direction === name}
            onClick={() => setDirection(name)}
            className={`h-11 rounded-lg px-6 text-base font-semibold ${
              direction === name ? "bg-surface text-ink shadow-sm" : "text-ink/75 hover:text-ink"
            }`}
          >
            {directions[name].label}
          </button>
        ))}
      </div>
      <ol key={direction} aria-live="polite" className="mt-8 grid gap-10 md:mt-12 md:grid-cols-3 md:gap-0">
        {directions[direction].steps.map(({ name, picture, what }, index, all) => (
          <li key={name} className="relative flex items-center gap-5 md:flex-col md:gap-0 md:px-6 md:text-center">
            <div className="z-10 flex size-22 shrink-0 items-center justify-center rounded-3xl border border-line bg-surface md:size-28">
              {picture}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-muted md:mt-5 md:text-base">{name}</h3>
              <p className="mt-1 text-lg leading-snug font-bold md:mx-auto md:max-w-64 md:text-xl md:leading-normal">
                {what}
              </p>
            </div>
            {index < all.length - 1 && (
              <span
                aria-hidden
                className="absolute top-22 left-11 h-10 border-l-2 border-dotted border-muted md:top-14 md:left-[calc(50%+3.5rem)] md:h-0 md:w-[calc(100%-7rem)] md:border-t-2 md:border-l-0"
              >
                <span
                  className="mail-flies absolute flex h-6 w-8 items-center justify-center rounded-md bg-ink text-surface"
                  style={{ animationDelay: `${index * 1.2}s` }}
                >
                  <Mail size={15} strokeWidth={2.2} />
                </span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
