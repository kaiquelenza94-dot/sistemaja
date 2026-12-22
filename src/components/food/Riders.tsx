import type { SupabaseClient } from "@supabase/supabase-js";
import type { SP } from "@/lib/restaurante-dados";
import { brl, todayBR } from "@/lib/format";
import { period } from "@/lib/period";
import { FOOD_PAY, RIDER_KIND, type Rider } from "@/lib/restaurante";
import { payRider, riderDay, saveRider, settleDriver } from "@/lib/actions/restaurante";
import WhatsAppButton from "@/components/WhatsAppButton";
import { waLink } from "@/lib/whatsapp";
import { Act, Empty, Hidden } from "./bits";

const val = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
/** Entregadores da casa: cadastro (fixo, diarista ou parceiro), entregas feitas, quanto geraram e quanto cada um tem a receber. */
export default async function Riders({ supabase, systemId, store, root, owner, sp, cash }: { supabase: SupabaseClient; systemId: string; store: string; root: string; owner: boolean; sp: SP; cash: (id: string) => number }) {
  const { de, ate, today } = period(sp, todayBR()), back = `${root}/entregas?de=${de}&ate=${ate}`, f = { system_id: systemId, back };
  const { data } = await supabase.rpc("food_rider_report", { p_system: systemId, p_from: de, p_to: ate }), list = (data ?? []) as Rider[], sum = (k: "deliveries" | "sales_cents" | "earned_cents") => list.reduce((t, r) => t + Number(r[k]), 0);
  return (
    <section className="card space-y-4" id="entregadores">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold">Entregadores da casa</h2><p className="text-sm text-slate-500">{sum("deliveries")} entregas que geraram {brl(sum("sales_cents"))}{de === ate && ate === today ? " hoje" : " no período"}. Pedido entregue pelo entregador do aplicativo não entra aqui.</p></div>
        <form className="flex flex-wrap items-end gap-2"><input type="date" name="de" aria-label="De" defaultValue={de} className="input w-36" /><input type="date" name="ate" aria-label="Até" defaultValue={ate} className="input w-36" /><button className="btn-outline">Filtrar</button><a href="?" className="btn-outline">Hoje</a></form></div>
      {!list.length && <Empty>Cadastre quem entrega para você, mesmo que seja só por hoje.</Empty>}
      <div className="grid gap-4 lg:grid-cols-2">{list.filter((r) => r.active || r.deliveries > 0).map((r) => { const rest = Number(r.earned_cents) - Number(r.paid_cents), c = cash(r.professional_id), id = { ...f, id: r.professional_id }; return (
        <article key={r.professional_id} className={`space-y-3 rounded-2xl border border-slate-200 p-4 text-sm ${r.active ? "" : "opacity-60"}`}>
          <div className="flex items-center gap-2"><b className="min-w-0 flex-1 truncate text-base">{r.name}</b><span className="badge bg-slate-100 text-slate-600">{RIDER_KIND[r.kind]}</span>{r.phone && <WhatsAppButton href={waLink(r.phone, `Oi, ${r.name.split(" ")[0]}! Aqui é da ${store}.`)} label="Chamar" />}</div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{([["Entregas", String(r.deliveries)], ["Gerou em vendas", brl(Number(r.sales_cents))], ["Tem a receber", brl(Math.max(rest, 0))], ["Dinheiro com ele", brl(c)]] as const).map(([l, v]) => <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className="font-bold text-slate-900">{v}</dd></div>)}</dl>
          <p className="text-xs text-slate-500">{[r.day_cents ? `${r.days} ${r.days === 1 ? "diária" : "diárias"} de ${brl(r.day_cents)}` : "", r.per_delivery_cents ? `${brl(r.per_delivery_cents)} por entrega` : "", r.keeps_fee ? `taxas de entrega (${brl(Number(r.fees_cents))})` : ""].filter(Boolean).join(" + ") || "Sem valor combinado: edite para calcular quanto pagar."}{Number(r.paid_cents) > 0 && ` · já pago ${brl(Number(r.paid_cents))}`}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Act action={riderDay} f={{ ...id, on: r.today ? "" : "on" }}>{r.today ? "✓ Trabalhou hoje" : "Marcar que veio hoje"}</Act>{c > 0 && <Act action={settleDriver} f={{ ...f, driver_id: r.professional_id }}>Recebi o dinheiro</Act>}
          </div>
          {rest > 0 && <form action={payRider} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3"><Hidden f={id} /><input name="amount" required inputMode="decimal" defaultValue={val(rest)} aria-label={`Valor para ${r.name}`} className="input w-28 py-1.5" /><select name="method" aria-label="Como pagou" defaultValue="pix" className="input w-28 py-1.5">{FOOD_PAY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn-outline py-1.5">Pagar entregador</button></form>}
          {owner && <details><summary className="cursor-pointer text-xs font-semibold text-slate-500">Editar</summary><div className="mt-3"><RiderForm f={id} r={r} /></div></details>}
        </article>); })}</div>
      {owner && <details className="border-t border-slate-100 pt-4" open={!list.length}><summary className="cursor-pointer font-bold">Cadastrar entregador</summary><div className="mt-3"><RiderForm f={f} /></div></details>}
    </section>
  );
}
function RiderForm({ f, r }: { f: Record<string, string>; r?: Rider }) {
  const k = r?.professional_id ?? "novo";
  return (
    <form action={saveRider} className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Hidden f={f} />
      <div className="col-span-2"><label className="label" htmlFor={`rn-${k}`}>Nome</label><input id={`rn-${k}`} name="name" required maxLength={80} defaultValue={r?.name} placeholder="Ex.: Carlos" className="input" /></div>
      <div><label className="label" htmlFor={`rf-${k}`}>WhatsApp</label><input id={`rf-${k}`} name="phone" inputMode="tel" defaultValue={r?.phone ?? ""} className="input" /></div>
      <div><label className="label" htmlFor={`rk-${k}`}>Tipo</label><select id={`rk-${k}`} name="kind" defaultValue={r?.kind ?? "diarista"} className="input">{Object.entries(RIDER_KIND).map(([v, l]) => <option key={v} value={v}>{v === "diarista" ? "Diarista (só por hoje)" : l}</option>)}</select></div>
      <div><label className="label" htmlFor={`rd-${k}`}>Diária (R$)</label><input id={`rd-${k}`} name="day" inputMode="decimal" defaultValue={val(r?.day_cents ?? 0)} placeholder="80,00" className="input" /></div>
      <div><label className="label" htmlFor={`rp-${k}`}>Por entrega (R$)</label><input id={`rp-${k}`} name="per_delivery" inputMode="decimal" defaultValue={val(r?.per_delivery_cents ?? 0)} placeholder="5,00" className="input" /></div>
      <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><input type="checkbox" name="keeps_fee" defaultChecked={r?.keeps_fee} /> Fica com a taxa</label>
      {r ? <div><label className="label" htmlFor={`ra-${k}`}>Situação</label><select id={`ra-${k}`} name="active" defaultValue={r.active ? "on" : "off"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></div> : <span />}
      <button className="btn col-span-2 sm:col-span-4">{r ? "Salvar" : "Cadastrar entregador"}</button>
    </form>
  );
}
