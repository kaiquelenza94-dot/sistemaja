"use client";
import { useState } from "react";
import { ensureCategories, importProducts, type ProductInput } from "@/lib/actions/comercio";
import { brl, parseMoney } from "@/lib/format";
import { UNITS } from "@/lib/comercio";

const COLS: [string, string, RegExp][] = [["name", "Nome", /^(nome|produto|descri[cç][aã]o do produto)/], ["label", "Variação", /^(varia|tamanho|grade)/], ["price", "Preço", /^(pre[cç]o( de venda)?$|valor( de venda)?$|venda)/], ["cost", "Custo", /custo|compra/], ["qty", "Estoque", /^(estoque$|quant|qtd|saldo)/], ["min", "Estoque mínimo", /m[ií]nimo/], ["barcode", "Código de barras", /barra|ean|gtin/], ["sku", "Código interno", /^(c[oó]digo|sku|refer)/], ["category", "Categoria", /categ|grupo|departamento/], ["brand", "Marca", /marca/], ["unit", "Unidade", /unid/], ["ncm", "NCM", /ncm/]];
/** Lê CSV com ; ou , e campos entre aspas, ou colunas coladas do Excel (tabulação). */
export function parseCsv(text: string) {
  const t = text.replace(/^\uFEFF/, ""), first = t.split("\n")[0] ?? "", sep = first.includes("\t") ? "\t" : first.split(";").length >= first.split(",").length ? ";" : ",", rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell.trim()); cell = ""; } else if (c === "\n") { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c; }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); return rows;
}
// "1.234,56" e "1234.56" viram centavos.
const cents = (v: string) => { const t = v.replace(/[^\d,.-]/g, ""); return /^\d+\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : parseMoney(t); }, num = (v: string) => Number(v.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")) || 0;

/** Importa a planilha em partes. Linhas com o mesmo nome viram variações do mesmo produto. */
export default function Import({ systemId, unitId, href }: { systemId: string; unitId: string; href: string }) {
  const [rows, setRows] = useState<string[][]>([]), [map, setMap] = useState<Record<string, number>>({}), [msg, setMsg] = useState(""), [errs, setErrs] = useState<string[]>([]), [busy, setBusy] = useState(false), [fin, setFin] = useState(false);
  function load(text: string) {
    const r = parseCsv(text); setErrs([]); setFin(false);
    if (r.length < 2) { setMsg("A planilha precisa ter a linha dos títulos e pelo menos um produto."); setRows([]); return; }
    const head = r[0].map((h) => h.toLowerCase().trim()), m: Record<string, number> = {}; for (const [k, , re] of COLS) { const i = head.findIndex((h, x) => re.test(h) && !Object.values(m).includes(x)); if (i >= 0) m[k] = i; }
    setRows(r); setMap(m); setMsg(m.name === undefined ? "Não achei a coluna do nome. Escolha abaixo." : "");
  }
  const body = rows.slice(1), at = (r: string[], k: string) => (map[k] === undefined || map[k] < 0 ? "" : r[map[k]] ?? "");
  async function run() {
    setBusy(true); setErrs([]); const cats = await ensureCategories(systemId, body.map((r) => at(r, "category"))), by = new Map<string, ProductInput>(), skip: string[] = [];
    for (const [i, r] of body.entries()) {
      const name = at(r, "name").slice(0, 160); if (!name) { skip.push(`Linha ${i + 2}: sem nome.`); continue; }
      const u = at(r, "unit").toLowerCase(), key = name.toLowerCase(), v = { label: at(r, "label"), attrs: {}, barcode: at(r, "barcode").replace(/\D/g, "") || undefined, price: cents(at(r, "price")), cost: cents(at(r, "cost")), qty: Math.max(0, num(at(r, "qty"))), min: num(at(r, "min")), active: true }, old = by.get(key);
      if (old) { if (!v.label || old.variants.some((x) => x.label === v.label)) skip.push(`Linha ${i + 2}: ${name} repetido sem variação diferente.`); else old.variants.push(v); } else by.set(key, { name, sku: at(r, "sku").slice(0, 40), category_id: cats[at(r, "category").trim().slice(0, 60).toLowerCase()] ?? null, brand: at(r, "brand"), unit: UNITS.find(([k, l]) => k === u || l.toLowerCase() === u)?.[0] ?? "un", ncm: at(r, "ncm").replace(/\D/g, ""), extra: {}, track: "nenhum", stock_on: true, on_site: true, active: true, unit_id: unitId, variants: [v] });
    }
    const all = [...by.values()]; let ok = 0; const bad = [...skip];
    for (let i = 0; i < all.length; i += 50) { setMsg(`Importando ${Math.min(i + 50, all.length)} de ${all.length}...`); try { const r = await importProducts(systemId, all.slice(i, i + 50)); ok += r.ok; bad.push(...r.errors); } catch { bad.push(`Produtos ${i + 1} a ${Math.min(i + 50, all.length)}: a internet caiu. Confira a lista antes de tentar de novo.`); } }
    setBusy(false); setFin(true); setErrs(bad); setMsg(`${ok} ${ok === 1 ? "produto importado" : "produtos importados"}.${bad.length ? ` ${bad.length} ${bad.length === 1 ? "linha ficou" : "linhas ficaram"} de fora.` : ""}`);
  }
  return (
    <div className="space-y-4"><div className="card space-y-3"><h2 className="font-bold">1. Escolha a planilha</h2><p className="text-sm text-slate-500">No Excel ou Google Planilhas, salve como CSV e envie aqui, ou copie as células e cole no quadro. A primeira linha precisa ter os títulos das colunas.</p><div className="flex flex-wrap gap-2"><label className="btn cursor-pointer">Enviar CSV<input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (/\.xlsx?$/i.test(f.name)) { setMsg("Salve a planilha como CSV antes de enviar."); return; } const b = await f.arrayBuffer(); let t: string; try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { t = new TextDecoder("windows-1252").decode(b); } load(t); }} /></label><a download="modelo-produtos.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFFNome;Variação;Preço;Custo;Estoque;Estoque mínimo;Código de barras;Código interno;Categoria;Marca;Unidade\nCamiseta básica;P / Preta;49,90;20,00;10;2;;;Camisetas;;un\nCamiseta básica;M / Preta;49,90;20,00;12;2;;;Camisetas;;un")}`} className="btn-outline">Baixar modelo</a></div><textarea rows={3} aria-label="Colar da planilha" placeholder="Ou cole aqui as linhas copiadas da planilha" onChange={(e) => { if (e.target.value.trim()) load(e.target.value); }} className="input" /></div>
      {msg && <p role="status" className="card py-3 text-sm font-medium">{msg}</p>}{errs.length > 0 && <ul className="card max-h-60 space-y-1 overflow-y-auto text-sm text-red-500">{errs.slice(0, 200).map((e, i) => <li key={i}>{e}</li>)}</ul>}{fin && <a href={href} className="btn">Ver produtos</a>}
      {rows.length > 1 && !fin && <div className="card space-y-4"><h2 className="font-bold">2. Confira as colunas</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{COLS.map(([k, l]) => <label key={k}><span className="label">{l}</span><select value={map[k] ?? -1} onChange={(e) => setMap({ ...map, [k]: Number(e.target.value) })} className="input"><option value={-1}>Não tem</option>{rows[0].map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}</select></label>)}</div><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500">{["Nome", "Variação", "Preço", "Estoque", "Categoria"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{body.slice(0, 5).map((r, i) => <tr key={i} className="border-t border-slate-100"><td className="p-2 font-semibold">{at(r, "name")}</td><td className="p-2">{at(r, "label")}</td><td className="p-2">{brl(cents(at(r, "price")))}</td><td className="p-2">{at(r, "qty")}</td><td className="p-2">{at(r, "category")}</td></tr>)}</tbody></table></div><button type="button" disabled={busy || (map.name ?? -1) < 0 || (map.price ?? -1) < 0} onClick={() => void run()} className="btn">{busy ? "Importando..." : `Importar ${body.length} ${body.length === 1 ? "linha" : "linhas"}`}</button></div>}</div>
  );
}
