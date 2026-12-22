import Image from "next/image";
import type { ReactNode } from "react";
import room from "@/photos/room-sofa.webp";

/** Hesap ekranları: solda form, geniş ekranda sağda fotoğraf. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return <div className="frame"><div className="side">{children}</div><Image src={room} alt="" sizes="(max-width: 860px) 1px, 55vw" placeholder="blur" /></div>;
}
