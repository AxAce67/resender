import { t } from "../../lib/i18n";
import { Screenshot } from "./screenshot";

const { find, write, know, carry } = t.landing.chapters;
const chapters = [
  { image: "search", ...find },
  { image: "compose", ...write },
  { image: "bounce", ...know },
  { image: "transfer", ...carry }
];

export function Features() {
  return (
    <div className="mt-10 space-y-12 sm:mt-12 sm:space-y-16">
      {chapters.map(({ image, title, alt, items }) => (
        <article
          key={image}
          className="grid gap-x-16 gap-y-7 border-t-2 border-ink pt-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:pt-8"
        >
          <h3 className="text-2xl leading-snug font-bold sm:text-3xl sm:leading-snug">{title}</h3>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Screenshot
              name={image}
              alt={alt}
              width={1200}
              height={960}
              className="rounded-lg border border-line lg:sticky lg:top-24"
            />
          </div>
          <dl className="divide-y divide-line">
            {items.map(([name, text]) => (
              <div key={name} className="border-line py-4 first:pt-0 last:pb-0">
                <dt className="text-base font-bold">{name}</dt>
                <dd className="mt-1 text-[0.9375rem] leading-7 text-pretty text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </div>
  );
}
