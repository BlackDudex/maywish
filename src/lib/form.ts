import type { z } from "zod";
import type { Key } from "@/i18n";

/** Form işlemlerinin ortak sonucu. values, hatadan sonra alanları dolu tutar (parola asla dönmez). */
export type FormState = {
  ok?: boolean;
  message?: Key;
  errors?: Record<string, Key>;
  values?: Record<string, string>;
};

export function fieldErrors(error: z.ZodError): Record<string, Key> {
  const out: Record<string, Key> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message as Key;
  return out;
}
export const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
