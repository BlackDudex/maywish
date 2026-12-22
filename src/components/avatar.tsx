import { avatarUrl } from "@/lib/avatar";

export function Avatar({ path, name }: { path: string | null; name: string }) {
  const src = avatarUrl(path);
  // eslint-disable-next-line @next/next/no-img-element -- fotoğraf yüklenirken zaten küçültülüyor
  return src ? <img className="avatar" src={src} alt="" /> : <div className="avatar" aria-hidden>{[...name][0]?.toUpperCase()}</div>;
}
