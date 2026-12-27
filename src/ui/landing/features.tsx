import { t } from "../../lib/i18n";
import { Phrases } from "./phrases";
import { Screenshot } from "./screenshot";

const text = t.landing.features;
const title = "display text-[2.75rem] sm:text-7xl lg:text-[5.5rem]";

export function Features() {
  return (
    <>
      <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[2fr_1fr]">
        <h3 className={title}>
          <Phrases text={text.bounceTitle} />
        </h3>
        <p className="max-w-xl text-base leading-8 text-pretty text-muted">{text.bounceText}</p>
      </div>
      <Screenshot
        name="bounce"
        alt={text.bounceAlt}
        width={2112}
        height={856}
        className="mt-10 rounded-xl sm:mt-14 sm:rounded-4xl lg:rounded-[2.25rem]"
      />

      <div className="mt-28 grid items-end gap-x-16 gap-y-10 sm:mt-48 lg:grid-cols-2">
        <Screenshot name="undo" alt={text.undoAlt} width={1500} height={1240} className="rounded-xl sm:rounded-3xl" />
        <div className="max-lg:order-first">
          <h3 className={title}>
            <Phrases text={text.undoTitle} />
          </h3>
          <p className="mt-6 max-w-xl text-base leading-8 text-pretty text-muted">{text.undoText}</p>
        </div>
      </div>

      <p className="mt-28 text-2xl leading-[1.8] font-bold text-pretty text-white/50 sm:mt-48 sm:text-5xl sm:leading-[1.6]">
        {text.more.split("*").map((part, index) =>
          index % 2 ? (
            <strong key={part} className="text-white">
              {part}
            </strong>
          ) : (
            part
          )
        )}
      </p>
    </>
  );
}
