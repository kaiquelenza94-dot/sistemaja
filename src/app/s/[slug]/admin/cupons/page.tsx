import Link from "next/link";
import { foodAccess } from "@/lib/restaurante-dados";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { deleteCoupon, saveCoupon, saveLoyalty } from "@/lib/actions/restaurante";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "@/components/food/bits";

type Coupon = { id: string; code: string; kind: string; value: number; min_order_cents: number; max_uses: number | null; used: number; once_per_customer: boolean; first_order: boolean; ends_on: string | null; active: boolean };
const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Cupons({ params, searchParams }: PageProps<"/s/[slug]/admin/cupons">) {
  const sp = await searchParams;
  const { s, supabase, root, cfg } = await foodAccess((await params).slug, "admin");
  const f = { system_id: s.id, back: `${root}/cupons` };
  const [{ data }, { data: best }] = await Promise.all([
    supabase.from("food_coupons").select("*").eq("system_id", s.id).order("created_at", { ascending: false }),
    supabase.from("food_customers").select("id, name, stamps, rewards").eq("system_id", s.id).or("stamps.gt.0,rewards.gt.0").order("rewards", { ascending: false }).order("stamps", { ascending: false }).limit(10),
  ]);
  const list = (data ?? []) as Coupon[], today = todayBR(), off = (c: Coupon) => (c.kind === "percent" ? `${c.value}% de desconto` : c.kind === "valor" ? `${brl(c.value)} de desconto` : "Entrega grátis");
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <form action={saveCoupon} className="card grid grid-cols-2 gap-3 sm:grid-cols-4"><Hidden f={f} /><h2 className="col-span-2 font-bold sm:col-span-4">Novo cupom</h2><Fields /><button className="btn col-span-2 sm:col-span-4">Criar cupom</button></form>
      {!list.length && <Empty>Nenhum cupom ainda. Um bom começo: PRIMEIRA com 10% só no primeiro pedido.</Empty>}
      <div className="space-y-2">{list.map((c) => { const dead = !c.active || (c.ends_on && c.ends_on < today) || (c.max_uses && c.used >= c.max_uses); return <details key={c.id} className={`card p-4 ${dead ? "opacity-60" : ""}`}><summary className="flex cursor-pointer flex-wrap items-center gap-3"><b className="font-mono text-lg">{c.code}</b><span className="flex-1 text-sm">{off(c)}{c.min_order_cents ? ` a partir de ${brl(c.min_order_cents)}` : ""}{c.first_order ? " · só no primeiro pedido" : c.once_per_customer ? " · 1 por cliente" : ""}{c.ends_on ? ` · até ${br(c.ends_on)}` : ""}</span><span className="badge bg-slate-100 text-slate-600">{c.used}{c.max_uses ? `/${c.max_uses}` : ""} usos</span>{dead && <span className="badge bg-red-100 text-red-700">parado</span>}</summary>
        <form action={saveCoupon} className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4"><Hidden f={{ ...f, id: c.id }} /><Fields c={c} /><button className="btn-outline col-span-2 sm:col-span-4">Salvar cupom</button></form><form action={deleteCoupon} className="mt-2 text-right"><Hidden f={{ ...f, id: c.id }} /><ConfirmButton message={`Apagar ${c.code}?`}>Apagar cupom</ConfirmButton></form></details>; })}</div>
      <form action={saveLoyalty} className="card grid gap-3 sm:grid-cols-3"><Hidden f={f} /><h2 className="font-bold sm:col-span-3">Programa de fidelidade</h2><p className="text-sm text-slate-500 sm:col-span-3">Cada pedido concluído vale 1 selo. Completou a cartela, o cliente ganha um desconto para usar quando quiser, pelo site ou no caixa.</p>
        <div><label className="label" htmlFor="le">Selos para ganhar</label><input id="le" name="loyalty_every" type="number" min={2} max={50} defaultValue={cfg.loyalty_every} className="input" /></div><div><label className="label" htmlFor="lm">Pedido mínimo por selo (R$)</label><input id="lm" name="loyalty_min" inputMode="decimal" defaultValue={money(cfg.loyalty_min_cents)} className="input" /></div><div><label className="label" htmlFor="lr">Prêmio em desconto (R$)</label><input id="lr" name="loyalty_reward" inputMode="decimal" defaultValue={money(cfg.loyalty_reward_cents)} className="input" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="loyalty_on" defaultChecked={cfg.loyalty_on} /> Fidelidade ligada</label><button className="btn sm:col-span-2">Salvar fidelidade</button></form>
      {!!best?.length && <div className="card"><h2 className="mb-2 font-bold">Quem está mais perto do prêmio</h2>{best.map((k) => <Link key={k.id} href={`${root}/clientes/${k.id}`} className="flex justify-between border-t border-slate-100 py-2 text-sm"><span>{k.name}</span><span>{k.rewards > 0 && <b className="brand-text">{k.rewards} {k.rewards === 1 ? "prêmio" : "prêmios"} · </b>}{k.stamps}/{cfg.loyalty_every} selos</span></Link>)}</div>}
    </div>
  );
}
function Fields({ c }: { c?: Coupon }) {
  return <>
    <div><label className="label">Código</label><input name="code" required minLength={2} maxLength={20} defaultValue={c?.code} placeholder="PIZZA10" className="input uppercase" /></div>
    <div><label className="label">Tipo</label><select name="kind" defaultValue={c?.kind ?? "percent"} className="input"><option value="percent">Porcentagem</option><option value="valor">Valor em R$</option><option value="frete">Entrega grátis</option></select></div>
    <div><label className="label">Desconto (% ou R$)</label><input name="value" inputMode="decimal" defaultValue={c ? (c.kind === "valor" ? money(c.value) : c.value) : "10"} className="input" /></div>
    <div><label className="label">Pedido mínimo (R$)</label><input name="min_order" inputMode="decimal" defaultValue={c?.min_order_cents ? money(c.min_order_cents) : ""} placeholder="sem mínimo" className="input" /></div>
    <div><label className="label">Limite de usos</label><input name="max_uses" type="number" min={1} defaultValue={c?.max_uses ?? ""} placeholder="sem limite" className="input" /></div>
    <div><label className="label">Vale até</label><input name="ends_on" type="date" defaultValue={c?.ends_on ?? ""} className="input" /></div>
    <div className="space-y-1 self-end pb-1 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="once" defaultChecked={c?.once_per_customer ?? true} /> 1 por cliente</label><label className="flex items-center gap-2"><input type="checkbox" name="first" defaultChecked={c?.first_order} /> Só 1º pedido</label></div>
    <div><label className="label">Situação</label><select name="active" defaultValue={c && !c.active ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Pausado</option></select></div>
  </>;
}
