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

const Row = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section
    id={id}
    className={`${page} grid scroll-mt-14 gap-x-12 gap-y-4 pt-16 sm:pt-22 lg:grid-cols-[14rem_minmax(0,1fr)]`}
  >
    <h2 className="text-xl leading-8 font-bold sm:text-[1.375rem]">{title}</h2>
    <div className="text-[0.9375rem] leading-7 text-pretty">{children}</div>
  </section>
);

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
            <p className="mx-auto mt-3 max-w-xl text-[0.9375rem] leading-7 text-balance text-white/80">
              {t.landing.heroText}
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

        <Row title={why.title}>
          <p className="max-w-2xl">
            {why.text}
            {why.nowBefore}
            <a href="#compare" className="underline underline-offset-4">
              {why.nowLink}
            </a>
            {why.nowAfter}
          </p>
        </Row>

        <Row id="how" title={names.how}>
          <div className="max-w-2xl space-y-4">
            <p>{t.landing.how.lead}</p>
            <p className="text-muted">
              {t.landing.how.whatBefore}
              <ExternalLink href="https://resend.com">{t.landing.how.whatLink}</ExternalLink>
              {t.landing.how.whatAfter}
              {t.landing.how.storage}
            </p>
          </div>
        </Row>

        <Row id="features" title={names.features}>
          <Features />
        </Row>

        <Row id="start" title={names.start}>
          <p>
            <ResendLogo className="mr-2 inline-block h-5 align-[-0.3em]" />
            {t.landing.heroNeeds}
          </p>
          <p className="max-w-2xl text-muted">{t.landing.start.lead}</p>
          <Setup />
        </Row>

        <Row title={safety.title}>
          <div className="max-w-2xl space-y-4">
            <p className="font-bold">{safety.key}</p>
            <p className="text-muted">{safety.mail}</p>
            <p className="text-muted">{safety.content}</p>
            <p className="text-muted">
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
        </Row>

        <Row id="compare" title={names.compare}>
          <p className="max-w-2xl text-muted">
            {t.landing.compare.leadBefore}
            <ExternalLink href="https://resend.com/docs/dashboard/inboxes/introduction">Inboxes</ExternalLink>
            {t.landing.compare.leadAfter}
          </p>
          <table className="mt-6 w-full table-fixed border-collapse text-left text-sm leading-6">
            <thead>
              <tr>
                <th scope="col" className="w-[24%] pb-3">
                  <span className="sr-only">{t.landing.compare.item}</span>
                </th>
                <th scope="col" className="pr-4 pb-3 sm:pr-8">
                  Resender
                </th>
                <th scope="col" className="pb-3 text-muted">
                  Resend Inboxes
                </th>
              </tr>
            </thead>
            <tbody>
              {comparison.map(([item, ours, theirs]) => (
                <tr key={item} className="align-top">
                  <th scope="row" className="py-2 pr-3 font-normal text-muted">
                    {item}
                  </th>
                  <td className="py-2 pr-4 sm:pr-8">{ours}</td>
                  <td className="py-2 text-muted">{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs leading-6 text-muted">{t.landing.compare.source}</p>
        </Row>

        <Row id="faq" title={names.faq}>
          {faq.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer list-none gap-4 py-1.5 leading-7 group-open:font-bold hover:text-white [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{question}</span>
                <Plus
                  size={18}
                  aria-hidden
                  className="mt-1 shrink-0 text-muted transition-transform group-open:rotate-45"
                />
              </summary>
              <p className="max-w-2xl pb-5 text-sm leading-7 text-muted">{answer}</p>
            </details>
          ))}
        </Row>

        <div className={`${page} py-20 text-center sm:py-26`}>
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
