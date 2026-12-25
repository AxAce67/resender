import type { ReactNode } from "react";
import { ArrowDown, ArrowRight, Check, Minus } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { Brand } from "../components/brand";
import { LanguageSwitch } from "../components/language-switch";
import { lang, t } from "../../lib/i18n";

const nav = [
  ["#how", t.landing.nav.how],
  ["#features", t.landing.nav.features],
  ["#start", t.landing.nav.start],
  ["#compare", t.landing.nav.compare],
  ["#faq", t.landing.nav.faq]
];

const lanes = [
  {
    title: t.landing.how.receiving,
    steps: [
      [t.landing.how.other, t.landing.how.receive1],
      ["Resend", t.landing.how.receive2],
      ["Resender", t.landing.how.receive3]
    ]
  },
  {
    title: t.landing.how.sending,
    steps: [
      ["Resender", t.landing.how.send1],
      ["Resend", t.landing.how.send2],
      [t.landing.how.other, t.landing.how.send3]
    ]
  }
];

const showcase = [
  {
    image: "compose",
    alt: t.landing.write.alt,
    title: t.landing.write.title,
    text: t.landing.write.text,
    points: [t.landing.write.point1, t.landing.write.point2, t.landing.write.point3]
  },
  {
    image: "snooze",
    alt: t.landing.snooze.alt,
    title: t.landing.snooze.title,
    text: t.landing.snooze.text,
    points: [t.landing.snooze.point1, t.landing.snooze.point2, t.landing.snooze.point3]
  },
  {
    image: "search",
    alt: t.landing.search.alt,
    title: t.landing.search.title,
    text: t.landing.search.text,
    points: [t.landing.search.point1, t.landing.search.point2, t.landing.search.point3]
  }
];

const shortcuts = [
  ["j / k", t.landing.keys.nextPrevious],
  ["e", t.landing.keys.archive],
  ["b", t.landing.keys.snooze],
  ["s", t.landing.keys.star],
  ["r / a / f", t.landing.keys.reply],
  ["c", t.landing.keys.compose],
  ["⌘K", t.common.findAction],
  ["/", t.landing.keys.search]
];

const steps: Array<[string, string, string]> = [
  ["Resend", t.landing.start.step1, t.landing.start.step1Text],
  ["Resender", t.landing.start.step2, t.landing.start.step2Text],
  [t.landing.start.dnsPlace, t.landing.start.step3, t.landing.start.step3Text],
  ["Resender", t.landing.start.step4, t.landing.start.step4Text]
];

const comparison = [
  [t.landing.compare.use, t.landing.compare.useOurs, t.landing.compare.useTheirs],
  [t.landing.compare.place, t.landing.compare.placeOurs, t.landing.compare.placeTheirs],
  [t.landing.compare.receive, t.landing.compare.receiveOurs, t.landing.compare.receiveTheirs],
  [t.landing.compare.organize, t.landing.compare.organizeOurs, t.landing.compare.organizeTheirs],
  [t.landing.compare.ai, t.landing.compare.aiOurs, t.landing.compare.aiTheirs],
  [t.landing.compare.operator, t.landing.compare.operatorOurs, "Resend"]
];

const available = [
  t.landing.can.item1,
  t.landing.can.item2,
  t.landing.can.item3,
  t.landing.can.item4,
  t.landing.can.item5,
  t.landing.can.item6,
  t.landing.can.item7,
  t.landing.can.item8,
  t.landing.can.item9,
  t.landing.can.item10,
  t.landing.can.item11,
  t.landing.can.item12,
  t.landing.can.item13
];

const unavailable = [t.landing.cannot.item1, t.landing.cannot.item2, t.landing.cannot.item3];

const safety = [
  [t.landing.safety.key, t.landing.safety.keyText],
  [t.landing.safety.mail, t.landing.safety.mailText],
  ["Webhook", t.landing.safety.webhookText],
  [t.landing.safety.spam, t.landing.safety.spamText],
  [t.landing.safety.images, t.landing.safety.imagesText],
  [t.landing.safety.html, t.landing.safety.htmlText]
];

const faq: Array<[string, ReactNode]> = [
  [
    t.landing.faq.what,
    <>
      {t.landing.faq.whatBefore}
      <ExternalLink href="https://resend.com">{t.landing.faq.whatLink}</ExternalLink>
      {t.landing.faq.whatAfter}
    </>
  ],
  [t.landing.faq.account, t.landing.faq.accountText],
  [
    t.landing.faq.price,
    <>
      {t.landing.faq.priceBefore}
      <ExternalLink href="https://resend.com/pricing">{t.landing.faq.priceLink}</ExternalLink>
      {t.landing.faq.priceAfter}
    </>
  ],
  [t.landing.faq.address, t.landing.faq.addressText],
  [t.landing.faq.separate, t.landing.faq.separateText],
  [t.landing.faq.existing, t.landing.faq.existingText],
  [t.landing.faq.phone, t.landing.faq.phoneText],
  [t.landing.faq.old, t.landing.faq.oldText],
  [t.landing.faq.official, t.landing.faq.officialText]
];

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
      {children}
    </a>
  );
}

type ScreenshotProps = {
  name: string;
  alt: string;
  width: number;
  height: number;
  className: string;
  isFirst?: boolean;
};

function Screenshot({ name, alt, width, height, className, isFirst = false }: ScreenshotProps) {
  return (
    <>
      {(["light", "dark"] as const).map((theme) => (
        <img
          key={theme}
          src={`/lp/${lang}/${name}-${theme}.webp`}
          alt={alt}
          width={width}
          height={height}
          loading={isFirst && theme === "light" ? undefined : "lazy"}
          className={`${theme === "dark" ? "hidden dark:block" : "dark:hidden"} h-auto w-full ${className}`}
        />
      ))}
    </>
  );
}

type SectionProps = { id?: string; title: string; lead?: ReactNode; isTinted?: boolean; children: ReactNode };

function Section({ id, title, lead, isTinted = false, children }: SectionProps) {
  return (
    <section id={id} className={isTinted ? "bg-canvas" : undefined}>
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <h2 className="text-[1.65rem] leading-snug font-bold sm:text-4xl sm:leading-tight">
          {title.split("|").map((phrase) => (
            <span key={phrase} className="inline-block">
              {phrase}
            </span>
          ))}
        </h2>
        {lead && <p className="mt-5 max-w-2xl text-base leading-8 text-muted">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

function EntryButton() {
  const { user } = useAuth();
  const entry = user
    ? { to: "/inbox", label: t.landing.openInbox }
    : isSignupOpen
      ? { to: "/signup", label: t.landing.createAccount }
      : { to: "/login", label: t.common.logIn };
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Link
        to={entry.to}
        className="btn h-12 border-transparent bg-white px-7 text-base font-bold text-black hover:bg-white/90"
      >
        {entry.label}
      </Link>
      {!isSignupOpen && !user && <p className="text-sm text-white">{t.common.signUpClosed}</p>}
    </div>
  );
}

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-8">
        <Brand />
        <nav aria-label={t.landing.onThisPage} className="ml-auto hidden gap-6 text-sm text-muted lg:flex">
          {nav.map(([href, label]) => (
            <a key={href} href={href} className="hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <Link to={user ? "/inbox" : "/login"} className="btn ml-auto lg:ml-0">
          {user ? t.common.inbox : t.common.logIn}
        </Link>
      </header>

      <main>
        <div className="bg-linear-to-b from-black from-75% to-transparent to-75%">
          <div className="mx-auto max-w-6xl px-5 pt-14 sm:px-8 sm:pt-20">
            <h1 className="text-[2.1rem] leading-tight font-bold text-white sm:text-6xl sm:leading-[1.15]">
              {t.landing.heroTitle.split("|").map((phrase, index) => (
                <span key={phrase} className={index ? "inline-block" : "block"}>
                  {phrase}
                </span>
              ))}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-white sm:text-lg sm:leading-9">
              {t.landing.heroText}
            </p>
            <div className="mt-8">
              <EntryButton />
            </div>
            <p className="mt-5 text-sm leading-6 text-white">{t.landing.heroNeeds}</p>
            <div className="mt-12 hidden sm:block">
              <Screenshot
                name="app"
                alt={t.landing.heroAlt}
                width={1280}
                height={760}
                isFirst
                className="rounded-xl border border-line shadow-2xl"
              />
            </div>
            <div className="mx-auto mt-10 max-w-72 sm:hidden">
              <Screenshot
                name="phone"
                alt={t.landing.heroPhoneAlt}
                width={390}
                height={780}
                isFirst
                className="rounded-3xl border border-line shadow-2xl"
              />
            </div>
          </div>
        </div>

        <Section id="how" title={t.landing.how.title} lead={t.landing.how.lead}>
          <div className="mt-12 space-y-10">
            {lanes.map(({ title, steps }) => (
              <div key={title}>
                <h3 className="text-lg font-bold">{title}</h3>
                <ol className="mt-4 flex flex-col gap-2 md:flex-row md:items-stretch">
                  {steps.map(([who, text], index) => (
                    <li key={who} className="contents">
                      {index > 0 && (
                        <span aria-hidden className="flex shrink-0 items-center justify-center text-muted">
                          <ArrowDown size={20} className="md:hidden" />
                          <ArrowRight size={20} className="hidden md:block" />
                        </span>
                      )}
                      <div
                        className={`flex-1 rounded-xl border p-5 ${
                          who === "Resender"
                            ? "border-ink bg-ink text-surface"
                            : who === "Resend"
                              ? "border-ink"
                              : "border-line"
                        }`}
                      >
                        <p className="text-lg font-bold">{who}</p>
                        <p className="mt-1 text-sm leading-7">{text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <p className="mt-10 max-w-2xl text-sm leading-7 text-muted">{t.landing.how.storage}</p>
        </Section>

        <Section id="features" isTinted title={t.landing.featuresTitle}>
          <div className="mt-14 space-y-20 sm:space-y-28">
            {showcase.map(({ image, alt, title, text, points }, index) => (
              <div
                key={image}
                className={`grid items-center gap-8 lg:gap-14 ${index % 2 ? "lg:grid-cols-[2fr_3fr]" : "lg:grid-cols-[3fr_2fr]"}`}
              >
                <div className={index % 2 ? "lg:order-2" : undefined}>
                  <Screenshot
                    name={image}
                    alt={alt}
                    width={964}
                    height={640}
                    className="rounded-xl border border-line shadow-lg"
                  />
                </div>
                <div>
                  <h3 className="text-xl leading-snug font-bold sm:text-2xl">{title}</h3>
                  <p className="mt-4 text-base leading-8 text-muted">{text}</p>
                  <ul className="mt-5 space-y-2 text-sm leading-7">
                    {points.map((point) => (
                      <li key={point} className="flex gap-2.5">
                        <Check size={17} aria-hidden className="mt-1.5 shrink-0 text-ink" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-20 border-t border-line pt-12 sm:mt-28">
            <h3 className="text-xl font-bold sm:text-2xl">{t.landing.keys.title}</h3>
            <dl className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              {shortcuts.map(([key, label]) => (
                <div key={key} className="flex items-center gap-3">
                  <dt className="shrink-0 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-sm whitespace-nowrap">
                    {key}
                  </dt>
                  <dd className="text-sm">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>

        <Section id="start" title={t.landing.start.title} lead={t.landing.start.lead}>
          <div className="mt-12 grid items-start gap-14 lg:grid-cols-2">
            <ol className="space-y-8">
              {steps.map(([where, title, text], index) => (
                <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-x-3">
                  <span aria-hidden className="text-3xl leading-none font-bold text-ink tabular-nums">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-lg leading-snug font-bold">{title}</h3>
                    <p className="mt-1 text-xs font-semibold text-muted">{t.landing.start.where(where)}</p>
                    <p className="mt-2 text-sm leading-7 text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <figure className="lg:sticky lg:top-8">
              <Screenshot
                name="settings"
                alt={t.landing.start.alt}
                width={576}
                height={620}
                className="rounded-xl border border-line shadow-lg"
              />
              <figcaption className="mt-4 text-sm leading-6 text-muted">{t.landing.start.caption}</figcaption>
            </figure>
          </div>
        </Section>

        <Section
          id="compare"
          isTinted
          title={t.landing.compare.title}
          lead={
            <>
              {t.landing.compare.leadBefore}
              <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
              {t.landing.compare.leadAfter}
            </>
          }
        >
          <div className="mt-10">
            <table className="w-full table-fixed border-collapse text-left text-[0.8125rem] leading-6 sm:text-sm sm:leading-7">
              <thead>
                <tr className="border-b-2 border-ink sm:text-base">
                  <th scope="col" className="w-[24%] py-3 pr-3 sm:w-1/5">
                    <span className="sr-only">{t.landing.compare.item}</span>
                  </th>
                  <th scope="col" className="py-3 pr-3 text-ink sm:pr-6">
                    Resender
                  </th>
                  <th scope="col" className="py-3">
                    Resend Inboxes
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.map(([item, ours, theirs]) => (
                  <tr key={item} className="border-b border-line align-top">
                    <th scope="row" className="py-4 pr-3 font-bold">
                      {item}
                    </th>
                    <td className="py-4 pr-3 sm:pr-6">{ours}</td>
                    <td className="py-4 text-muted">{theirs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-6 text-muted">{t.landing.compare.source}</p>
        </Section>

        <Section title={t.landing.can.sectionTitle}>
          <div className="mt-10 grid gap-12 sm:grid-cols-2">
            <div>
              <h3 className="border-b-2 border-ink pb-3 text-lg font-bold">{t.landing.can.title}</h3>
              <ul className="mt-4 space-y-3 text-sm leading-7">
                {available.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check size={17} aria-hidden className="mt-1.5 shrink-0 text-ink" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="border-b-2 border-line pb-3 text-lg font-bold">{t.landing.cannot.title}</h3>
              <ul className="mt-4 space-y-3 text-sm leading-7 text-muted">
                {unavailable.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Minus size={17} aria-hidden className="mt-1.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>

        <Section isTinted title={t.landing.safety.title}>
          <dl className="mt-10 divide-y divide-line border-y border-line">
            {safety.map(([title, text]) => (
              <div key={title} className="grid gap-2 border-line py-6 sm:grid-cols-[1fr_3fr] sm:gap-10">
                <dt className="font-bold">{title}</dt>
                <dd className="text-sm leading-7 text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="faq" title={t.landing.faq.title}>
          <div className="mt-10 max-w-3xl divide-y divide-line border-y border-line">
            {faq.map(([question, answer]) => (
              <details key={question} className="group border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-bold [&::-webkit-details-marker]:hidden">
                  {question}
                  <ArrowDown
                    size={18}
                    aria-hidden
                    className="shrink-0 text-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="pb-6 text-sm leading-7 text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </Section>

        <div className="bg-black">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <p className="mb-7 text-2xl leading-snug font-bold text-white sm:text-4xl sm:leading-tight">
              {t.landing.closing}
            </p>
            <EntryButton />
          </div>
        </div>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
        <Brand />
        <p className="text-xs leading-relaxed text-muted">{t.landing.disclaimer}</p>
        <nav aria-label={t.legal.nav} className="flex gap-4 text-xs text-muted [&_a]:py-2 [&_a]:hover:text-ink">
          <Link to="/terms">{t.legal.terms}</Link>
          <Link to="/privacy">{t.legal.privacy}</Link>
        </nav>
        <LanguageSwitch />
      </footer>
    </div>
  );
}
