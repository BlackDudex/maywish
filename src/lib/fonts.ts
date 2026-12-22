import { Archivo_Black, JetBrains_Mono, Newsreader, Nunito } from "next/font/google";

// Yalnızca o yazı tipini seçen profil açılınca indirilir.
const serif = Newsreader({ subsets: ["latin", "latin-ext"], variable: "--font-serif", preload: false });
const round = Nunito({ subsets: ["latin", "latin-ext"], variable: "--font-round", preload: false });
const block = Archivo_Black({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-block", preload: false });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-mono", preload: false });

export const lookFonts = [serif, round, block, mono].map((f) => f.variable).join(" ");
