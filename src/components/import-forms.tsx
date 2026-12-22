"use client";
import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { findSteam, importLink, importSteam, type RowResult } from "@/app/items/import/actions";
import { money, type Key } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { readImport, type ImportRow } from "@/lib/csv";
import type { List } from "@/lib/items";
import type { Game } from "@/lib/steam";
import { ListSelect } from "./list-select";
import { ProductImage } from "./product-image";

type Props = { lists: List[]; username: string };

export function SteamImport({ lists, username }: Props) {
  const { t, lang } = useI18n();
  const [profile, setProfile] = useState("");
  const [games, setGames] = useState<(Game & { owned: boolean })[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [listId, setListId] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [pending, start] = useTransition();

  const find = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const result = await findSteam(profile).catch(() => ({ error: "err_generic" as Key, games: undefined }));
      setError(result.error ?? null);
      setAdded(null);
      setGames(result.games ?? null);
      setPicked(new Set(result.games?.filter((g) => !g.owned).map((g) => g.appid)));
    });
  };
  const save = () =>
    start(async () => {
      const result = await importSteam([...picked], listId).catch(() => ({ error: "err_generic" as Key, added: undefined }));
      setError(result.error ?? null);
      if (result.added) { setAdded(result.added); setGames(null); }
    });
  const toggle = (id: number) => setPicked((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });

  return (
    <div className="stack">
      <form className="stack" onSubmit={find}>
        <div className="field">
          <label htmlFor="steam">{t("steam_label")}</label>
          <input id="steam" value={profile} onChange={(e) => setProfile(e.target.value)} placeholder="https://steamcommunity.com/id/…" maxLength={200} autoCapitalize="none" autoComplete="off" spellCheck={false} aria-describedby="steam-h" required />
          <p className="muted small" id="steam-h">{t("steam_hint")}</p>
        </div>
        <div><button className="btn main" disabled={pending}>{t(pending && !games ? "add_fetching" : "steam_find")}</button></div>
      </form>
      {error && <p className="note bad" role="alert">{t(error)}</p>}
      {added !== null && <p className="note good" role="status">{t("imp_added", { n: added })} <Link href={`/${username}`}>{t("nav_profile")}</Link></p>}
      {games && (
        <div className="stack">
          <ul className="games">
            {games.map((g) => (
              <li key={g.appid}>
                <label className="check">
                  <input type="checkbox" checked={picked.has(g.appid)} disabled={g.owned} onChange={() => toggle(g.appid)} />
                  <ProductImage src={g.image_url} shop="Steam" />
                  <span>{g.name}<span className="muted small">{g.owned ? t("imp_owned") : g.price !== null && g.currency ? money(g.price, g.currency, lang) : t("no_price")}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <ListSelect lists={lists} value={listId} onChange={setListId} label={t("list_label")} />
          <div><button className="btn main" disabled={pending || !picked.size} onClick={save}>{t(pending ? "imp_working" : "imp_add_n", { n: picked.size })}</button></div>
        </div>
      )}
    </div>
  );
}

/** Excel'in Türkçe kaydettiği dosyalar UTF-8 olmayabilir. */
async function readFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
}

export function FileImport({ lists, username }: Props) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [results, setResults] = useState<RowResult[]>([]);
  const [listId, setListId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);

  const pick = async (file: File) => {
    setResults([]);
    const read = file.size > 2_000_000 ? null : readImport(await readFile(file));
    setFailed(!read?.rows.length);
    setRows(read?.rows.length ? read.rows : null);
    setSkipped(read?.skipped ?? 0);
  };
  // Bilgiler mağazadan tek tek okunur; hak dolunca kalan satırlar bekler ve aynı düğmeyle sürdürülür.
  const run = async () => {
    if (!rows) return;
    setRunning(true);
    const done: RowResult[] = results.filter((r) => r !== "limit");
    for (const r of rows.slice(done.length)) {
      const result = await importLink({ ...r, listId }).catch((): RowResult => "failed");
      done.push(result);
      setResults([...done]);
      if (result === "limit") break;
    }
    setRunning(false);
  };
  const count = (r: RowResult) => results.filter((x) => x === r).length;
  const limited = results.at(-1) === "limit";
  const finished = results.length - count("limit");

  return (
    <div className="stack">
      <p className="muted">{t("csv_text")}</p>
      <div>
        <button type="button" className="btn" disabled={running} onClick={() => input.current?.click()}>{t("csv_pick")}</button>
        <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden aria-label={t("csv_pick")}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pick(f).catch(() => setFailed(true)); }} />
      </div>
      {failed && <p className="note bad" role="alert">{t("err_csv")}</p>}
      {rows && (
        <>
          <p>{t("csv_found", { n: rows.length })} {skipped > 0 && t("csv_skipped", { n: skipped })}</p>
          {!results.length && !running && <ListSelect lists={lists} value={listId} onChange={setListId} label={t("list_label")} />}
          {(running || results.length > 0) && (
            <div className="stack" role="status">
              <progress max={rows.length} value={finished} aria-label={t("imp_working")} />
              <p>{t("csv_progress", { done: finished, n: rows.length })}</p>
              <ul className="small muted">
                <li>{t("imp_added", { n: count("added") + count("no_price") })}</li>
                {count("no_price") > 0 && <li>{t("csv_no_price", { n: count("no_price") })}</li>}
                {count("duplicate") > 0 && <li>{t("csv_duplicate", { n: count("duplicate") })}</li>}
                {count("failed") > 0 && <li>{t("csv_failed", { n: count("failed") })}</li>}
              </ul>
            </div>
          )}
          {limited && <p className="note">{t("csv_limit")}</p>}
          <div className="row">
            {finished < rows.length && <button type="button" className="btn main" disabled={running} onClick={run}>{t(running ? "imp_working" : results.length ? "csv_resume" : "imp_add_n", { n: rows.length })}</button>}
            {finished > 0 && !running && <Link className="btn" href={`/${username}`}>{t("nav_profile")}</Link>}
          </div>
        </>
      )}
    </div>
  );
}
