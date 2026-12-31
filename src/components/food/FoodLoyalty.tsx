import Link from "next/link";
import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { loadFoodSettings } from "@/lib/restaurante-dados";

export default async function FoodLoyalty({ slug }: { slug: string }) {
  const s = await getSystem(slug), base = await tenantBase(slug), { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/fidelidade`)}`);
  const [cfg, { data }] = await Promise.all([loadFoodSettings(supabase, s.id), supabase.rpc("food_my_customer", { p_system: s.id })]);
  const k = (data as { stamps: number; rewards: number; orders_count: number }[] | null)?.[0];
  if (!cfg.loyalty_on) return <p className="card text-center text-slate-500">O programa de fidelidade não está ativo agora.</p>;
  return (
    <div className="space-y-5">
      <div className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold">{k?.rewards ? `Você tem ${k.rewards} ${k.rewards === 1 ? "prêmio" : "prêmios"} para usar` : `Faltam ${cfg.loyalty_every - (k?.stamps ?? 0)} selos para o seu prêmio`} <span className="emo">🎁</span></h2><p className="mt-2 text-slate-600">Cada prêmio vale {brl(cfg.loyalty_reward_cents)} de desconto. É só marcar “Usar meu prêmio” ao fechar o pedido.</p>
        <div className="mt-6 grid max-w-lg grid-cols-5 gap-3" role="img" aria-label={`${k?.stamps ?? 0} de ${cfg.loyalty_every} selos`}>{Array.from({ length: cfg.loyalty_every }, (_, i) => <span key={i} className={`flex aspect-square items-center justify-center rounded-2xl text-xl font-bold ${i < (k?.stamps ?? 0) ? "brand-grad text-white" : "border-2 border-dashed border-slate-300 text-slate-400"}`}>{i < (k?.stamps ?? 0) ? "✓" : i + 1}</span>)}</div><Link href={base || "/"} className="btn mt-6">Fazer um pedido</Link></div>
      <div className="card text-sm text-slate-600"><h2 className="mb-2 font-bold text-slate-900">Como funciona</h2><p>✓ Cada pedido concluído a partir de {brl(cfg.loyalty_min_cents)} vale 1 selo.</p><p>✓ Com {cfg.loyalty_every} selos você ganha {brl(cfg.loyalty_reward_cents)} de desconto.</p><p>✓ Vale para entrega, retirada e mesa. Na mesa, diga o seu WhatsApp ao garçom.</p></div>
    </div>
  );
}
