import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { brl } from "@/lib/format";
import { Stat } from "./bits";

/** O que a pessoa da equipe vendeu e entregou no período. */
export default async function FoodEarnings({ supabase, systemId, pro, de, ate, today, startIso, endIso }: { supabase: SupabaseClient; systemId: string; pro: { id: string; commission_pct: number }; de: string; ate: string; today: string; startIso: string; endIso: string }) {
  const list = await allRows<{ waiter_id: string | null; driver_id: string | null; subtotal_cents: number; fee_cents: number }>((a, b) => supabase.from("food_orders").select("waiter_id, driver_id, subtotal_cents, fee_cents").eq("system_id", systemId).eq("status", "done").or(`waiter_id.eq.${pro.id},driver_id.eq.${pro.id}`).gte("created_at", startIso).lt("created_at", endIso).order("id").range(a, b));
  const sold = list.filter((o) => o.waiter_id === pro.id), rode = list.filter((o) => o.driver_id === pro.id), v = sold.reduce((t, o) => t + o.subtotal_cents, 0), pct = Number(pro.commission_pct);
  return (
    <div className="space-y-5">
      <form className="card flex flex-wrap items-end gap-2 py-3"><div><label className="label" htmlFor="de">De</label><input id="de" type="date" name="de" defaultValue={de} className="input" /></div><div><label className="label" htmlFor="ate">Até</label><input id="ate" type="date" name="ate" defaultValue={ate} className="input" /></div><button className="btn-outline">Filtrar</button><a href={`?de=${today}&ate=${today}`} className="btn-outline">Hoje</a></form>
      <div className="grid gap-4 sm:grid-cols-2">{(sold.length > 0 || !rode.length) && <><Stat l="Pedidos que atendi" v={String(sold.length)} h={`${brl(v)} em vendas`} /><Stat l={`Comissão (${pct}%)`} v={brl(Math.round((v * pct) / 100))} /></>}{rode.length > 0 && <><Stat l="Entregas feitas" v={String(rode.length)} /><Stat l="Taxas de entrega" v={brl(rode.reduce((t, o) => t + o.fee_cents, 0))} h="combine o repasse com a casa" /></>}</div>
    </div>
  );
}
