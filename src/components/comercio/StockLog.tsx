import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCats, type Ctx } from "@/lib/comercio-dados";
import { ALL_MOVES, catTree, full, labelOf, qtyText } from "@/lib/comercio";
import { closeCount, openCount } from "@/lib/actions/comercio";
import { allRows } from "@/lib/estudio-dados";
import { period } from "@/lib/period";
import { dateTime } from "@/lib/format";
import { Act, Choice, Text } from "@/components/advocacia/bits";
import { Hidden } from "@/components/clinica/bits";
import Count from "./Count";
import { Dates, Exports, Head, New, PAGE, Pages, Table, UnitSelect, offset, one, type Sp } from "./bits";

type Var = { label: string; sku: string; barcode: string | null; shop_products: { name: string; unit: string } };
export async function Moves({ c, sp }: { c: Ctx; sp: Sp }) {
  const path = `${c.l}/movimentacoes`, p = period(sp), k = one(sp.k); let q = c.supabase.from("shop_moves").select("id, kind, qty, balance, note, by_name, created_at, unit_id, shop_variants(label, sku, barcode, shop_products(name, unit))", { count: "exact" }).eq("system_id", c.s.id).gte("created_at", p.startIso).lt("created_at", p.endIso).order("created_at", { ascending: false }).range(offset(sp), offset(sp) + PAGE - 1); if (k) q = q.eq("kind", k);
  const { data, count } = await q;
  return <div className="space-y-4"><Head text="Tudo que entrou e saiu, com quem fez e o saldo na hora."><Link href={`${c.l}/estoque?t=mexer`} className="btn">+ Movimentar</Link><Exports l={c.l} what="movimentacoes" sp={{ ...sp, de: p.de, ate: p.ate }} /></Head><Dates de={p.de} ate={p.ate} sp={sp} path={path}><Choice name="k" label="Tipo" list={ALL_MOVES} value={k} empty="Todos" /></Dates><Table head={["Produto", "Quando", "Tipo", "Quantidade", "Saldo", "Observação", "Quem"]} empty="Nenhuma movimentação no período." rows={(data ?? []).map((m) => { const v = m.shop_variants as unknown as Var; return { key: m.id, cells: [full({ name: v.shop_products.name, label: v.label }), dateTime(m.created_at), labelOf(ALL_MOVES, m.kind), <b key="q" className={m.qty < 0 ? "text-red-500" : "text-green-600"}>{m.qty > 0 ? "+" : ""}{qtyText(m.qty, v.shop_products.unit)}</b>, qtyText(m.balance), [m.note, c.allUnits.length > 1 && c.allUnits.find((u) => u.id === m.unit_id)?.name].filter(Boolean).join(" · "), m.by_name] }; })} /><Pages path={path} sp={sp} count={count ?? 0} /></div>;
}
export async function Counts({ c }: { c: Ctx }) {
  const back = `${c.l}/inventario`, [cats, { data }] = await Promise.all([loadCats(c), c.supabase.from("shop_counts").select("id, title, status, unit_id, by_name, closed_by, created_at, closed_at").eq("system_id", c.s.id).order("created_at", { ascending: false }).limit(50)]), st: Record<string, [string, string]> = { aberta: ["Aberta", "bg-amber-100 text-amber-700"], fechada: ["Fechada", "bg-green-100 text-green-700"], cancelada: ["Cancelada", "bg-slate-100 text-slate-600"] };
  return <div className="space-y-4"><Head text="Conte a loja toda ou uma categoria por vez. Ao fechar, o sistema acerta as diferenças e guarda o histórico. Dá para vender durante a contagem." /><New title="+ Nova contagem" open={!data?.length}><form action={openCount} className="grid items-end gap-3 sm:grid-cols-4"><Hidden v={{ system_id: c.s.id, back }} /><Text name="title" label="Nome" placeholder="Contagem de janeiro" max={80} /><Choice name="category_id" label="O que contar" list={catTree(cats)} empty="A loja toda" /><UnitSelect c={c} /><button className="btn">Começar</button></form></New><Table head={["Contagem", "Loja", "Situação", "Aberta por", "Fechada por"]} empty="Nenhuma contagem feita." rows={(data ?? []).map((x) => ({ key: x.id, href: `${back}/${x.id}`, cells: [x.title, c.allUnits.find((u) => u.id === x.unit_id)?.name, <span key="s" className={`badge ${st[x.status][1]}`}>{st[x.status][0]}</span>, `${x.by_name}, ${dateTime(x.created_at)}`, x.closed_at ? `${x.closed_by}, ${dateTime(x.closed_at)}` : ""] }))} /></div>;
}
export async function CountPage({ c, id }: { c: Ctx; id: string }) {
  const back = `${c.l}/inventario`, { data: k } = await c.supabase.from("shop_counts").select("id, title, status, unit_id").eq("system_id", c.s.id).eq("id", id).maybeSingle(); if (!k) notFound();
  const items = await allRows<{ variant_id: string; expected: number; counted: number | null; shop_variants: Var }>((a, b) => c.supabase.from("shop_count_items").select("variant_id, expected, counted, shop_variants(label, sku, barcode, shop_products(name, unit))").eq("count_id", id).order("variant_id").range(a, b)), open = k.status === "aberta", v = { system_id: c.s.id, id, back };
  const rows = items.map((i) => ({ v: i.variant_id, name: full({ name: i.shop_variants.shop_products.name, label: i.shop_variants.label }), code: i.shop_variants.barcode ?? "", sku: i.shop_variants.sku, expected: Number(i.expected), counted: i.counted === null ? null : Number(i.counted) })).sort((a, b) => a.name.localeCompare(b.name));
  return <div className="space-y-4"><Link href={back} className="text-sm brand-text">← Inventário</Link><Head text={`${k.title} · ${c.allUnits.find((u) => u.id === k.unit_id)?.name}. ${open ? "O que não for contado fica como está." : "Contagem encerrada."}`}>{open && <><Act action={closeCount} v={{ ...v, apply: 1 }} sure="Fechar a contagem e acertar o estoque?" className="btn">Fechar e acertar estoque</Act><Act action={closeCount} v={v} sure="Cancelar a contagem sem mudar o estoque?" className="btn-outline">Cancelar</Act></>}</Head><Count id={id} rows={rows} open={open} /></div>;
}
