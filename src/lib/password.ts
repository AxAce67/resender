import { z } from "zod";
import type { Lang } from "./lang";

const rules = {
  ja: ["8文字以上が必要です", "英字を含めてください", "数字を含めてください", "記号を含めてください"],
  en: ["Use at least 8 characters", "Include a letter", "Include a number", "Include a symbol"]
};

export const newPassword = (lang: Lang) => {
  const [length, letter, digit, symbol] = rules[lang];
  return z
    .string()
    .min(8, length)
    .regex(/[A-Za-z]/, letter)
    .regex(/[0-9]/, digit)
    .regex(/[^A-Za-z0-9]/, symbol);
};
