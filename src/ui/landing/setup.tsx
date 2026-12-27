import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const { strip, steps } = t.landing.start;

/** The setup screens in order. They run past the right edge, and scroll sideways */
export function Setup() {
  return (
    <div role="region" aria-label={strip} tabIndex={0} className="mt-10 overflow-x-auto pb-6">
      <ol className="flex w-max gap-6 px-5 sm:gap-10 sm:px-8 min-[80rem]:pl-[calc((100vw-80rem)/2+2rem)]">
        {steps.map(([name, text]) => (
          <li key={name} className="w-[min(78vw,29rem)]">
            <Screenshot name={`setup-${name}`} alt="" width={1120} height={1330} className="rounded-xl" />
            <p className="mt-5 text-base leading-8 text-pretty">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
