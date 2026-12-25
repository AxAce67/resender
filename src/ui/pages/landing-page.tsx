import type { ReactNode } from "react";
import { ArrowDown, ArrowUpRight, BadgeCheck, Check, CodeXml, Database, Eye, ImageOff, KeyRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { Brand, Mark } from "../components/brand";
import { LanguageSwitch } from "../components/language-switch";
import { Flow } from "../landing/flow";
import { Demo } from "../landing/demo";
import { Globe } from "../landing/globe";
import { ResendLogo } from "../landing/resend-logo";
import { Vignettes } from "../landing/vignettes";
import { lang, t } from "../../lib/i18n";

const SOURCE = "https://github.com/AxAce67/resender";

const nav = [
  ["#how", t.landing.nav.how],
  ["#features", t.landing.nav.features],
  ["#start", t.landing.nav.start],
  ["#compare", t.landing.nav.compare],
  ["#faq", t.landing.nav.faq]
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

const safety = [
  { icon: KeyRound, title: t.landing.safety.key, text: t.landing.safety.keyText },
  { icon: Database, title: t.landing.safety.mail, text: t.landing.safety.mailText },
  { icon: BadgeCheck, title: "Webhook", text: t.landing.safety.webhookText },
  { icon: ImageOff, title: t.landing.safety.images, text: t.landing.safety.imagesText },
  { icon: CodeXml, title: t.landing.safety.html, text: t.landing.safety.htmlText },
  {
    icon: Eye,
    title: t.landing.safety.code,
    text: (
      <>
        {t.landing.safety.codeBefore}
        <ExternalLink href={SOURCE}>{t.landing.safety.codeLink}</ExternalLink>
        {t.landing.safety.codeAfter}
      </>
    )
  }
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
  [t.landing.faq.free, t.landing.faq.freeText],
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
  [t.landing.faq.missing, t.landing.faq.missingText],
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

type SectionProps = {
  id?: string;
  title: string;
  lead?: ReactNode;
  tone?: "plain" | "tinted" | "black";
  children: ReactNode;
};

const tones = { plain: "", tinted: "bg-canvas", black: "on-dark bg-black text-ink" };

function Section({ id, title, lead, tone = "plain", children }: SectionProps) {
  return (
    <section id={id} className={`scroll-mt-16 ${tones[tone]}`}>
      <div className="mx-auto max-w-6xl px-5 py-18 sm:px-8 sm:py-28">
        <Heading title={title} />
        {lead && <p className="mt-4 max-w-3xl text-base leading-8 text-pretty text-muted sm:text-lg">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

const Heading = ({ title }: { title: string }) => (
  <h2 className="text-[1.75rem] leading-snug font-bold text-pretty sm:text-[2.75rem] sm:leading-tight">
    <Phrases text={title} />
  </h2>
);

/** Line breaks are preferred at each "|" */
const Phrases = ({ text }: { text: string }) =>
  text.split("|").map((phrase) => (
    <span key={phrase} className="inline-block">
      {phrase}
    </span>
  ));

function useEntry() {
  const { user } = useAuth();
  if (user) return { to: "/inbox", label: t.landing.openInbox };
  return isSignupOpen ? { to: "/signup", label: t.landing.createAccount } : { to: "/login", label: t.common.logIn };
}

function EntryButtons({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const entry = useEntry();
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <Link
        to={entry.to}
        className="btn h-13 border-transparent bg-white px-8 text-base font-bold text-black hover:bg-white/90"
      >
        {entry.label}
      </Link>
      <a
        href={SOURCE}
        target="_blank"
        rel="noreferrer"
        className="btn h-13 border-white/35 bg-transparent px-6 text-base text-white hover:bg-white/10"
      >
        {t.landing.source}
        <ArrowUpRight size={17} aria-hidden />
      </a>
      {!isSignupOpen && !user && <p className="w-full text-sm text-white/75">{t.common.signUpClosed}</p>}
    </div>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const entry = useEntry();

  return (
    <div className="relative min-h-dvh bg-surface">
      <header className="on-dark sticky top-0 z-30 border-b border-white/10 bg-black text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-5 sm:px-8">
          <a href="#top" className="flex">
            <Brand />
          </a>
          <nav aria-label={t.landing.onThisPage} className="mr-4 ml-auto hidden gap-6 text-sm text-white/75 lg:flex">
            {nav.map(([href, label]) => (
              <a key={href} href={href} className="py-2 hover:text-white">
                {label}
              </a>
            ))}
          </nav>
          {!user && isSignupOpen && (
            <Link
              to="/login"
              className="btn ml-auto border-transparent bg-transparent px-3 text-white hover:bg-white/10 lg:ml-0"
            >
              {t.common.logIn}
            </Link>
          )}
          <Link
            to={entry.to}
            className={`btn border-transparent bg-white font-semibold text-black hover:bg-white/90 lg:ml-0 ${
              user || !isSignupOpen ? "ml-auto" : "hidden sm:inline-flex"
            }`}
          >
            {user ? t.common.inbox : entry.label}
          </Link>
        </div>
      </header>

      <main>
        <div id="top" className="scroll-mt-16 overflow-x-clip bg-black text-white">
          <div className="mx-auto max-w-6xl px-5 pt-10 pb-20 sm:px-8 sm:pb-28 lg:pt-0">
            <div className="on-dark grid items-center lg:h-[37rem] lg:grid-cols-[1.1fr_1fr]">
              <div className="relative z-10">
                <h1 className="text-[2.6rem] leading-[1.15] font-bold sm:text-7xl sm:leading-[1.1]">
                  {t.landing.heroTitle.split("|").map((phrase, index) => (
                    <span key={phrase} className={index ? "inline-block" : "block"}>
                      {phrase}
                    </span>
                  ))}
                </h1>
                <p className="mt-6 max-w-lg text-base leading-8 text-white/85 sm:text-lg sm:leading-9">
                  {t.landing.heroText}
                </p>
                <EntryButtons className="mt-7" />
                <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {t.landing.facts.map((fact) => (
                    <li key={fact} className="flex items-center gap-1.5">
                      <Check size={16} strokeWidth={2.5} aria-hidden />
                      {fact}
                    </li>
                  ))}
                </ul>
              </div>
              <Globe className="mx-auto mt-2 -mb-6 w-full max-w-md lg:my-0 lg:-mr-24 lg:w-[calc(100%+7rem)] lg:max-w-none" />
            </div>
            <div className="relative z-10 mb-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-y border-white/20 py-5 text-sm leading-6 sm:mb-14">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <ResendLogo kind="wordmark" on="dark" className="h-6" />
                {t.landing.heroNeeds}
              </p>
              <p>{t.common.unofficial}</p>
            </div>
            <Demo />
          </div>
        </div>

        <Section id="how" title={t.landing.how.title} lead={t.landing.how.lead}>
          <Flow />
          <p className="mt-6 text-sm leading-7 text-muted">{t.landing.how.storage}</p>
        </Section>

        <Section id="features" tone="tinted" title={t.landing.featuresTitle}>
          <Vignettes />
        </Section>

        <Section id="start" title={t.landing.start.title} lead={t.landing.start.lead}>
          <div className="mt-12 grid items-start gap-14 lg:grid-cols-2">
            <ol className="space-y-8">
              {steps.map(([where, title, text], index) => (
                <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-x-4">
                  <span
                    aria-hidden
                    className="flex size-10 items-center justify-center rounded-full bg-ink text-lg font-bold text-surface"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-xl leading-snug font-bold">{title}</h3>
                    <p className="mt-1 text-sm font-semibold text-muted">{t.landing.start.where(where)}</p>
                    <p className="mt-2 text-base leading-7 text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <figure className="lg:sticky lg:top-24">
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

        <Section tone="black" title={t.landing.safety.title}>
          <ul className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 sm:gap-y-12 lg:grid-cols-3">
            {safety.map(({ icon: Icon, title, text }) => (
              <li key={title} className="grid grid-cols-[2.5rem_1fr] sm:block">
                <Icon size={26} strokeWidth={1.7} aria-hidden className="row-span-2" />
                <h3 className="text-lg font-bold sm:mt-4">{title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-7 text-muted">{text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-12 text-sm">
            <Link to="/privacy" className="underline underline-offset-4">
              {t.landing.safety.policy}
            </Link>
          </p>
        </Section>

        <Section
          id="compare"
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
                    <span className="flex items-center gap-2">
                      <Mark className="hidden size-5 sm:block" />
                      Resender
                    </span>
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

        <section id="faq" className="scroll-mt-16 bg-canvas">
          <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-8 px-5 py-18 sm:px-8 sm:py-28 lg:grid-cols-[1fr_2fr]">
            <Heading title={t.landing.faq.title} />
            <div className="divide-y divide-line border-y border-line">
              {faq.map(([question, answer]) => (
                <details key={question} className="group border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-bold sm:text-lg [&::-webkit-details-marker]:hidden">
                    {question}
                    <ArrowDown
                      size={18}
                      aria-hidden
                      className="shrink-0 text-muted transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="pb-6 text-base leading-8 text-muted">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <div className="overflow-hidden bg-black text-center">
          <div className="relative z-10 mx-auto max-w-6xl px-5 pt-20 sm:px-8 sm:pt-28">
            <p className="mb-8 text-3xl leading-snug font-bold text-white sm:text-5xl sm:leading-tight">
              <Phrases text={t.landing.closing} />
            </p>
            <EntryButtons className="justify-center" />
          </div>
          <div className="relative mt-2 h-60 sm:h-96">
            <Globe className="absolute top-0 left-1/2 w-120 -translate-x-1/2 sm:w-3xl" />
          </div>
        </div>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
        <Brand />
        <p className="max-w-md text-xs leading-relaxed text-muted">
          <strong className="text-sm font-semibold text-ink">{t.common.unofficial}</strong> {t.landing.logoOwner}
        </p>
        <nav aria-label={t.legal.nav} className="flex gap-4 text-xs text-muted [&_a]:py-2 [&_a]:hover:text-ink">
          <Link to="/terms">{t.legal.terms}</Link>
          <Link to="/privacy">{t.legal.privacy}</Link>
        </nav>
        <LanguageSwitch />
      </footer>
    </div>
  );
}
