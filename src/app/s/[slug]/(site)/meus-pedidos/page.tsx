import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { brl, dateTime } from "@/lib/format";
import { CHANNEL, isFood, qty } from "@/lib/restaurante";
import { StatusBadge } from "@/components/food/bits";

type O = { token: string; number: number; status: string; channel: string; total_cents: number; created_at: string; items: { name: string; qty: number }[] | null };
export default async function MeusPedidos({ params }: PageProps<"/s/[slug]/meus-pedidos">) {
  const { slug } = await params, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isFood(s.niche_slug)) notFound();
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/meus-pedidos`)}`);
  const { data } = await supabase.rpc("food_my_orders", { p_system: s.id }), list = (data ?? []) as O[];
  if (!list.length) return <div className="card space-y-3 text-center"><p className="text-slate-500">Você ainda não fez pedidos com esta conta.</p><Link href={base || "/"} className="btn">Ver o cardápio</Link></div>;
  return <div className="space-y-3">{list.map((o) => <div key={o.token} className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><b>Pedido #{o.number}</b><p className="text-xs text-slate-500">{dateTime(o.created_at)} · {CHANNEL[o.channel][0]}</p></div><StatusBadge s={o.status} /></div><p className="text-sm text-slate-600">{(o.items ?? []).map((i) => `${qty(i.qty)}× ${i.name}`).join(", ")}</p><div className="flex items-center justify-between"><b>{brl(o.total_cents)}</b><div className="flex gap-2"><Link href={`${base}/pedido/${o.token}`} className="btn-outline py-1.5">Acompanhar</Link><Link href={`${base || "/"}?repetir=${o.token}`} className="btn py-1.5">Pedir de novo</Link></div></div></div>)}</div>;
}
