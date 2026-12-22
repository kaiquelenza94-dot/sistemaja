import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { STATUS, isFood, qty } from "@/lib/restaurante";
import { loadFoodSettings } from "@/lib/restaurante-dados";
import CallButtons from "@/components/food/CallButtons";
import FoodHome from "@/components/food/FoodHome";
import LiveBar from "@/components/food/LiveBar";
import PixBox from "@/components/food/PixBox";

type Info = { system_id: string; name: string; call: string | null; tab: null | { number: number; items: number; service: number; discount: number; total: number; paid: number; orders: { number: number; status: string; items: { name: string; qty: number; total: number; size: string | null }[] | null }[] } };

/** Página que abre pelo QR code da mesa: cardápio, conta parcial, chamar garçom e Pix. */
export default async function Mesa({ params }: PageProps<"/s/[slug]/mesa/[token]">) {
  const { slug, token } = await params;
  const s = await getSystem(slug);
  if (!isFood(s.niche_slug)) notFound();
  const { supabase, user } = await getUser();
  const { data } = await supabase.rpc("food_table_info", { p_token: token });
  const t = data as Info | null;
  if (!t || t.system_id !== s.id) return <p className="card text-center">Este QR code não vale mais. Peça ajuda ao garçom.</p>;
  const cfg = await loadFoodSettings(supabase, s.id), rest = t.tab ? Math.max(0, t.tab.total - t.tab.paid) : 0;
  return (
    <div className="space-y-5">
      <CallButtons token={token} hasBill={!!t.tab?.items} />
      {t.tab && t.tab.orders.length > 0 && <details className="card"><summary className="flex cursor-pointer items-center justify-between font-bold"><span>Nossa conta</span><span>{brl(t.tab.total)}</span></summary>
        <div className="mt-3 space-y-3 text-sm">{t.tab.orders.map((o) => <div key={o.number} className="border-t border-slate-100 pt-3"><p className="mb-1 flex justify-between text-xs text-slate-500"><span>Pedido #{o.number}</span><span className={`badge ${STATUS[o.status][1]}`}>{o.status === "new" ? "Aguardando a casa" : o.status === "done" ? "Servido" : STATUS[o.status][0]}</span></p>{(o.items ?? []).map((i, k) => <p key={k} className="flex justify-between"><span>{qty(i.qty)}× {i.name}{i.size ? ` (${i.size})` : ""}</span><span>{brl(i.total)}</span></p>)}</div>)}
          <div className="space-y-1 border-t border-slate-100 pt-3"><p className="flex justify-between text-slate-500"><span>Consumo</span><span>{brl(t.tab.items)}</span></p>{t.tab.service > 0 && <p className="flex justify-between text-slate-500"><span>Serviço (opcional)</span><span>{brl(t.tab.service)}</span></p>}{t.tab.discount > 0 && <p className="flex justify-between text-slate-500"><span>Desconto</span><span>− {brl(t.tab.discount)}</span></p>}{t.tab.paid > 0 && <p className="flex justify-between text-emerald-600"><span>Já pago</span><span>{brl(t.tab.paid)}</span></p>}<p className="flex justify-between text-lg font-bold"><span>Falta pagar</span><span>{brl(rest)}</span></p></div>
          <PixBox cfg={cfg} store={s.name} cents={rest} txid={`COMANDA${t.tab.number}`} /></div></details>}
      <LiveBar ids={[]} seconds={20} sound={false} text="Conta atualizada sozinha" />
      <FoodHome supabase={supabase} s={s} base={await tenantBase(slug)} user={user} table={{ token, name: t.name }} />
    </div>
  );
}
