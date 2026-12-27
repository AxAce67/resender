import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

export const Setup = () => (
  <ol className="mt-6 grid gap-x-8 gap-y-8 sm:grid-cols-2">
    {t.landing.start.steps.map(([name, text], index) => (
      <li key={name}>
        <Screenshot
          name={`setup-${name}`}
          alt=""
          width={1120}
          height={880}
          className="aspect-16/9 rounded-xl object-cover object-top ring-1 ring-white/15"
        />
        <p className="mt-3 flex gap-2 text-sm leading-7 text-pretty">
          <span className="font-bold">{index + 1}.</span>
          {text}
        </p>
      </li>
    ))}
  </ol>
);
