"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { moveItem, removeList, saveList } from "@/app/[username]/actions";
import type { Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { List } from "@/lib/items";
import { ListSelect } from "./list-select";

/** Yeni liste açar veya seçili listeyi düzenler. */
export function ListEditor({ list, username }: { list?: List; username: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(list?.name ?? "");
  const [shown, setShown] = useState(list?.is_public ?? true);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();
  const save = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const result = await saveList(list?.id ?? null, { name, isPublic: shown }).catch(() => ({ error: "err_generic" as Key, id: undefined }));
      setError(result.error ?? null);
      if (result.error) return;
      setOpen(false);
      if (!list) { setName(""); router.push(`/${username}?list=${result.id}`, { scroll: false }); }
    });
  };
  const remove = () =>
    start(async () => {
      const result = await removeList(list!.id).catch(() => ({ error: "err_generic" as Key }));
      if (result.error) setError(result.error);
      else router.push(`/${username}`, { scroll: false });
    });
  if (!open) return <button type="button" className={list ? "btn small" : "link"} onClick={() => { setSure(false); setOpen(true); }}>{t(list ? "list_edit" : "list_new")}</button>;
  return (
    <form className="stack list-form" onSubmit={save}>
      <div className="field"><label htmlFor={id}>{t("list_name")}</label><input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus required /></div>
      <label className="check"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />{t("list_public")}</label>
      <div className="row">
        <button className="btn main small" disabled={pending}>{t("save")}</button>
        <button type="button" className="btn small" disabled={pending} onClick={() => setOpen(false)}>{t("cancel")}</button>
        {list && <button type="button" className="btn small danger" disabled={pending} onClick={() => (sure ? remove() : setSure(true))}>{t(sure ? "list_remove_sure" : "list_remove")}</button>}
      </div>
      {sure && <p className="muted small">{t(list?.is_public ? "list_remove_note" : "list_remove_note_private")}</p>}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </form>
  );
}

export function MoveItem({ id, listId, lists }: { id: string; listId: string | null; lists: List[] }) {
  const { t } = useI18n();
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <ListSelect lists={lists} value={listId} disabled={pending} onChange={(to) => start(async () => setError((await moveItem(id, to).catch(() => ({ error: "err_generic" as Key }))).error ?? null))} />
      {error && <p className="error" role="alert">{t(error)}</p>}
    </>
  );
}
