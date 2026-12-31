import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { brl, time } from "@/lib/format";
import { itemLines, itemTitle, payName, qty } from "@/lib/restaurante";
import { loadFoodSettings } from "@/lib/restaurante-dados";
import { waLink } from "@/lib/whatsapp";
import TrackAlert from "@/components/food/TrackAlert";
import LiveBar from "@/components/food/LiveBar";
import PayOrder from "@/components/food/PayOrder";
import PixBox from "@/components/food/PixBox";

export const metadata: Metadata = { title: "Seu pedido", robots: { index: false } };
type T = { system_id: string; number: number; status: string; channel: string; name: string; subtotal: number; fee: number; discount: number; total: number; method: string | null; change_for: number | null; paid: boolean; payment_url: string | null; created_at: string; accepted_at: string | null; ready_at: string | null; out_at: string | null; done_at: string | null; cancel_reason: string | null; zone: string | null; eta: number | null; driver: string;
  items: { name: string; size: string | null; qty: number; total: number; flavors: { name: string }[]; options: { name: string }[]; removed: string[]; combo: { name: string; size: string | null; flavors: { name: string }[]; options: { name: string }[]; removed: string[] }[]; notes: string | null }[] | null };

/** Acompanhar o pedido sem login: quem tem o link vê o andamento e paga. */
export default async function Pedido({ params }: PageProps<"/s/[slug]/pedido/[token]">) {
  const { slug, token } = await params, s = await getSystem(slug), base = await tenantBase(slug), { supabase, user } = await getUser();
  const { data } = await supabase.rpc("food_track", { p_token: token });
  const o = data as T | null;
  if (!o || o.system_id !== s.id) notFound();
  const cfg = await loadFoodSettings(supabase, s.id), dl = o.channel === "delivery", live = !["done", "canceled"].includes(o.status);
  const [title, sub] = o.status === "new" ? ["Pedido enviado!", "Aguardando a loja confirmar. Esta página muda sozinha."] : o.status === "preparing" ? ["Estamos preparando 👨‍🍳", `Leva cerca de ${cfg.prep_min} minutos${dl && o.eta ? ` e mais ${o.eta} min para chegar` : ""}.`] : o.status === "ready" ? [dl ? "Pronto! Já vai sair" : "Pronto para retirar 🛍️", dl ? "O entregador está pegando o seu pedido." : s.address ?? "Pode vir buscar."]
    : o.status === "out" ? ["Saiu para entrega 🛵", o.driver ? `${o.driver} está a caminho.` : "Está a caminho."] : o.status === "done" ? ["Pedido concluído 😊", "Obrigado! Esperamos você de novo."] : ["Pedido cancelado", o.cancel_reason ?? "Fale com a loja para entender o que aconteceu."];
  const steps: [string, string | null][] = [["Recebido", o.created_at], ["Em preparo", o.accepted_at], ["Pronto", o.ready_at], ...(dl ? [["Saiu para entrega", o.out_at] as [string, string | null]] : []), [dl ? "Entregue" : "Retirado", o.done_at]];
  const wa = waLink(s.whatsapp, `Olá! É sobre o meu pedido #${o.number}.`);
  const [, words, icon] = title.match(/^(.*?)\s*(\p{Extended_Pictographic}.*)?$/u) ?? ["", title, ""];
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <section className="vitrine-hero rounded-3xl p-7 text-center"><p className="text-sm text-slate-300">Pedido #{o.number}{o.name ? ` de ${o.name}` : ""}</p><h1 className="font-display text-gradient mt-1 text-3xl font-bold">{words} {icon && <span className="emo">{icon}</span>}</h1><p className="mt-2 text-sm text-slate-300">{sub}</p></section>
      {live && <LiveBar ids={[]} seconds={8} sound={false} notifyPref="avisos-meu-pedido" notifyLabel="Me avise quando mudar" />}
      <TrackAlert status={o.status} title={`${s.name}: ${title}`} body={sub} />
      {o.status !== "canceled" && <ol className="card space-y-3">{steps.map(([l, t], i) => <li key={l} className="flex items-center gap-3 text-sm"><span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${t ? "brand-grad text-white" : "bg-slate-100 text-slate-500"}`}>{t ? "✓" : i + 1}</span><span className={`flex-1 ${t ? "font-semibold" : "text-slate-500"}`}>{l}</span>{t && <span className="text-slate-500">{time(t)}</span>}</li>)}</ol>}
      {o.status !== "canceled" && !o.paid && live && (o.method === "pix" ? <PixBox cfg={cfg} store={s.name} cents={o.total} txid={`PEDIDO${o.number}`} /> : o.method === "online" ? <PayOrder token={token} hasLink={!!o.payment_url} /> : null)}
      <div className="card space-y-2 text-sm"><h2 className="font-bold">Resumo</h2>{(o.items ?? []).map((i, k) => <div key={k} className="flex justify-between gap-3 border-t border-slate-100 pt-2"><span>{qty(i.qty)}× {itemTitle({ name: i.name, size_name: i.size, flavors: i.flavors })}{itemLines(i).map((l, j) => <span key={j} className="block text-xs text-slate-500">{l}</span>)}{i.notes && <span className="block text-xs text-slate-500">{i.notes}</span>}</span><span>{brl(i.total)}</span></div>)}
        <div className="space-y-1 border-t border-slate-100 pt-2">{dl && <p className="flex justify-between text-slate-500"><span>Entrega{o.zone ? ` (${o.zone})` : ""}</span><span>{o.fee ? brl(o.fee) : "Grátis"}</span></p>}{o.discount > 0 && <p className="flex justify-between text-slate-500"><span>Desconto</span><span>− {brl(o.discount)}</span></p>}<p className="flex justify-between text-lg font-bold"><span>Total</span><span>{brl(o.total)}</span></p><p className="text-slate-500">{o.paid ? "✓ Pago" : `Pagamento: ${o.method === "online" ? "no site" : payName(o.method)}${o.change_for ? `, troco para ${brl(o.change_for)}` : ""}`}</p></div></div>
      <div className="flex flex-wrap gap-2">{wa && <a href={wa} target="_blank" className="btn-outline flex-1">Falar com a loja</a>}<Link href={base || "/"} className="btn-outline flex-1">Voltar ao cardápio</Link></div>
      {!user && cfg.loyalty_on && <p className="text-center text-xs text-slate-500">Crie uma conta antes do próximo pedido e junte selos: {cfg.loyalty_every} pedidos valem {brl(cfg.loyalty_reward_cents)}. <Link href={`${base}/entrar?cadastro=1`} className="brand-text font-semibold underline">Criar conta</Link></p>}
    </div>
  );
}
