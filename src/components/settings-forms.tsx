"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { deleteAccount, saveAvatar, savePrivacy, saveProfile } from "@/app/settings/actions";
import { useI18n } from "@/i18n/client";
import type { Member } from "@/lib/auth";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Avatar } from "./avatar";
import { Field, Message, Submit, useKeptForm } from "./form";

type P = { profile: Member["profile"] };

export function ProfileForm({ profile }: P) {
  const { t } = useI18n();
  const [state, action] = useActionState(saveProfile, {});
  return (
    <form action={action}>
      <Field name="display_name" label={t("display_name")} state={state} defaultValue={profile.display_name} maxLength={40} required />
      <Field name="username" label={t("username")} hint={t("username_hint")} state={state} defaultValue={profile.username} minLength={3} maxLength={20} autoCapitalize="none" spellCheck={false} required />
      <Field name="bio" label={t("bio")} state={state} defaultValue={profile.bio} maxLength={160} multiline />
      <Message state={state} />
      <Submit>{t("save")}</Submit>
    </form>
  );
}

export function PrivacyForm({ profile }: P) {
  const { t } = useI18n();
  const { state, pending, onSubmit } = useKeptForm(savePrivacy);
  const [open, setOpen] = useState(profile.is_public);
  const [prices, setPrices] = useState(profile.show_prices);
  return (
    <form onSubmit={onSubmit}>
      <label className="check wide">
        <input type="checkbox" name="is_public" checked={open} onChange={(e) => setOpen(e.target.checked)} />
        <span>{t("is_public")}<span className="muted small">{t("is_public_hint")}</span></span>
      </label>
      <label className="check wide">
        <input type="checkbox" name="show_prices" checked={prices} onChange={(e) => setPrices(e.target.checked)} />
        <span>{t("show_prices")}<span className="muted small">{t("show_prices_hint")}</span></span>
      </label>
      <Message state={state} />
      <button className="btn main" disabled={pending}>{t("save")}</button>
    </form>
  );
}

/** Fotoğrafı kare kırpıp 400 piksele küçültür. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(400, side);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/jpeg", 0.88));
}

export function AvatarForm({ profile }: P) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const upload = (file: File) =>
    start(async () => {
      setFailed(false);
      try {
        const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabaseBrowser().storage.from("avatars").upload(path, await shrink(file), { contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw error;
        const result = await saveAvatar(path);
        if (!result.ok) throw new Error("save");
      } catch {
        setFailed(true);
      }
    });
  return (
    <div className="stack">
      <div className="row">
        <Avatar path={profile.avatar_path} name={profile.display_name || profile.username} />
        <button type="button" className="btn" disabled={pending} onClick={() => input.current?.click()}>{t("photo_upload")}</button>
        {profile.avatar_path && (
          <button type="button" className="link" disabled={pending} onClick={() => start(async () => setFailed(!(await saveAvatar(null)).ok))}>{t("photo_remove")}</button>
        )}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label={t("s_photo")}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
      </div>
      {failed && <p className="error" role="alert">{t("err_photo")}</p>}
    </div>
  );
}

export function DeleteForm({ username }: { username: string }) {
  const { t } = useI18n();
  const [state, action] = useActionState(deleteAccount, {});
  return (
    <form action={action}>
      <Message state={state} />
      <Field name="confirm" label={t("delete_text", { username })} state={state} autoComplete="off" autoCapitalize="none" required />
      <Submit className="btn danger">{t("delete_btn")}</Submit>
    </form>
  );
}
