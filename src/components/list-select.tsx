"use client";
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import type { List } from "@/lib/items";

type Props = { lists: List[]; value: string | null; onChange: (id: string | null) => void; label?: string; disabled?: boolean };

export function ListSelect({ lists, value, onChange, label, disabled }: Props) {
  const { t } = useI18n();
  const id = useId();
  if (!lists.length) return null;
  const select = (
    <select id={id} aria-label={label ? undefined : t("list_move")} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{t("list_none")}</option>
      {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
    </select>
  );
  return label ? <div className="field"><label htmlFor={id}>{label}</label>{select}</div> : select;
}
