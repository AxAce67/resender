import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const text = t.landing.features;

const title = "text-xl leading-8 font-bold sm:text-[1.375rem]";
const picture = "flex items-center justify-center overflow-hidden rounded-xl bg-[#1a1a1a]";

export function Features() {
  return (
    <>
      <div className="grid items-center gap-x-12 gap-y-5 md:grid-cols-[1.6fr_1fr]">
        <div className={`${picture} p-5 sm:px-12 sm:py-10`}>
          <Screenshot name="bounce" alt={text.bounceAlt} width={1760} height={856} className="rounded-lg" />
        </div>
        <div>
          <h3 className={title}>{text.bounceTitle}</h3>
          <p className="mt-2 leading-7 text-pretty text-white/75">{text.bounceText}</p>
        </div>
      </div>
      <div className="mt-12 grid items-center gap-x-12 gap-y-5 sm:mt-16 md:grid-cols-[1fr_1.6fr]">
        <div className={`${picture} px-5 pt-5 sm:pt-10 md:order-last`}>
          <Screenshot
            name="undo"
            alt={text.undoAlt}
            width={1500}
            height={1240}
            className="max-w-96 self-end rounded-t-lg"
          />
        </div>
        <div>
          <h3 className={title}>{text.undoTitle}</h3>
          <p className="mt-2 leading-7 text-pretty text-white/75">{text.undoText}</p>
        </div>
      </div>
      <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-7 text-sm leading-6 sm:mt-18 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-10">
        {text.more.map(([name, does]) => (
          <div key={name}>
            <dt className="text-[0.9375rem] font-bold">{name}</dt>
            <dd className="mt-0.5 text-pretty text-white/70">{does}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
