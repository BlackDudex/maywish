"use client";
import { useState } from "react";
import { useI18n } from "@/i18n/client";

/** Telefonda paylaşım menüsünü açar, bilgisayarda linki kopyalar. */
export function ShareButton({ path }: { path: string }) {
  const { t } = useI18n();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = location.origin + path;
    if (matchMedia("(pointer: coarse)").matches && navigator.share) return void navigator.share({ url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setLink(url);
    }
  };
  return (
    <>
      <button type="button" className="btn" onClick={share}><span role="status">{t(copied ? "share_copied" : "share")}</span></button>
      {link && <p className="small">{link}</p>}
    </>
  );
}
