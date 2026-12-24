export type Lang = "ja" | "en";

export const isLang = (value: string | null): value is Lang => value === "ja" || value === "en";

export const browserLang: Lang = navigator.language.toLowerCase().startsWith("ja") ? "ja" : "en";
