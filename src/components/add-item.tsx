"use client";
import { useId, useState, useTransition, type FormEvent } from "react";
import { addItem, previewLink } from "@/app/[username]/actions";
import { money, type Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Preview } from "@/lib/link/preview";
import { ProductImage } from "./product-image";

const NOTES: Record<Preview["status"], Key | null> = {
  ok: null, partial: "preview_partial", unsupported: "preview_unsupported", failed: "preview_failed",
};

export function AddItem() {
  const { t, lang } = useI18n();
  const id = useId();
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [name, setName] = useState("");
  const [got, setGot] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();

  const run = (work: () => Promise<Key | undefined>) =>
    start(async () => {
      setError(null);
      try {
        const failed = await work();
        if (failed) setError(failed);
      } catch {
        setError("err_generic");
      }
    });
  const reset = () => { setPreview(null); setUrl(""); setName(""); setGot(false); setError(null); };
  const look = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const result = await previewLink(url);
      if (!result.preview) return result.error;
      setPreview(result.preview);
      setName(result.preview.name ?? "");
    });
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const result = await addItem({ previewId: preview!.id, name, got });
      if (result.error) return result.error;
      reset();
    });
  };

  return (
    <section className="add" aria-label={t("add_title")}>
      {!preview ? (
        <form className="line" onSubmit={look}>
          <div className="field">
            <label htmlFor={id}>{t("add_label")}</label>
            <input id={id} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={t("add_placeholder")} value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2048} required />
          </div>
          <button className="btn main" disabled={pending}>{t(pending ? "add_fetching" : "add_fetch")}</button>
        </form>
      ) : (
        <form className="stack" onSubmit={save}>
          <div className="preview">
            <ProductImage src={preview.image_url} shop={new URL(preview.url).hostname.replace(/^www\./, "")} />
            <div className="stack" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor={`${id}n`}>{t("add_name")}</label>
                <input id={`${id}n`} value={name} onChange={(e) => setName(e.target.value)} maxLength={160} required />
              </div>
              <p className="price">{preview.price !== null && preview.currency ? money(preview.price, preview.currency, lang) : t("no_price")}</p>
              <label className="check"><input type="checkbox" checked={got} onChange={(e) => setGot(e.target.checked)} />{t("add_got")}</label>
            </div>
          </div>
          {NOTES[preview.status] && <p className="note">{t(NOTES[preview.status]!)}</p>}
          <div className="row">
            <button className="btn main" disabled={pending}>{t("add_save")}</button>
            <button type="button" className="btn" onClick={reset} disabled={pending}>{t("cancel")}</button>
          </div>
        </form>
      )}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </section>
  );
}
