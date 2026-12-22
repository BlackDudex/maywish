import type { Look } from "@/lib/look";

/** Seçilen yazı tipi ve efektle yazılan ad. */
export function LookName({ name, effect }: { name: string; effect: Look["look_effect"] }) {
  if (effect !== "wave") return <span className={`fx-${effect}`}>{name}</span>;
  return (
    <span className="fx-wave">
      <span className="hidden">{name}</span>
      <span aria-hidden>{[...name].map((c, i) => <i key={i} style={{ animationDelay: `${i * 70}ms` }}>{c === " " ? "\u00a0" : c}</i>)}</span>
    </span>
  );
}
