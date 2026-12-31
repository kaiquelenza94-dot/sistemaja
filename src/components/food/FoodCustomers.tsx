import Link from "next/link";
import { notFound } from "next/navigation";
import { foodAccess, one, type SP } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { diffDays } from "@/lib/estudio";
import { TZ, brl, dateTime, todayBR } from "@/lib/format";
import { CHANNEL, type Address } from "@/lib/restaurante";
import { adjustLoyalty, saveCustomer } from "@/lib/actions/restaurante";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import { Empty, Hidden, Stat, StatusBadge } from "./bits";

type C = { id: string; name: string; phone: string | null; birthday: string | null; stamps: number; rewards: number; orders_count: number; spent_cents: number; last_order_at: string | null };
const ago = (iso: string | null) => (iso ? diffDays(todayBR(), new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ })) : null);

export async function FoodCustomers({ slug, sp }: { slug: string; sp: SP }) {
  const { s, supabase, root } = await foodAccess(slug, "admin");
  const list0 = await allRows<C>((a, b) => supabase.from("food_customers").select("id, name, phone, birthday, stamps, rewards, orders_count, spent_cents, last_order_at").eq("system_id", s.id).order("last_order_at", { ascending: false, nullsFirst: false }).order("id").range(a, b));
  const q = one(sp.q).trim().toLowerCase(), digits = q.replace(/\D/g, ""), fl = one(sp.f), month = todayBR().slice(5, 7);
  const list = list0.filter((c) => (!q || c.name.toLowerCase().includes(q) || (digits.length > 3 && c.phone?.includes(digits))) && (fl === "sumidos" ? (ago(c.last_order_at) ?? 0) >= 30 : fl === "aniversario" ? c.birthday?.slice(5, 7) === month : fl === "premio" ? c.rewards > 0 : true));
  if (fl === "melhores") list.sort((a, b) => b.spent_cents - a.spent_cents);
  const msg = (c: C) => { const n = c.name.split(" ")[0]; return fl === "sumidos" ? `Oi, ${n}! Sentimos sua falta aqui na ${s.name} 😊 Que tal pedir hoje?` : fl === "aniversario" ? `Feliz aniversário, ${n}! 🎉 A equipe da ${s.name} deseja um dia incrível.` : c.rewards ? `Oi, ${n}! Você tem um prêmio esperando na ${s.name} 🎁 É só pedir e usar.` : `Oi, ${n}! Aqui é da ${s.name}. `; };
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap gap-2">{[["", "Todos"], ["melhores", "Quem mais compra"], ["sumidos", "Sumidos há 30+ dias"], ["aniversario", "Aniversariantes do mês"], ["premio", "Com prêmio"]].map(([k, l]) => <Link key={k} href={`?f=${k}`} className={fl === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}</div>
      <form className="flex gap-2"><input type="hidden" name="f" value={fl} /><input name="q" defaultValue={one(sp.q)} placeholder="Buscar por nome ou WhatsApp" aria-label="Buscar cliente" className="input" /><button className="btn-outline">Buscar</button></form>
      <details className="card" open={sp.novo === "1"}><summary className="cursor-pointer font-bold">+ Novo cliente</summary><form action={saveCustomer} className="mt-4 grid gap-3 sm:grid-cols-4 sm:items-end"><Hidden f={{ system_id: s.id, back: `${root}/clientes`, list: `${root}/clientes` }} /><div className="sm:col-span-2"><label className="label" htmlFor="n">Nome</label><input id="n" name="name" required className="input" /></div><div><label className="label" htmlFor="w">WhatsApp</label><input id="w" name="phone" inputMode="tel" placeholder="(11) 90000-0000" className="input" /></div><button className="btn">Cadastrar</button></form></details>
      {!list.length ? <Empty>{q || fl ? "Nenhum cliente encontrado." : "Os clientes entram aqui sozinhos no primeiro pedido com WhatsApp."}</Empty> : <div className="card divide-y divide-slate-100 p-0">{list.slice(0, 300).map((c) => { const d = ago(c.last_order_at); return <div key={c.id} className="flex items-center gap-3 p-3"><Link href={`${root}/clientes/${c.id}`} className="min-w-0 flex-1"><p className="truncate font-semibold">{c.name} {c.rewards > 0 && "🎁"}</p><p className="text-xs text-slate-500">{c.phone ?? "sem telefone"} · {c.orders_count} pedidos · {brl(c.spent_cents)}{d !== null ? ` · último ${d === 0 ? "hoje" : `há ${d} dias`}` : ""}</p></Link><WhatsAppButton href={waLink(c.phone, msg(c))} compact /></div>; })}</div>}
      {list.length > 300 && <p className="text-xs text-slate-500">Mostrando 300 de {list.length}. Use a busca.</p>}
    </div>
  );
}

export async function FoodCustomer({ slug, id, sp }: { slug: string; id: string; sp: SP }) {
  const { s, supabase, root, cfg } = await foodAccess(slug, "admin");
  const [{ data: c }, { data: orders }, { data: zones }, { data: items }] = await Promise.all([
    supabase.from("food_customers").select("*").eq("system_id", s.id).eq("id", id).maybeSingle(),
    supabase.from("food_orders").select("id, number, status, channel, total_cents, created_at").eq("system_id", s.id).eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("food_zones").select("id, name").eq("system_id", s.id).order("name"),
    supabase.from("food_order_items").select("name, qty, food_orders!inner(customer_id, status)").eq("system_id", s.id).eq("food_orders.customer_id", id).neq("food_orders.status", "canceled").limit(1000),
  ]);
  if (!c) notFound();
  const a = (c.address ?? {}) as Address, f = { system_id: s.id, id, back: `${root}/clientes/${id}` }, fav = new Map<string, number>();
  for (const i of items ?? []) fav.set(i.name, (fav.get(i.name) ?? 0) + Number(i.qty));
  const top = [...fav].sort((x, y) => y[1] - x[1]).slice(0, 5);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Link href={`${root}/clientes`} className="text-sm text-slate-500 hover:underline">← Clientes</Link>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-2xl font-bold">{c.name}</h2><WhatsAppButton href={waLink(c.phone, `Oi, ${c.name.split(" ")[0]}! Aqui é da ${s.name}. `)} label="Chamar no WhatsApp" /></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat l="Pedidos" v={String(c.orders_count)} /><Stat l="Já gastou" v={brl(c.spent_cents)} /><Stat l="Gasto médio" v={brl(c.orders_count ? Math.round(c.spent_cents / c.orders_count) : 0)} /><Stat l="Fidelidade" v={`${c.stamps}/${cfg.loyalty_every}`} h={c.rewards ? `${c.rewards} prêmio para usar` : "selos na cartela"} /></div>
      <div className="grid gap-5 lg:grid-cols-2">
        <form action={saveCustomer} className="card grid grid-cols-2 gap-3"><Hidden f={f} /><h3 className="col-span-2 font-bold">Cadastro</h3>
          <div><label className="label" htmlFor="n">Nome</label><input id="n" name="name" required defaultValue={c.name} className="input" /></div><div><label className="label" htmlFor="p">WhatsApp</label><input id="p" name="phone" defaultValue={c.phone ?? ""} className="input" /></div><div><label className="label" htmlFor="e">E-mail</label><input id="e" name="email" type="email" defaultValue={c.email ?? ""} className="input" /></div><div><label className="label" htmlFor="b">Aniversário</label><input id="b" name="birthday" type="date" defaultValue={c.birthday ?? ""} className="input" /></div>
          <div><label className="label" htmlFor="r">Rua</label><input id="r" name="street" defaultValue={a.street ?? ""} className="input" /></div><div className="grid grid-cols-2 gap-2"><div><label className="label" htmlFor="nu">Número</label><input id="nu" name="number" defaultValue={a.number ?? ""} className="input" /></div><div><label className="label" htmlFor="cp">Compl.</label><input id="cp" name="complement" defaultValue={a.complement ?? ""} className="input" /></div></div><div><label className="label" htmlFor="z">Bairro</label><select id="z" name="zone_id" defaultValue={a.zone_id ?? ""} className="input"><option value="">—</option>{(zones ?? []).map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div><div><label className="label" htmlFor="rf">Referência</label><input id="rf" name="reference" defaultValue={a.reference ?? ""} className="input" /></div>
          <div className="col-span-2"><label className="label" htmlFor="o">Anotações</label><textarea id="o" name="notes" rows={2} defaultValue={c.notes ?? ""} placeholder="Alergias, preferências" className="input" /></div><button className="btn col-span-2">Salvar</button></form>
        <div className="space-y-5"><div className="card"><h3 className="mb-2 font-bold">O que mais pede</h3>{!top.length && <p className="text-sm text-slate-500">Ainda sem pedidos.</p>}{top.map(([n, v]) => <p key={n} className="flex justify-between border-t border-slate-100 py-2 text-sm"><span>{n}</span><b>{v}×</b></p>)}</div>
          <form action={adjustLoyalty} className="card flex flex-wrap items-end gap-2"><Hidden f={f} /><h3 className="w-full font-bold">Ajustar fidelidade</h3><div><label className="label" htmlFor="st">Selos</label><input id="st" name="stamps" type="number" min={0} max={50} defaultValue={c.stamps} className="input w-24" /></div><div><label className="label" htmlFor="rw">Prêmios</label><input id="rw" name="rewards" type="number" min={0} max={50} defaultValue={c.rewards} className="input w-24" /></div><button className="btn-outline">Salvar</button></form></div>
      </div>
      <div className="card"><h3 className="mb-2 font-bold">Pedidos</h3>{(orders ?? []).map((o) => <Link key={o.id} href={`${root}/pedidos/${o.id}`} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-2 text-sm"><b>#{o.number}</b><span className="flex-1 text-slate-500">{dateTime(o.created_at)} · {CHANNEL[o.channel][0]}</span><StatusBadge s={o.status} /><b>{brl(o.total_cents)}</b></Link>)}</div>
    </div>
  );
}
