"use client";
import { useState } from "react";
import { saveLook } from "@/app/settings/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Member } from "@/lib/auth";
import { LOOK, type Look } from "@/lib/look";
import { Avatar } from "./avatar";
import { Message, useKeptForm } from "./form";
import { LookName } from "./look-name";

export function LookForm({ profile }: { profile: Member["profile"] }) {
  const { t } = useI18n();
  const { state, pending, onSubmit } = useKeptForm(saveLook);
  const [look, setLook] = useState<Look>({ look_bg: profile.look_bg, look_accent: profile.look_accent, look_font: profile.look_font, look_effect: profile.look_effect });
  const name = profile.display_name || profile.username;
  return (
    <form onSubmit={onSubmit}>
      <div className="look-preview look" data-bg={look.look_bg} data-accent={look.look_accent} data-font={look.look_font} aria-hidden>
        <Avatar path={profile.avatar_path} name={name} />
        <div><p className="look-name"><LookName name={name} effect={look.look_effect} /></p><p className="muted">@{profile.username}</p></div>
      </div>
      {(Object.keys(LOOK) as (keyof Look)[]).map((part) => (
        <fieldset key={part} className="choices">
          <legend>{t(part)}</legend>
          {LOOK[part].map((value) => (
            <label key={value} className={part === "look_bg" || part === "look_accent" ? "swatch look" : "pick look"}
              {...(part === "look_bg" ? { "data-bg": value } : part === "look_accent" ? { "data-accent": value } : part === "look_font" ? { "data-font": value } : {})}>
              <input type="radio" name={part} value={value} checked={look[part] === value} onChange={() => setLook((old) => ({ ...old, [part]: value }))} />
              <span>{t(`${part.replace("look_", "")}_${value}` as Key)}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <Message state={state} />
      <button className="btn main" disabled={pending}>{t("save")}</button>
    </form>
  );
}
