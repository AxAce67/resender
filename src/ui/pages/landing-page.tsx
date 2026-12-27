import type { ReactNode } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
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
import { Sealed } from "../landing/sealed";
import { How } from "../landing/how";
import { Setup } from "../landing/setup";
import { t } from "../../lib/i18n";
import { SOURCE } from "../../lib/links";
import { nav } from "../landing/nav";

const page = "mx-auto max-w-6xl px-5 sm:px-8";
const { nav: names, safety, why } = t.landing;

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
  [t.landing.faq.forgot, t.landing.faq.forgotText],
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

const EntryLink = () => {
  const entry = useEntry();
  return (
    <Link to={entry.to} className="btn border-transparent bg-white px-5 font-bold text-black hover:bg-white/90">
      {entry.label}
    </Link>
  );
};

const outlined = "btn border-white/35 bg-transparent px-5 text-white hover:bg-white/10";

function ClosedNote() {
  const { user } = useAuth();
  return isSignupOpen || user ? null : <p className="w-full text-sm text-white/75">{t.common.signUpClosed}</p>;
}

const section = `${page} scroll-mt-14 pt-20 sm:pt-28`;
const heading = "text-2xl leading-[1.45] font-bold text-balance sm:text-[1.75rem]";
const body = "text-[0.9375rem] leading-7 text-pretty text-white/75";

export function LandingPage() {
  const { user } = useAuth();
  const entry = useEntry();

  return (
    <div className="on-dark relative min-h-dvh bg-black text-ink">
      <header className="sticky top-0 z-30 bg-black">
        <div className={`${page} flex h-14 items-center gap-2`}>
          <a href="#top" className="flex">
            <Brand />
          </a>
          <nav
            aria-label={t.landing.onThisPage}
            className="mr-3 ml-auto hidden gap-6 text-[0.8125rem] text-white/75 lg:flex"
          >
            {nav.map(([href, label]) => (
              <a key={href} href={href} className="py-2 hover:text-white">
                {label}
              </a>
            ))}
          </nav>
          {!user && isSignupOpen && (
            <Link
              to="/login"
              className="btn ml-auto h-9 border-transparent bg-transparent px-3 text-[0.8125rem] text-white hover:bg-white/10 lg:ml-0"
            >
              {t.common.logIn}
            </Link>
          )}
          <Link
            to={entry.to}
            className={`btn h-9 border-transparent bg-white text-[0.8125rem] font-semibold text-black hover:bg-white/90 lg:ml-0 ${
              user || !isSignupOpen ? "ml-auto" : "hidden sm:inline-flex"
            }`}
          >
            {user ? t.common.inbox : entry.label}
          </Link>
        </div>
      </header>

      <main>
        <div id="top" className="scroll-mt-14 overflow-clip">
          <div className={`${page} relative z-10 pt-10 text-center sm:pt-12`}>
            <h1 className="display">
              <Phrases text={t.landing.heroTitle} />
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-[0.9375rem] leading-7 text-balance text-white/80">
              {t.landing.heroText}
              <span className="block">{t.landing.heroPrivacy}</span>
              <span className="block">{t.common.unofficial}</span>
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <EntryLink />
              <a href="#demo" className={outlined}>
                {t.landing.tryIt}
              </a>
              <ClosedNote />
            </div>
          </div>
          <div className={`${page} relative mt-11`}>
            <Earth className="absolute -top-16 left-1/2 w-[max(100vw,68rem)] -translate-x-1/2 sm:w-[max(125vw,100rem)]" />
            <div id="demo" className="relative scroll-mt-18">
              <Demo />
            </div>
          </div>
        </div>

        <section className={`${page} pt-16 text-center sm:pt-24`}>
          <h2 className="sr-only">{why.title}</h2>
          <p className="text-lg leading-8 font-bold text-balance sm:text-[1.375rem] sm:leading-10">
            <Phrases text={why.text} />
          </p>
          <p className={`mt-3 ${body}`}>
            {why.nowBefore}
            <a href="#compare" className="text-white underline underline-offset-4">
              {why.nowLink}
            </a>
            {why.nowAfter}
          </p>
        </section>

        <section id="how" className={section}>
          <h2 className={`mb-8 text-center sm:mb-10 ${heading}`}>
            <Phrases text={t.landing.how.title} />
          </h2>
          <How />
          <p className="mx-auto mt-6 max-w-3xl text-sm leading-7 text-pretty text-white/70">
            {t.landing.how.whatBefore}
            <ExternalLink href="https://resend.com">{t.landing.how.whatLink}</ExternalLink>
            {t.landing.how.whatAfter}
            {t.landing.how.storage}
          </p>
        </section>

        <section id="features" className={section}>
          <h2 className="sr-only">{names.features}</h2>
          <Features />
        </section>

        <section id="encryption" className={section}>
          <Sealed />
        </section>

        <section id="start" className={section}>
          <h2 className={heading}>{t.landing.start.title}</h2>
          <p className={`mt-3 mb-8 max-w-3xl ${body}`}>
            <ResendLogo className="mr-2 inline-block h-5 align-[-0.3em]" />
            {t.landing.heroNeeds}
            {t.landing.start.lead}
          </p>
          <Setup />
        </section>

        <section className="mt-20 bg-[#141414] py-14 sm:mt-28 sm:py-18">
          <div className={page}>
            <h2 className={heading}>{safety.title}</h2>
            <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-3">
              {safety.points.map(([title, text]) => (
                <div key={title}>
                  <h3 className="font-bold">{title}</h3>
                  <p className="mt-2 text-sm leading-7 text-pretty text-white/75">{text}</p>
                </div>
              ))}
            </div>
            <p className="mt-10 text-sm leading-7 text-pretty text-white/75">
              {safety.codeBefore}
              <ExternalLink href={SOURCE}>{safety.codeLink}</ExternalLink>
              {safety.codeAfter}{" "}
              <Link to="/privacy" className="text-white underline underline-offset-4">
                {safety.policy}
              </Link>
            </p>
          </div>
        </section>

        <section id="compare" className={section}>
          <div className="mx-auto max-w-4xl">
            <h2 className={`text-center ${heading}`}>{names.compare}</h2>
            <p className={`mx-auto mt-3 max-w-2xl text-center text-balance ${body}`}>
              {t.landing.compare.leadBefore}
              <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
              {t.landing.compare.leadAfter}
            </p>
            <table className="mt-8 w-full table-fixed border-collapse text-left text-sm leading-6">
              <thead>
                <tr>
                  <th scope="col" className="w-[24%] pb-3">
                    <span className="sr-only">{t.landing.compare.item}</span>
                  </th>
                  <th scope="col" className="rounded-t-xl bg-[#1f1f1f] px-3 pt-4 pb-2 sm:px-6">
                    Resender
                  </th>
                  <th scope="col" className="px-3 pt-4 pb-2 text-white/75 sm:px-6">
                    Resend Inboxes
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.map(([item, ours, theirs]) => (
                  <tr key={item} className="group align-top">
                    <th scope="row" className="py-2.5 pr-3 font-normal text-white/75">
                      {item}
                    </th>
                    <td className="bg-[#1f1f1f] px-3 py-2.5 group-last:rounded-b-xl group-last:pb-5 sm:px-6">{ours}</td>
                    <td className="px-3 py-2.5 text-white/75 sm:px-6">{theirs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs leading-6 text-muted">{t.landing.compare.source}</p>
          </div>
        </section>

        <section id="faq" className={section}>
          <div className="mx-auto max-w-3xl">
            <h2 className={`mb-8 text-center ${heading}`}>{names.faq}</h2>
            {faq.map(([question, answer]) => (
              <details key={question} className="group mt-2 rounded-xl bg-[#141414] open:bg-[#1f1f1f]">
                <summary className="flex cursor-pointer list-none gap-4 rounded-xl px-5 py-3.5 text-[0.9375rem] leading-7 font-bold hover:bg-[#1f1f1f] [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{question}</span>
                  <Plus
                    size={18}
                    aria-hidden
                    className="mt-1 shrink-0 text-white/70 transition-transform group-open:rotate-45"
                  />
                </summary>
                <p className="px-5 pb-5 text-sm leading-7 text-pretty text-white/75">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <div className={`${page} py-24 text-center sm:py-32`}>
          <p className="display">
            <Phrases text={t.landing.closing} />
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <EntryLink />
            <a href={SOURCE} target="_blank" rel="noreferrer" className={outlined}>
              {t.landing.source}
              <ArrowUpRight size={16} aria-hidden />
            </a>
            <ClosedNote />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
