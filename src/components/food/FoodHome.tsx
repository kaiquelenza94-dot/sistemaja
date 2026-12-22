import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { System } from "@/lib/tenant";
import { WEEKDAYS, brl } from "@/lib/format";
import { groupsFor, keepValid, newItem, nextOpening, removablesFor, type Address, type CartItem, type Menu } from "@/lib/restaurante";
import { loadFoodSettings, loadMenu } from "@/lib/restaurante-dados";
import { waLink } from "@/lib/whatsapp";
import Logo from "@/components/Logo";
import PromoStrip from "@/app/s/[slug]/(site)/PromoStrip";
import SiteMenu from "./SiteMenu";

type Past = { token: string; items: { product_id: string | null; size: string | null; qty: number; options: { id?: string }[]; flavors: { id?: string }[]; removed: string[] | null; combo: unknown[] | null; notes: string | null }[] | null };
/** Refaz o carrinho de um pedido antigo só com o que ainda existe no cardápio. */
function rebuild(menu: Menu, past: Past | undefined): CartItem[] {
  return keepValid(menu, (past?.items ?? []).flatMap((i) => {
    const p = menu.products.find((x) => x.id === i.product_id && x.available && !x.byWeight && !x.combo);
    if (!p) return [];
    const size = p.sizes.find((z) => z.name === i.size), ids = new Set(groupsFor(menu, p).flatMap((g) => g.options.map((o) => o.id))), on = new Set(menu.products.filter((x) => x.available).map((x) => x.id));
    if (p.sizes.length && !size) return [];
    const flavors = i.flavors.flatMap((x) => (x.id && on.has(x.id) ? [x.id] : [])), can = new Set(removablesFor(menu, { productId: p.id, flavors }).map((x) => x.toLowerCase()));
    return [newItem(p.id, { sizeId: size?.id ?? null, qty: Number(i.qty), notes: i.notes ?? "", options: i.options.flatMap((o) => (o.id && ids.has(o.id) ? [o.id] : [])), flavors, removed: (i.removed ?? []).filter((x) => can.has(x.toLowerCase())) })];
  }));
}

/** Página inicial do cliente: cardápio digital com pedido para entrega, retirada ou mesa. */
export default async function FoodHome({ supabase, s, base, user, table, repeat }: { supabase: SupabaseClient; s: System; base: string; user: { id: string } | null; table?: { token: string; name: string }; repeat?: string }) {
  const cfg = await loadFoodSettings(supabase, s.id);
  const [menu, { data: open }, { data: zones }, { data: mine }, { data: prof }, { data: past }] = await Promise.all([
    loadMenu(supabase, s.id, cfg), supabase.rpc("food_is_open", { sid: s.id }), supabase.from("food_zones").select("id, name, fee_cents, eta_min").eq("system_id", s.id).eq("active", true).order("name"),
    user ? supabase.rpc("food_my_customer", { p_system: s.id }) : Promise.resolve({ data: null }), user ? supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    user && repeat ? supabase.rpc("food_my_orders", { p_system: s.id }) : Promise.resolve({ data: null }),
  ]);
  const k = (mine as { name: string; phone: string | null; address: Address | null; stamps: number; rewards: number }[] | null)?.[0];
  const me = user ? { name: k?.name ?? prof?.full_name ?? "", phone: k?.phone ?? prof?.phone ?? "", address: k?.address ?? null, rewards: cfg.loyalty_on ? k?.rewards ?? 0 : 0 } : null;
  const again = repeat ? rebuild(menu, (past as Past[] | null)?.find((o) => o.token === repeat)) : undefined, wa = waLink(s.whatsapp, `Olá! Vim pelo cardápio da ${s.name}.`);
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getDay(), closedText = nextOpening(cfg);
  return (
    <div className="space-y-6">
      {!table && <PromoStrip systemId={s.id} base={base} to="/" />}
      <section className="vitrine-hero overflow-hidden rounded-3xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!table && cfg.cover_url && <img src={cfg.cover_url} alt="" className="h-40 w-full object-cover sm:h-60" />}
        <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-5"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={76} />
          <div className="min-w-0 flex-1"><h1 className="font-display text-gradient text-3xl font-bold sm:text-4xl">{table ? `Mesa ${table.name}` : s.name}</h1><p className="mt-1 text-sm text-slate-300">{table ? `Que bom ter você aqui. Escolha, envie e a cozinha já recebe.` : s.tagline ?? "Peça direto com a gente, sem app e sem complicação."}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-200"><span className="vitrine-chip rounded-full px-3 py-1.5">{open ? "🟢 Aberto agora" : `🔴 ${closedText}`}</span>{!table && cfg.accept_delivery && <span className="vitrine-chip rounded-full px-3 py-1.5">🛵 Entrega em {cfg.prep_min} a {cfg.prep_min + 30} min</span>}{!table && cfg.accept_pickup && <span className="vitrine-chip rounded-full px-3 py-1.5">🛍️ Retirada em {cfg.prep_min} min</span>}{!table && cfg.free_over_cents && <span className="vitrine-chip rounded-full px-3 py-1.5">Entrega grátis acima de {brl(cfg.free_over_cents)}</span>}</div></div></div>
        {!table && cfg.about && <p className="mt-5 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-slate-300">{cfg.about}</p>}</div>
      </section>
      {!table && me && k && cfg.loyalty_on && <Link href={`${base}/fidelidade`} className="card flex items-center justify-between py-3 text-sm"><span>🎁 {k.rewards > 0 ? <b>Você tem {k.rewards} {k.rewards === 1 ? "prêmio" : "prêmios"} de {brl(cfg.loyalty_reward_cents)} para usar!</b> : <>Você tem <b>{k.stamps} de {cfg.loyalty_every} selos</b> para ganhar {brl(cfg.loyalty_reward_cents)}</>}</span><span className="brand-text font-semibold">Ver →</span></Link>}
      <SiteMenu menu={menu} systemId={s.id} base={base} open={!!open && (!table || cfg.accept_table) && (!!table || cfg.accept_delivery || cfg.accept_pickup)} closedText={table && open ? "Chame o garçom para pedir" : closedText} table={table} zones={zones ?? []} me={me} payOnline={s.payments_enabled} again={again}
        rules={{ delivery: cfg.accept_delivery, pickup: cfg.accept_pickup, min: cfg.min_order_cents, freeOver: cfg.free_over_cents, prep: cfg.prep_min, rewardCents: cfg.loyalty_reward_cents }} />
      {!table && <section className="grid gap-4 md:grid-cols-2"><div className="card text-sm"><h2 className="mb-2 font-bold">Horários</h2>{WEEKDAYS.map((d, i) => <p key={d} className={`flex justify-between py-1 ${i === today ? "font-bold" : "text-slate-500"}`}><span>{d}</span><span>{cfg.hours[i]?.length ? cfg.hours[i].map((h) => `${h[0]} às ${h[1]}`).join(" e ") : "Fechado"}</span></p>)}</div>
        <div className="card space-y-3 text-sm"><h2 className="font-bold">Onde estamos</h2>{s.address ? <p>{s.address} <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`} target="_blank" className="brand-text font-semibold">Como chegar</a></p> : <p className="text-slate-500">Fale com a gente pelo WhatsApp.</p>}{cfg.accept_delivery && !!zones?.length && <p className="text-slate-500">Entregamos em: {zones.map((z) => z.name).join(", ")}.</p>}<div className="flex gap-2">{wa && <a href={wa} target="_blank" className="btn-outline">WhatsApp</a>}{s.instagram && <a href={`https://instagram.com/${s.instagram}`} target="_blank" className="btn-outline">Instagram</a>}</div></div></section>}
    </div>
  );
}
