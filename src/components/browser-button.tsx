"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { previewCapture } from "@/app/[username]/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { bookmarklet, readCapture } from "@/lib/bookmarklet";
import type { List } from "@/lib/items";
import type { Preview } from "@/lib/link/preview";
import { ItemForm } from "./item-form";

const KEPT = "maywish-capture";

/** Düğmeyle gelen ürünü gösterir; ürün gelmediyse düğmenin nasıl kurulacağını anlatır. */
export function BrowserButton({ username, lists }: { username: string | null; lists: List[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const button = useRef<HTMLAnchorElement>(null);
  const started = useRef(false);
  const [state, setState] = useState<{ step: "setup" | "reading" | "login" } | { step: "form"; preview: Preview } | { step: "error"; error: Key }>({ step: "setup" });

  // React "javascript:" adreslerini engellediği için düğmenin adresi doğrudan yazılır.
  useEffect(() => { button.current?.setAttribute("href", bookmarklet(location.origin)); }, [state.step]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      // Giriş yapmamış üyenin ürünü, girişten dönene kadar bu sekmede saklanır.
      const hash = location.hash || sessionStorage.getItem(KEPT) || "";
      const capture = hash ? readCapture(hash) : null;
      if (!capture) return;
      history.replaceState(history.state, "", location.pathname);
      if (!username) {
        try { sessionStorage.setItem(KEPT, hash); } catch { /* Çok büyük sayfa saklanamaz; üye düğmeye yeniden basar. */ }
        return setState({ step: "login" });
      }
      sessionStorage.removeItem(KEPT);
      setState({ step: "reading" });
      const result = await previewCapture(capture).catch(() => ({ error: "err_generic" as Key, preview: undefined }));
      setState(result.preview ? { step: "form", preview: result.preview } : { step: "error", error: result.error ?? "err_generic" });
    })();
  }, [username]);

  const leave = () => router.push(`/${username}`);
  if (state.step === "reading") return <p role="status">{t("btn_reading")}</p>;
  if (state.step === "login") return <div className="stack"><h1>{t("add_title")}</h1><p>{t("btn_login")}</p><div><Link className="btn main" href="/login?next=/items/add">{t("nav_login")}</Link></div></div>;
  if (state.step === "form") return <div className="stack"><h1>{t("add_title")}</h1><section className="add"><ItemForm lists={lists} preview={state.preview} onDone={leave} onCancel={leave} /></section></div>;
  return (
    <div className="stack" style={{ gap: 24 }}>
      {state.step === "error" && <p className="note bad" role="alert">{t(state.error)}</p>}
      <div className="stack"><h1>{t("btn_title")}</h1><p className="muted">{t("btn_text")}</p></div>
      <div className="drag"><a ref={button} className="btn main" draggable onClick={(e) => e.preventDefault()}>{t("btn_name")}</a></div>
      <ol className="steps"><li>{t("btn_1")}</li><li>{t("btn_2")}</li><li>{t("btn_3")}</li></ol>
      <p className="muted small">{t("btn_note")}</p>
    </div>
  );
}
