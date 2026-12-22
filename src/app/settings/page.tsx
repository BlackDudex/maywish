import Link from "next/link";
import { PasswordForm } from "@/components/auth-forms";
import { AvatarForm, DeleteForm, PrivacyForm, ProfileForm } from "@/components/settings-forms";
import { LookForm } from "@/components/look-form";
import { getI18n } from "@/i18n/server";
import { requireMember } from "@/lib/auth";
import { lookFonts } from "@/lib/fonts";

export const generateMetadata = async () => ({ title: (await getI18n()).t("settings_title"), robots: { index: false } });

export default async function Page() {
  const member = await requireMember("/settings");
  const { t } = await getI18n();
  return (
    <div className="settings">
      <div className="lead"><h1>{t("settings_title")}</h1><p className="muted">{member.email}</p></div>
      <section><h2>{t("s_photo")}</h2><AvatarForm profile={member.profile} /></section>
      <section><h2>{t("s_profile")}</h2><ProfileForm profile={member.profile} /></section>
      <section className={lookFonts} id="look"><h2>{t("s_look")}</h2><LookForm profile={member.profile} /></section>
      <section><h2>{t("s_privacy")}</h2><PrivacyForm profile={member.profile} /></section>
      <section><h2>{t("s_password")}</h2><PasswordForm /></section>
      <section><h2>{t("s_data")}</h2><div className="row"><Link className="btn" href="/items/import">{t("imp_title")}</Link><a className="btn" href="/settings/export" download>{t("export")}</a></div></section>
      <section><h2>{t("s_delete")}</h2><DeleteForm username={member.profile.username} /></section>
    </div>
  );
}
