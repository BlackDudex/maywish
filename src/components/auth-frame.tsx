import type { ReactNode } from "react";
import { Shelf } from "./shelf";

/** Hesap ekranları: solda form, geniş ekranda yanında örnek raf. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return <div className="frame"><div className="side">{children}</div><Shelf /></div>;
}
