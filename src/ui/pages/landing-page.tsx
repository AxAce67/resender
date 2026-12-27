import { Fragment, type ReactNode } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { Brand } from "../components/brand";
import { Footer } from "../landing/footer";
import { Demo } from "../landing/demo";
import { Earth } from "../landing/earth";
import { ResendLogo } from "../landing/resend-logo";
import { Features } from "../landing/features";
import { Setup } from "../landing/setup";
import { t } from "../../lib/i18n";
import { SOURCE } from "../../lib/links";
import { nav } from "../landing/nav";

const page = "mx-auto max-w-6xl px-5 sm:px-8";
const { safety } = t.landing;

const comparison = [
  [t.landing.compare.use, t.landing.compare.useOurs, t.landing.compare.useTheirs],
  [t.landing.compare.place, t.landing.compare.placeOurs, t.landing.compare.placeTheirs],
  [t.landing.compare.receive, t.landing.compare.receiveOurs, t.landing.compare.receiveTheirs],
  [t.landing.compare.organize, t.landing.compare.organizeOurs, t.landing.compare.organizeTheirs],
  [t.landing.compare.ai, t.landing.compare.aiOurs, t.landing.compare.aiTheirs],
  [t.landing.compare.operator, t.landing.compare.operatorOurs, "Resend"]
];

const faq: Array<[string, ReactNode]> = [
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
  [t.landing.faq.existing, t.landing.faq.existingText],
  [t.landing.faq.phone, t.landing.faq.phoneText],
  [t.landing.faq.old, t.landing.faq.oldText],
  [t.landing.faq.missing, t.landing.faq.missingText]
];

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
      {children}
    </a>
  );
}

const Heading = ({ title, className = "" }: { title: string; className?: string }) => (
  <h2 className={`text-3xl leading-snug font-bold text-pretty sm:text-[2.75rem] sm:leading-tight ${className}`}>
    <Phrases text={title} />
  </h2>
);

/** Line breaks are preferred at each "|" */
const Phrases = ({ text }: { text: string }) =>
  text.split("|").map((phrase) => (
    <Fragment key={phrase}>
      {phrase.startsWith(" ") && " "}
      <span className="inline-block">{phrase.trim()}</span>
    </Fragment>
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
        <div id="top" className="relative scroll-mt-16 overflow-clip bg-black text-white">
          <div className="mx-auto flex min-h-[min(calc(100svh-4rem),75rem)] max-w-6xl flex-col px-5 pt-10 sm:px-8 sm:pt-14">
            <div className="on-dark relative z-10">
              <h1 className="text-[2.6rem] leading-[1.15] font-bold sm:text-6xl sm:leading-[1.12] lg:text-[4.25rem]">
                <Phrases text={t.landing.heroTitle} />
              </h1>
              <p className="mt-5 max-w-xl text-base leading-8 text-pretty text-white/90 sm:text-lg">
                {t.landing.heroText}
              </p>
              <EntryButtons className="mt-7" />
              <p className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                <ResendLogo className="h-6" />
                {t.landing.heroNeeds}
              </p>
              <p className="mt-3 max-w-sm text-sm leading-6 text-balance">{t.common.unofficial}</p>
            </div>
            <div className="relative min-h-72 flex-1 lg:min-h-48">
              <Earth className="absolute top-2 left-1/2 w-[max(150vw,44rem)] -translate-x-1/2 lg:-top-54 lg:left-3/4 lg:w-[max(112vw,96rem)]" />
              <a
                href="#demo"
                className="absolute bottom-6 left-1/2 flex h-11 -translate-x-1/2 items-center gap-2 rounded-lg px-4 text-base font-semibold whitespace-nowrap hover:bg-white/10 focus-visible:outline-white"
              >
                {t.landing.tryIt}
                <ArrowDown size={18} aria-hidden />
              </a>
            </div>
          </div>
          <div id="demo" className="relative z-10 mx-auto max-w-7xl scroll-mt-16 px-5 pt-6 pb-20 sm:px-8 sm:pb-28">
            <Demo />
          </div>
        </div>

        <section id="how" className={`${page} scroll-mt-16 pt-20 sm:pt-32`}>
          <Heading title={t.landing.how.title} />
          <div className="mt-8 lg:ml-[33.333%]">
            <p className="text-xl leading-9 text-pretty sm:text-2xl sm:leading-11">{t.landing.how.lead}</p>
            <p className="mt-6 max-w-2xl text-base leading-8 text-pretty text-muted">
              {t.landing.how.whatBefore}
              <ExternalLink href="https://resend.com">{t.landing.how.whatLink}</ExternalLink>
              {t.landing.how.whatAfter}
              {t.landing.how.storage}
            </p>
          </div>
        </section>

        <section id="features" className={`${page} scroll-mt-16 pt-24 sm:pt-40`}>
          <h2 className="sr-only">{t.landing.featuresTitle}</h2>
          <Features />
        </section>

        <section id="start" className="scroll-mt-16 pt-24 sm:pt-36">
          <div className={page}>
            <Heading title={t.landing.start.title} />
            <p className="mt-4 max-w-2xl text-base leading-8 text-pretty text-muted">{t.landing.start.lead}</p>
          </div>
          <Setup />
        </section>

        <section className={`${page} grid gap-x-16 gap-y-8 pt-20 sm:pt-32 lg:grid-cols-[2fr_3fr]`}>
          <Heading title={safety.title} />
          <div className="space-y-6 text-base leading-8 text-pretty">
            <p className="text-xl leading-9 font-bold">{safety.key}</p>
            <p>{safety.mail}</p>
            <p>{safety.content}</p>
            <p>
              {safety.codeBefore}
              <ExternalLink href={SOURCE}>{safety.codeLink}</ExternalLink>
              {safety.codeAfter}
            </p>
            <p>
              <Link to="/privacy" className="underline underline-offset-4">
                {safety.policy}
              </Link>
            </p>
          </div>
        </section>

        <section id="compare" className={`${page} scroll-mt-16 pt-24 sm:pt-40`}>
          <h2 className="text-2xl leading-snug font-bold sm:text-3xl">
            <Phrases text={t.landing.compare.title} />
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-8 text-pretty text-muted">
            {t.landing.compare.leadBefore}
            <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
            {t.landing.compare.leadAfter}
          </p>
          <table className="mt-8 w-full table-fixed border-collapse text-left text-[0.8125rem] leading-6 sm:text-sm sm:leading-7">
            <thead>
              <tr className="border-b border-ink">
                <th scope="col" className="w-[24%] py-2 pr-3 sm:w-1/5">
                  <span className="sr-only">{t.landing.compare.item}</span>
                </th>
                <th scope="col" className="py-2 pr-3 sm:pr-6">
                  Resender
                </th>
                <th scope="col" className="py-2">
                  Resend Inboxes
                </th>
              </tr>
            </thead>
            <tbody>
              {comparison.map(([item, ours, theirs]) => (
                <tr key={item} className="border-b border-line align-top">
                  <th scope="row" className="py-3 pr-3 font-normal text-muted">
                    {item}
                  </th>
                  <td className="py-3 pr-3 sm:pr-6">{ours}</td>
                  <td className="py-3">{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-xs leading-6 text-muted">{t.landing.compare.source}</p>
        </section>

        <section id="faq" className={`${page} scroll-mt-16 pt-20 pb-24 sm:pt-28 sm:pb-40`}>
          <h2 className="text-2xl leading-snug font-bold sm:text-3xl">{t.landing.faq.title}</h2>
          <div className="mt-6 max-w-3xl">
            {faq.map(([question, answer]) => (
              <details key={question}>
                <summary className="cursor-pointer py-2.5 text-base leading-7 font-semibold hover:underline">
                  {question}
                </summary>
                <p className="pb-5 pl-4.5 text-base leading-8 text-pretty text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="bg-black">
          <div className={`${page} pt-20 pb-10 sm:pt-32 sm:pb-16`}>
            <p className="mb-8 text-3xl leading-snug font-bold text-white sm:text-5xl sm:leading-tight">
              <Phrases text={t.landing.closing} />
            </p>
            <EntryButtons />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
