import type { ReactNode } from "react";
import { ArrowDown, ArrowUpRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { isSignupOpen } from "../../lib/signup";
import { Brand } from "../components/brand";
import { Footer } from "../landing/footer";
import { Demo } from "../landing/demo";
import { Phrases } from "../landing/phrases";
import { Earth } from "../landing/earth";
import { ResendLogo } from "../landing/resend-logo";
import { Features } from "../landing/features";
import { Setup } from "../landing/setup";
import { t } from "../../lib/i18n";
import { SOURCE } from "../../lib/links";
import { nav } from "../landing/nav";

const page = "mx-auto max-w-7xl px-5 sm:px-8";
const { safety, why } = t.landing;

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
    <div className="on-dark relative min-h-dvh bg-black text-ink">
      <header className="on-dark sticky top-0 z-30 border-b border-white/10 bg-black text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-5 sm:px-8">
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
          <div className="mx-auto flex min-h-[min(calc(100svh-4rem),75rem)] max-w-7xl flex-col px-5 pt-10 sm:px-8 sm:pt-14">
            <div className="on-dark relative z-10">
              <h1 className="display text-[2.75rem] sm:text-7xl lg:text-[5.5rem]">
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

        <section className={`${page} pt-16 sm:pt-32`}>
          <h2 className="text-base text-muted">{why.title}</h2>
          <p className="display mt-5 text-[2rem] sm:text-6xl lg:text-7xl">
            {why.text.map((sentence) => (
              <span key={sentence} className="block">
                <Phrases text={sentence} />
              </span>
            ))}
          </p>
          <p className="mt-10 text-base leading-8 sm:text-lg">{why.by}</p>
          <p className="text-base leading-8 text-muted">
            {why.nowBefore}
            <a href="#compare" className="text-ink underline underline-offset-4">
              {why.nowLink}
            </a>
            {why.nowAfter}
          </p>
        </section>

        <section id="how" className={`${page} grid scroll-mt-16 gap-x-16 gap-y-8 pt-32 sm:pt-44 lg:grid-cols-2`}>
          <h2 className="display text-4xl sm:text-5xl">
            <Phrases text={t.landing.how.title} />
          </h2>
          <div>
            <p className="text-lg leading-9 text-pretty sm:text-xl sm:leading-10">{t.landing.how.lead}</p>
            <p className="mt-6 text-base leading-8 text-pretty text-muted">
              {t.landing.how.whatBefore}
              <ExternalLink href="https://resend.com">{t.landing.how.whatLink}</ExternalLink>
              {t.landing.how.whatAfter}
              {t.landing.how.storage}
            </p>
          </div>
        </section>

        <section id="features" className={`${page} scroll-mt-16 pt-32 sm:pt-44`}>
          <h2 className="sr-only">{t.landing.featuresTitle}</h2>
          <Features />
        </section>

        <section id="start" className="scroll-mt-16 pt-32 sm:pt-44">
          <div className={`${page} grid items-end gap-x-16 gap-y-6 lg:grid-cols-2`}>
            <h2 className="display text-[2.75rem] sm:text-7xl lg:text-[5.5rem]">
              <Phrases text={t.landing.start.title} />
            </h2>
            <p className="max-w-xl text-base leading-8 text-pretty text-muted">{t.landing.start.lead}</p>
          </div>
          <Setup />
        </section>

        <section className={`${page} pt-32 sm:pt-44`}>
          <h2 className="text-base text-muted">{safety.title}</h2>
          <p className="display mt-5 text-[2rem] sm:text-6xl lg:text-7xl">
            <Phrases text={safety.key} />
          </p>
          <div className="mt-10 grid gap-x-16 gap-y-6 text-base leading-8 text-pretty sm:mt-14 lg:grid-cols-2">
            <p>{safety.mail}</p>
            <div className="space-y-6">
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
          </div>
        </section>

        <section id="compare" className={`${page} scroll-mt-16 pt-32 sm:pt-44`}>
          <h2 className="display text-4xl sm:text-5xl">
            <Phrases text={t.landing.compare.title} />
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-8 text-pretty text-muted">
            {t.landing.compare.leadBefore}
            <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
            {t.landing.compare.leadAfter}
          </p>
          <table className="mt-10 w-full table-fixed border-collapse text-left text-sm leading-6 sm:text-lg sm:leading-8">
            <thead>
              <tr>
                <th scope="col" className="w-[24%] pb-4 sm:w-1/4">
                  <span className="sr-only">{t.landing.compare.item}</span>
                </th>
                <th scope="col" className="pr-4 pb-4 sm:pr-10">
                  Resender
                </th>
                <th scope="col" className="pb-4 text-muted">
                  Resend Inboxes
                </th>
              </tr>
            </thead>
            <tbody>
              {comparison.map(([item, ours, theirs]) => (
                <tr key={item} className="border-t border-line align-top">
                  <th scope="row" className="py-4 pr-3 font-normal text-muted">
                    {item}
                  </th>
                  <td className="py-4 pr-4 sm:pr-10">{ours}</td>
                  <td className="py-4 text-muted">{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-xs leading-6 text-muted">{t.landing.compare.source}</p>
        </section>

        <section
          id="faq"
          className={`${page} grid scroll-mt-16 gap-x-16 gap-y-8 pt-32 sm:pt-44 lg:grid-cols-[1fr_2fr]`}
        >
          <h2 className="display text-4xl sm:text-5xl">{t.landing.faq.title}</h2>
          <div>
            {faq.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex cursor-pointer list-none gap-4 py-3 text-lg leading-8 font-semibold text-white/75 group-open:text-white hover:text-white sm:text-2xl sm:leading-10 [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{question}</span>
                  <Plus
                    size={24}
                    aria-hidden
                    className="mt-1 shrink-0 transition-transform group-open:rotate-45 sm:mt-2"
                  />
                </summary>
                <p className="max-w-2xl pb-8 text-base leading-8 text-pretty text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <div className={`${page} pt-32 pb-12 sm:pt-52 sm:pb-20`}>
          <p className="display mb-10 text-[2.75rem] sm:text-7xl lg:text-[5.5rem]">
            <Phrases text={t.landing.closing} />
          </p>
          <EntryButtons />
        </div>
      </main>

      <Footer />
    </div>
  );
}
