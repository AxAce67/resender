import type { Messages } from "../locales/ja";

const locales: Record<string, () => Promise<Messages>> = {
  ja: async () => (await import("../locales/ja")).ja,
  en: async () => (await import("../locales/en")).en
};

export const languages = [
  ["ja", "日本語"],
  ["en", "English"]
] as const;

export type LangSetting = "auto" | (typeof languages)[number][0];

const KEY = "resender.lang";

const isKnown = (value: string | null | undefined): value is Exclude<LangSetting, "auto"> =>
  languages.some(([id]) => id === value);

export function getLangSetting(): LangSetting {
  const saved = localStorage.getItem(KEY);
  return isKnown(saved) ? saved : "auto";
}

/** Pages opened from an email use the language of that email */
function detect() {
  const { pathname, searchParams } = new URL(window.location.href);
  const fromEmail = /^\/(verify-email|reset-password)$/.test(pathname) ? searchParams.get("lang") : null;
  const browser = navigator.languages.map((tag) => tag.toLowerCase().split("-")[0]).find(isKnown);
  return [fromEmail, getLangSetting(), browser].find(isKnown) ?? "en";
}

export const lang = detect();

/** For dates and sorting. Keeps the region of the browser, such as en-GB */
export const locale = navigator.languages.find((tag) => tag.toLowerCase().startsWith(`${lang}-`)) ?? lang;

export const t = await locales[lang]();

/** Reloads the page, because texts are read only once */
export function changeLang(setting: LangSetting) {
  if (setting === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, setting);
  const url = new URL(window.location.href);
  url.searchParams.delete("lang");
  window.history.replaceState(window.history.state, "", url);
  window.location.reload();
}
