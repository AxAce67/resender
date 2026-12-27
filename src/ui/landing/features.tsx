import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const text = t.landing.features;

export function Features() {
  return (
    <>
      <div className="grid items-end gap-x-16 gap-y-16 lg:grid-cols-[1fr_20rem]">
        <figure>
          <Screenshot
            name="bounce"
            alt={text.bounceAlt}
            width={1280}
            height={936}
            className="border border-line sm:rounded-lg"
          />
          <figcaption className="mt-6">
            <h3 className="text-2xl leading-snug font-bold sm:text-4xl sm:leading-tight">{text.bounceTitle}</h3>
            <p className="mt-3 max-w-xl text-base leading-8 text-pretty text-muted">{text.bounceText}</p>
          </figcaption>
        </figure>
        <figure className="flex flex-col gap-5 max-lg:max-w-80 lg:flex-col-reverse">
          <Screenshot
            name="undo"
            alt={text.undoAlt}
            width={750}
            height={1120}
            className="rounded-lg border border-line"
          />
          <figcaption>
            <h3 className="text-xl leading-snug font-bold">{text.undoTitle}</h3>
            <p className="mt-2 text-base leading-8 text-pretty text-muted">{text.undoText}</p>
          </figcaption>
        </figure>
      </div>
      <div className="mt-20 max-w-5xl gap-x-16 text-base leading-8 text-pretty sm:mt-28 md:columns-2">
        {text.more.map((paragraph) => (
          <p key={paragraph} className="mb-7 break-inside-avoid">
            {paragraph}
          </p>
        ))}
      </div>
    </>
  );
}
