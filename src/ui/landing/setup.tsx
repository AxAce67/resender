import { useState } from "react";
import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const { steps } = t.landing.start;

/** Choosing a step shows its screen: beside the list on wide screens, under the step on a phone */
export function Setup() {
  const [open, setOpen] = useState(0);
  return (
    <ol className="relative grid content-start gap-2 lg:min-h-[29.5rem] lg:w-[calc(40%-1.5rem)]">
      {steps.map(([name, title, text], index) => {
        const isOpen = index === open;
        return (
          <li key={name}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(index)}
              className={`flex w-full gap-4 rounded-xl px-5 py-4 text-left ${isOpen ? "bg-[#1f1f1f]" : "text-white/75 hover:bg-[#141414] hover:text-white"}`}
            >
              <span className="w-3 font-bold tabular-nums">{index + 1}</span>
              <span className="flex-1">
                <span className="block font-bold">{title}</span>
                {isOpen && <span className="mt-1 block text-sm leading-6 text-pretty text-white/75">{text}</span>}
              </span>
            </button>
            <div
              className={`${isOpen ? "" : "hidden"} mt-2 lg:absolute lg:top-0 lg:left-[calc(100%+3rem)] lg:mt-0 lg:w-[calc(150%+0.75rem)]`}
            >
              <Screenshot
                name={`setup-${name}`}
                alt=""
                width={1120}
                height={880}
                className="rounded-xl ring-1 ring-white/15 lg:aspect-4/3 lg:object-cover lg:object-top"
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
