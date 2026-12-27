import { z } from "zod";
import { t } from "./i18n";

export const newPassword = z
  .string()
  .min(12, t.passwordRules.length)
  .regex(/[A-Za-z]/, t.passwordRules.letter)
  .regex(/[0-9]/, t.passwordRules.digit)
  .regex(/[^A-Za-z0-9]/, t.passwordRules.symbol);
