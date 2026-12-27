import { useEffect } from "react";
import { Link } from "react-router-dom";
import { lang, locale, t } from "../../lib/i18n";
import { CONTACT } from "../../lib/links";
import type { Legal } from "../../locales/legal/ja";
import { Brand } from "../components/brand";
import { LanguageSwitch } from "../components/language-switch";

const documents: Record<typeof lang, () => Promise<{ legal: Legal }>> = {
  ja: () => import("../../locales/legal/ja"),
  en: () => import("../../locales/legal/en")
};
const { legal } = await documents[lang]();

const UPDATED = "2026-12-28";

export function LegalPage({ name }: { name: keyof Legal }) {
  const { title, lead, sections } = legal[name];
  const other = name === "terms" ? "privacy" : "terms";
  const updated = new Date(`${UPDATED}T00:00`).toLocaleDateString(locale, { dateStyle: "long" });

  useEffect(() => {
    document.title = `${title} - Resender`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
        <Link to="/" aria-label={t.legal.toTop}>
          <Brand />
        </Link>
        <LanguageSwitch />
      </header>
      <main className="mx-auto max-w-3xl px-5 pt-8 pb-20 text-sm leading-7 sm:px-8">
        <h1 className="text-3xl leading-tight font-bold">{title}</h1>
        <p className="mt-3 text-xs text-muted">{t.legal.updated(updated)}</p>
        <p className="mt-6">{lead}</p>
        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-base font-bold">{section.title}</h2>
            {section.text?.map((paragraph) => (
              <p key={paragraph} className="mt-3">
                {paragraph}
              </p>
            ))}
            {section.items && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {section.after?.map((paragraph) => (
              <p key={paragraph} className="mt-3">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <section className="mt-10 border-t border-line pt-6">
          <h2 className="text-base font-bold">{t.legal.contact}</h2>
          <p className="mt-3">
            Aki{" "}
            <a href={`mailto:${CONTACT}`} className="underline underline-offset-4">
              {CONTACT}
            </a>
          </p>
          <p className="mt-6">
            <Link to={`/${other}`} className="underline underline-offset-4">
              {legal[other].title}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
