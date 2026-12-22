import Image from "next/image";
import type { ReactNode } from "react";
import room from "@/photos/room-sofa.webp";

/** Hesap ve hata ekranları: solda içerik, sağda fotoğraf; dar ekranda fotoğraf üstte şerit olur. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return <div className="frame"><div className="side">{children}</div><Image src={room} alt="" sizes="(max-width: 860px) 100vw, 55vw" placeholder="blur" /></div>;
}
