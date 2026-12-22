"use client";
import { useState, useTransition } from "react";
import { addProduct } from "@/app/items/[id]/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";

export function AddProduct({ id }: { id: string }) {
  const { t } = useI18n();
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn main" disabled={pending} onClick={() => start(async () => setError((await addProduct(id).catch(() => ({ error: "err_generic" as Key }))).error ?? null))}>{t("add_save")}</button>
      {error && <p className="error" role="alert">{t(error)}</p>}
    </>
  );
}
