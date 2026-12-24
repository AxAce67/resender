import { changeLang, lang, languages } from "../../lib/i18n";

export const LanguageSwitch = () => (
  <div className="flex gap-1 text-xs text-muted">
    {languages.map(([id, name]) => (
      <button
        key={id}
        lang={id}
        aria-pressed={id === lang}
        onClick={() => id !== lang && changeLang(id)}
        className="rounded-md px-2.5 py-2 hover:bg-hover aria-pressed:font-semibold aria-pressed:text-ink"
      >
        {name}
      </button>
    ))}
  </div>
);
