"use client";
import Link from "next/link";
import { useId, useState, useTransition, type FormEvent } from "react";
import { previewLink } from "@/app/[username]/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { List } from "@/lib/items";
import type { Preview } from "@/lib/link/preview";
import { ItemForm } from "./item-form";

export function AddItem({ lists, listId }: { lists: List[]; listId: string | null }) {
  const { t } = useI18n();
  const id = useId();
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();
  const reset = () => { setPreview(null); setUrl(""); };
  const look = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const result = await previewLink(url).catch(() => ({ error: "err_generic" as Key, preview: undefined }));
      setError(result.error ?? null);
      setPreview(result.preview ?? null);
    });
  };
  return (
    <section className="add" aria-label={t("add_title")}>
      {preview ? <ItemForm lists={lists} listId={listId} preview={preview} onDone={reset} onCancel={reset} /> : (
        <form className="line" onSubmit={look}>
          <div className="field">
            <label htmlFor={id}>{t("add_label")}</label>
            <input id={id} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={t("add_placeholder")} value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2048} required />
          </div>
          <button className="btn main" disabled={pending}>{t(pending ? "add_fetching" : "add_fetch")}</button>
        </form>
      )}
      {!preview && <p className="muted small">{t("btn_hint")} <Link href="/items/add">{t("preview_use_button")}</Link>. <Link href="/items/import">{t("imp_link")}</Link></p>}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </section>
  );
}
