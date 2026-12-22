"use client";
import { useState } from "react";
import { TagMark } from "./icons";

export function ProductImage({ src, shop }: { src: string | null; shop: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) return <div className="pic" aria-hidden><TagMark />{shop}</div>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- adresler her mağazadan gelebilir
    <img className="pic" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
  );
}
