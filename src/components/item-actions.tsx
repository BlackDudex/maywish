"use client";
import { useState, useTransition } from "react";
import { refreshPrice, removeItem, setGot } from "@/app/[username]/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { CheckIcon, RefreshIcon, TrashIcon } from "./icons";

export function ItemActions({ id, got }: { id: string; got: boolean }) {
  const { t } = useI18n();
  const [error, setError] = useState<Key | null>(null);
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  const run = (work: Promise<{ error?: Key }>) =>
    start(async () => setError((await work.catch(() => ({ error: "err_generic" as Key }))).error ?? null));
  return (
    <>
      <div className="acts" role="group" aria-label={t("item_menu")}>
        <button className={got ? "btn small" : "btn soft small"} disabled={pending} onClick={() => run(setGot(id, !got))}>{!got && <CheckIcon />}{t(got ? "mark_want" : "mark_got")}</button>
        <button className="btn small only" title={t("refresh")} aria-label={t("refresh")} disabled={pending} onClick={() => run(refreshPrice(id))}><RefreshIcon /></button>
        <button className={sure ? "btn small danger" : "btn small only"} title={sure ? undefined : t("remove")} aria-label={sure ? undefined : t("remove")} disabled={pending} onBlur={() => setSure(false)} onClick={() => (sure ? run(removeItem(id)) : setSure(true))}>{sure ? t("remove_sure") : <TrashIcon />}</button>
      </div>
      {error && <p className="error" role="alert">{t(error)}</p>}
    </>
  );
}
