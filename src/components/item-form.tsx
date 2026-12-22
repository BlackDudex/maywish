"use client";
import Link from "next/link";
import { useId, useState, useTransition, type FormEvent } from "react";
import { addItem } from "@/app/[username]/actions";
import { money, type Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Preview } from "@/lib/link/preview";
import { ProductImage } from "./product-image";

function noteFor(p: Preview): Key | null {
  if (p.status === "ok") return null;
  if (p.status === "unsupported") return "preview_unsupported";
  if (p.source === "browser") return "btn_no_price";
  if (p.status === "partial") return "preview_partial";
  return p.refused ? "preview_refused" : "preview_failed";
}

/** Okunan bilgiyi gösterir; üye adı düzeltip ürünü ekler. Fiyat değiştirilemez. */
export function ItemForm({ preview, onDone, onCancel }: { preview: Preview; onDone: () => void; onCancel: () => void }) {
  const { t, lang } = useI18n();
  const id = useId();
  const [name, setName] = useState(preview.name ?? "");
  const [got, setGot] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();
  const note = noteFor(preview);
  const save = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const result = await addItem({ previewId: preview.id, name, got }).catch(() => ({ error: "err_generic" as Key }));
      if (result.error) setError(result.error);
      else onDone();
    });
  };
  return (
    <form className="stack" onSubmit={save}>
      <div className="preview">
        <ProductImage src={preview.image_url} shop={new URL(preview.url).hostname.replace(/^www\./, "")} />
        <div className="stack" style={{ gap: 10 }}>
          <div className="field">
            <label htmlFor={id}>{t("add_name")}</label>
            <input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={160} required />
          </div>
          <p className="price tag">{preview.price !== null && preview.currency ? money(preview.price, preview.currency, lang) : t("no_price")}</p>
          <label className="check"><input type="checkbox" checked={got} onChange={(e) => setGot(e.target.checked)} />{t("add_got")}</label>
        </div>
      </div>
      {note && (
        <p className="note">
          {t(note)}
          {preview.source === "server" && preview.status !== "unsupported" && <> {t("btn_hint")} <Link href="/items/add">{t("preview_use_button")}</Link></>}
        </p>
      )}
      <div className="row">
        <button className="btn main" disabled={pending}>{t("add_save")}</button>
        <button type="button" className="btn" onClick={onCancel} disabled={pending}>{t("cancel")}</button>
      </div>
      {error && <p className="error" role="alert">{t(error)}</p>}
    </form>
  );
}
