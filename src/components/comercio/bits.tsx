import Link from "next/link";
import type { Ctx } from "@/lib/comercio-dados";
import { pickUnit } from "@/lib/actions/comercio";
import { Empty, Field, Hidden } from "@/components/clinica/bits";
import { br } from "@/lib/estudio";
import { todayBR } from "@/lib/format";

export type Sp = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
export const PAGE = 50;
export const Badge = ({ t }: { t: [string, string] | undefined }) => (t ? <span className={`badge ${t[1]}`}>{t[0]}</span> : null);
/** Endereço da tela com os filtros atuais, trocando só o que foi pedido. */
export const link = (path: string, sp: Sp, set: Record<string, string | number | null>) => {
  const q = new URLSearchParams(); for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && !["ok", "erro"].includes(k)) q.set(k, v);
  for (const [k, v] of Object.entries(set)) if (v === null || v === "") q.delete(k); else q.set(k, String(v));
  const s = q.toString(); return s ? `${path}?${s}` : path;
};
export const Head = ({ text, children }: { text: string; children?: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-64 text-sm text-slate-500">{text}</p>{children && <div className="flex flex-wrap gap-2">{children}</div>}</div>;
export const Chips = ({ items, on, href }: { items: [string, string][]; on: string; href: (k: string) => string }) => <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtros">{items.map(([k, l]) => <Link key={k} href={href(k)} aria-current={k === on ? "page" : undefined} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${k === on ? "brand-grad text-white" : "border border-slate-200 hover:bg-slate-50"}`}>{l}</Link>)}</nav>;
export const Search = ({ sp, placeholder, keep = [], children }: { sp: Sp; placeholder: string; keep?: string[]; children?: React.ReactNode }) => <form className="flex flex-wrap gap-2"><Hidden v={Object.fromEntries(keep.filter((k) => one(sp[k])).map((k) => [k, one(sp[k])]))} /><input name="q" defaultValue={one(sp.q)} placeholder={placeholder} aria-label={placeholder} className="input min-w-44 flex-1" />{children}<button className="btn-outline">Buscar</button></form>;
export const Pages = ({ path, sp, count, size = PAGE }: { path: string; sp: Sp; count: number; size?: number }) => {
  const p = Math.max(1, Number(one(sp.pg)) || 1), last = Math.max(1, Math.ceil(count / size));
  return last > 1 ? <div className="flex items-center justify-center gap-3 text-sm">{p > 1 && <Link className="btn-outline" href={link(path, sp, { pg: p - 1 })}>Anterior</Link>}<span className="text-slate-500">Página {p} de {last}</span>{p < last && <Link className="btn-outline" href={link(path, sp, { pg: p + 1 })}>Próxima</Link>}</div> : null;
};
export const offset = (sp: Sp, size = PAGE) => (Math.max(1, Number(one(sp.pg)) || 1) - 1) * size;
/** Escolha da loja. Só aparece para quem tem mais de uma. */
export const UnitPicker = ({ c, back }: { c: Ctx; back: string }) => (c.units.length > 1 ? <form action={pickUnit} className="flex items-center gap-2"><Hidden v={{ system_id: c.s.id, back }} /><select name="unit_id" aria-label="Loja" defaultValue={c.unit.id} className="input w-auto py-2">{c.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select><button className="btn-outline px-3 py-2">Trocar</button></form> : null);
export const UnitSelect = ({ c, name = "unit_id", label = "Loja", value, empty }: { c: Ctx; name?: string; label?: string; value?: string | null; empty?: string }) => c.units.length > 1 || empty === undefined ? (c.units.length > 1 ? <Field label={label}><select name={name} defaultValue={value ?? (empty === undefined ? c.unit.id : "")} className="input">{empty !== undefined && <option value="">{empty}</option>}{c.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field> : <input type="hidden" name={name} value={c.unit?.id ?? ""} />) : null;
/** Filtro de período, mantendo os outros filtros da tela. */
export const Dates = ({ de, ate, sp, children, path }: { de: string; ate: string; sp: Sp; children?: React.ReactNode; path: string }) => { const t = todayBR(); return <form className="card flex flex-wrap items-end gap-2 p-4"><Hidden v={Object.fromEntries(Object.entries(sp).filter(([k, v]) => typeof v === "string" && ["t", "f"].includes(k)).map(([k, v]) => [k, v as string]))} /><Field label="De"><input type="date" name="de" defaultValue={de} className="input" /></Field><Field label="Até"><input type="date" name="ate" defaultValue={ate} className="input" /></Field>{children}<button className="btn">Filtrar</button>{([["Hoje", t, t], ["Este mês", `${t.slice(0, 7)}-01`, t], ["Este ano", `${t.slice(0, 4)}-01-01`, t]] as const).map(([l, x, y]) => <Link key={l} href={link(path, sp, { de: x, ate: y, pg: null })} className="btn-outline">{l}</Link>)}</form>; };
/** Tabela que vira cartões empilhados no celular. */
export function Table({ head, rows, empty = "Nada por aqui ainda.", foot }: { head: string[]; rows: { key: string; cells: React.ReactNode[]; href?: string }[]; empty?: string; foot?: React.ReactNode[] }) {
  if (!rows.length) return <div className="card p-0"><Empty>{empty}</Empty></div>;
  return (
    <div className="card overflow-hidden p-0"><table className="w-full text-sm"><thead className="hidden border-b border-slate-200 text-left text-xs text-slate-500 md:table-header-group"><tr>{head.map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.key} className="block border-b border-slate-100 px-4 py-3 last:border-0 md:table-row md:p-0">{r.cells.map((x, i) => <td key={i} className={`flex items-center justify-between gap-3 py-1 md:table-cell md:px-4 md:py-3 ${i === 0 ? "font-semibold text-slate-900" : ""}`}>{i > 0 && head[i] && <span className="text-xs text-slate-500 md:hidden">{head[i]}</span>}<span className={`${i === 0 ? "" : "text-right md:text-left"} min-w-0`}>{i === 0 && r.href ? <Link href={r.href} className="brand-text hover:underline">{x}</Link> : x}</span></td>)}</tr>)}</tbody>
      {foot && <tfoot className="border-t border-slate-200 font-bold"><tr className="block px-4 py-3 md:table-row md:p-0">{foot.map((x, i) => <td key={i} className={`py-1 md:table-cell md:px-4 md:py-3 ${x ? "flex justify-between" : "hidden"}`}>{i > 0 && x ? <span className="text-xs text-slate-500 md:hidden">{head[i]}</span> : null}{x}</td>)}</tr></tfoot>}</table></div>
  );
}
/** Barra de progresso de meta ou de participação. */
export const Bar = ({ pct, tone }: { pct: number; tone?: "ok" | "bad" }) => <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${tone === "ok" ? "bg-green-500" : tone === "bad" ? "bg-red-500" : "brand-bg"}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
export const TopList = ({ title, items, empty = "Sem vendas no período." }: { title: string; items: { name: string; value: number; text: string; href?: string }[]; empty?: string }) => { const max = Math.max(...items.map((i) => i.value), 1); return <section className="card"><h2 className="font-bold">{title}</h2>{items.length ? <ol className="mt-4 space-y-3 text-sm">{items.map((i, n) => <li key={n}><div className="mb-1 flex justify-between gap-3"><span className="truncate">{i.href ? <Link href={i.href} className="hover:underline">{i.name}</Link> : i.name}</span><b className="whitespace-nowrap">{i.text}</b></div><Bar pct={(i.value / max) * 100} /></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">{empty}</p>}</section>; };
export const New = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => <details className="card" open={open}><summary className="cursor-pointer font-bold">{title}</summary><div className="mt-4">{children}</div></details>;
/** Baixa a lista em planilha (abre no Excel) ou imprime em PDF. */
export const Exports = ({ l, what, sp, pdf }: { l: string; what: string; sp?: Sp; pdf?: string }) => <><a href={link(`${l}/exportar`, sp ?? {}, { o: what, pg: null })} className="btn-outline" download>Planilha</a>{pdf && <a href={pdf} target="_blank" className="btn-outline">PDF ou imprimir</a>}</>;
export const day = (d: string | null | undefined) => (d ? br(d.length > 10 ? new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : d) : "");
export const Money = ({ name, label, value, required, className, placeholder = "0,00" }: { name: string; label: string; value?: number | null; required?: boolean; className?: string; placeholder?: string }) => <Field label={label} className={className}><input name={name} inputMode="decimal" required={required} defaultValue={value ? (value / 100).toFixed(2).replace(".", ",") : ""} placeholder={placeholder} className="input" /></Field>;
