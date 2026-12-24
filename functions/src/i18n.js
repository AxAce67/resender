import { en } from "./locales/en.js";
import { ja } from "./locales/ja.js";

const locales = { ja, en };

/** Rows saved before languages were added have none, and those users read Japanese */
export const toLang = (value) => (Object.hasOwn(locales, value ?? "") ? value : "ja");

/** An argument can be another text, given as { key } */
export function say(lang, key, ...args) {
  const text = locales[toLang(lang)][key];
  return typeof text === "function" ? text(...args.map((arg) => (arg?.key ? say(lang, arg.key) : arg))) : text;
}
