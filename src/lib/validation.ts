import { z } from "zod";

/** Veritabanındaki profiles.username kuralıyla aynı kalmalı. */
export const RESERVED = new Set(
  ("about account admin api app auth blog contact explore help home item items legal list lists login logout maywish me " +
    "mod moderator new official privacy profile register root search settings share signin signup static staff support " +
    "system terms welcome www").split(" "),
);

// Hata metinleri çeviri anahtarıdır (src/i18n).
export const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, "err_username_format")
  .refine((v) => !RESERVED.has(v), "err_username_taken");
export const email = z.string().trim().toLowerCase().pipe(z.email("err_email"));
export const password = z.string().min(8, "err_password_short").max(72, "err_password_long");
export const displayName = z.string().trim().min(1, "err_name_required").max(40, "err_name_long");
export const bio = z.string().trim().max(160, "err_bio_long");
export const itemName = z.string().trim().min(1, "err_item_name").max(160, "err_item_name");
export const listName = z.string().trim().min(1, "err_list_name").max(40, "err_list_name");

/** Girişten sonra yalnızca kendi sitemizdeki bir adrese dönülür. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value) || /[\\\u0000-\u001f]/.test(value)) return "/";
  return value;
}
