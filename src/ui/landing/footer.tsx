import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";
import { CONTACT, SOURCE } from "../../lib/links";
import { hasStatusPage } from "../../lib/status";
import { isSignupOpen } from "../../lib/signup";
import { CroppedLogo } from "../components/brand";
import { LanguageSwitch } from "../components/language-switch";
import { nav } from "./nav";

const Column = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col items-start text-sm [&_a]:py-1.5 [&_a]:hover:underline">
    <p className="mb-2 text-xs text-muted">{title}</p>
    {children}
  </div>
);

export function Footer() {
  const { user } = useAuth();
  return (
    <footer className="on-dark overflow-hidden bg-[#0f0f0f] text-ink">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-5 pt-12 pb-14 sm:px-8 sm:pb-16 lg:grid-cols-[1fr_auto]">
        <div className="max-w-sm">
          <p className="text-sm leading-7 font-semibold">{t.common.unofficial}</p>
          <p className="mt-2 text-xs leading-6 text-muted">{t.landing.logoOwner}</p>
          <div className="mt-5 -ml-2.5">
            <LanguageSwitch />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-10 gap-y-10 sm:grid-cols-3 lg:gap-x-16">
          <Column title={t.landing.onThisPage}>
            {nav.map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </Column>
          <Column title="Resender">
            {user ? (
              <Link to="/inbox">{t.landing.openInbox}</Link>
            ) : (
              <>
                {isSignupOpen && <Link to="/signup">{t.landing.createAccount}</Link>}
                <Link to="/login">{t.common.logIn}</Link>
              </>
            )}
            <a href="#demo">{t.landing.demo.label}</a>
            <a href={SOURCE} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </Column>
          <Column title={t.legal.nav}>
            {hasStatusPage && <Link to="/status">{t.status.title}</Link>}
            <Link to="/terms">{t.legal.terms}</Link>
            <Link to="/privacy">{t.legal.privacy}</Link>
            <a href={`mailto:${CONTACT}`}>{t.legal.contact}</a>
          </Column>
        </div>
      </div>
      <CroppedLogo className="mx-auto block w-full max-w-6xl px-5 sm:px-8" />
    </footer>
  );
}
