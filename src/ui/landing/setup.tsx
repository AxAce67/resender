import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const { strip, steps } = t.landing.start;

/** The setup screens in order. They run past the right edge, and scroll sideways */
export function Setup() {
  return (
    <div role="region" aria-label={strip} tabIndex={0} className="mt-10 overflow-x-auto pb-6">
      <ol className="flex w-max gap-6 px-5 sm:gap-10 sm:px-8 xl:pl-[calc((100vw-72rem)/2+2rem)]">
        {steps.map(([name, text]) => (
          <li key={name} className="w-[min(78vw,25rem)]">
            <Screenshot name={`setup-${name}`} alt="" width={1120} height={1380} className="border border-line" />
            <p className="mt-4 text-[0.9375rem] leading-7 text-pretty">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
