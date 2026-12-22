/** Profil görünümü seçenekleri. Veritabanındaki profiles.look_* kurallarıyla aynı kalmalı; renkler src/app/look.css içinde. */
export const LOOK = {
  look_bg: ["none", "sand", "ice", "sage", "rose", "night", "forest", "wine"],
  look_accent: ["green", "blue", "purple", "red", "orange", "pink"],
  look_font: ["plain", "serif", "round", "block", "mono"],
  look_effect: ["none", "shine", "glow", "wave"],
} as const;

export type Look = { -readonly [K in keyof typeof LOOK]: (typeof LOOK)[K][number] };
