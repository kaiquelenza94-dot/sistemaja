import Link from "next/link";
import { foodAccess, type Area, type SP } from "@/lib/restaurante-dados";
import { brl, time, todayBR } from "@/lib/format";
import { FOOD_PAY, ORDER_COLS, fullAddress, mapsUrl, minutesSince, payName, type Order } from "@/lib/restaurante";
import { assignDriver, saveZone, setOrderStatus, settleDriver } from "@/lib/actions/restaurante";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import LiveBar from "./LiveBar";
import { Act, Empty, Hidden, Stat, StatusBadge } from "./bits";

type Zone = { id: string; name: string; fee_cents: number; eta_min: number; active: boolean };

/** Entregas do dia, entregadores, acerto do dinheiro e bairros com taxa. O entregador vê só o que é dele. */
export default async function DeliveryScreen({ slug, area, sp }: { slug: string; area: Area; sp: SP }) {
  const { s, supabase, root, owner, job, me } = await foodAccess(slug, area, ["entregador", "caixa"]);
  const rider = area === "pro" && !owner && job === "entregador", back = `${root}/entregas`, today = `${todayBR()}T00:00:00-03:00`;
  const [{ data: open }, { data: done }, { data: st }, { data: owed }, { data: zones }] = await Promise.all([
    supabase.from("food_orders").select(ORDER_COLS).eq("system_id", s.id).eq("channel", "delivery").in("status", ["preparing", "ready", "out"]).order("created_at").limit(200),
    supabase.from("food_orders").select("id, number, driver_id, fee_cents, total_cents, done_at, out_at, address").eq("system_id", s.id).eq("channel", "delivery").eq("status", "done").gte("done_at", today).order("done_at", { ascending: false }).limit(500),
    rider ? Promise.resolve({ data: [] }) : supabase.from("food_staff").select("professional_id, professionals(name, active)").eq("system_id", s.id).eq("job", "entregador"),
    supabase.from("food_payments").select("professional_id, amount_cents, order_id").eq("system_id", s.id).eq("method", "dinheiro").is("settled_at", null).is("refunded_at", null).not("professional_id", "is", null).not("order_id", "is", null).limit(1000),
    owner && area === "admin" ? supabase.from("food_zones").select("id, name, fee_cents, eta_min, active").eq("system_id", s.id).order("name") : Promise.resolve({ data: null }),
  ]);
  const orders = (open ?? []) as unknown as Order[], f = { system_id: s.id, back }, now = new Date().getTime();
  const men = (st ?? []).map((d) => ({ id: d.professional_id as string, p: d.professionals as unknown as { name: string; active: boolean } | null })).filter((d) => d.p?.active).map((d) => ({ id: d.id, name: d.p!.name }));
  const mineDone = rider ? (done ?? []).filter((o) => o.driver_id === me?.id) : done ?? [], cash = (id: string) => (owed ?? []).filter((p) => p.professional_id === id).reduce((t, p) => t + p.amount_cents, 0);
  const lasts = mineDone.filter((o) => o.out_at && o.done_at).map((o) => (+new Date(o.done_at!) - +new Date(o.out_at!)) / 60000), avg = lasts.length ? Math.round(lasts.reduce((a, b) => a + b, 0) / lasts.length) : 0;
  const name = (id: string | null) => men.find((m) => m.id === id)?.name;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="flex justify-end"><LiveBar ids={orders.filter((o) => o.status === "ready").map((o) => o.id)} /></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat l="Para entregar" v={String(orders.length)} h={((n) => `${n} ${n === 1 ? "pronto" : "prontos"} agora`)(orders.filter((o) => o.status === "ready").length)} /><Stat l="Entregues hoje" v={String(mineDone.length)} /><Stat l={rider ? "Minhas taxas hoje" : "Taxas de entrega hoje"} v={brl(mineDone.reduce((t, o) => t + o.fee_cents, 0))} /><Stat l={rider ? "Dinheiro para acertar" : "Tempo médio na rua"} v={rider ? brl(cash(me?.id ?? "")) : avg ? `${avg} min` : "—"} /></div>
      {!orders.length && <Empty>Nenhuma entrega em andamento.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">{orders.map((o) => <article key={o.id} className="card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2"><b>#{o.number} · {o.customer_name}</b><span className="flex items-center gap-2 text-xs text-slate-500">{minutesSince(o.created_at, now)} min <StatusBadge s={o.status} /></span></div>
        <p className="text-sm">📍 {fullAddress(o.address)}{o.address?.reference && <span className="block text-slate-500">Referência: {o.address.reference}</span>}</p>
        <p className="text-sm font-semibold">{o.paid_at ? <span className="text-emerald-600">✓ Já está pago</span> : <>Receber {brl(o.total_cents)} · {payName(o.payment_method)}{o.change_for_cents ? <span className="text-amber-600"> · levar troco de {brl(o.change_for_cents - o.total_cents)}</span> : null}</>}</p>
        <div className="flex flex-wrap gap-2"><a href={mapsUrl(o.address)} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Abrir no mapa</a><WhatsAppButton href={waLink(o.phone, `Oi, ${o.customer_name?.split(" ")[0] ?? ""}! Sou da entrega da ${s.name}, pedido #${o.number}.`)} label="Cliente" />{!rider && <Link href={`${root}/pedidos/${o.id}`} className="btn-outline px-3 py-1.5 text-xs">Ver pedido</Link>}</div>
        {!rider && <form action={assignDriver} className="flex gap-2"><Hidden f={{ ...f, id: o.id }} /><select name="driver_id" defaultValue={o.driver_id ?? ""} aria-label="Entregador" className="input py-1.5"><option value="">Quem pegar primeiro</option>{men.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select><button className="btn-outline shrink-0 py-1.5">Definir</button></form>}
        {o.status === "ready" && <Act action={setOrderStatus} f={{ ...f, id: o.id, status: "out" }} className="btn w-full">Saiu para entrega</Act>}
        {o.status === "preparing" && <p className="text-xs text-slate-500">A cozinha ainda está preparando.</p>}
        {o.status === "out" && <form action={setOrderStatus} className="flex gap-2"><Hidden f={{ ...f, id: o.id, status: "done" }} />{!o.paid_at && <select name="method" defaultValue={FOOD_PAY.some(([k]) => k === o.payment_method) ? o.payment_method! : "pix"} aria-label="Como pagou" className="input w-32 py-2">{FOOD_PAY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}<button className="btn flex-1">{o.paid_at ? "Entregue" : "Recebi e entreguei"}</button></form>}
      </article>)}</div>
      {!rider && <div className="card space-y-3"><h2 className="font-bold">Entregadores e acerto do dia</h2>{!men.length && <p className="text-sm text-slate-500">Cadastre em Equipe e garçons alguém com a função Entregador.</p>}{men.map((m) => { const mine = (done ?? []).filter((o) => o.driver_id === m.id), c = cash(m.id); return <div key={m.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-sm"><b className="min-w-32 flex-1">{m.name}</b><span>{mine.length} entregas</span><span>Taxas: {brl(mine.reduce((t, o) => t + o.fee_cents, 0))}</span><span>Dinheiro com ele: <b>{brl(c)}</b></span>{c > 0 && <Act action={settleDriver} f={{ ...f, driver_id: m.id }}>Recebi o dinheiro</Act>}</div>; })}</div>}
      {mineDone.length > 0 && <details className="card"><summary className="cursor-pointer font-bold">Entregues hoje</summary><ul className="mt-3 divide-y divide-slate-100 text-sm">{mineDone.map((o) => <li key={o.id} className="flex justify-between py-2"><span>#{o.number} · {fullAddress(o.address)}</span><span className="text-slate-500">{name(o.driver_id)} {o.done_at && time(o.done_at)}</span></li>)}</ul></details>}
      {zones && <div className="card space-y-3"><h2 className="font-bold">Bairros e taxa de entrega</h2><p className="text-sm text-slate-500">O cliente só consegue pedir entrega nos bairros ativos desta lista.</p>
        {(zones as Zone[]).map((z) => <ZoneForm key={z.id} z={z} f={f} />)}<ZoneForm f={f} /></div>}
    </div>
  );
}
function ZoneForm({ z, f }: { z?: Zone; f: { system_id: string; back: string } }) {
  return <form action={saveZone} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"><Hidden f={{ ...f, id: z?.id }} /><input name="name" required maxLength={60} defaultValue={z?.name} placeholder="Novo bairro" aria-label="Bairro" className="input min-w-36 flex-1" /><input name="fee" defaultValue={z ? (z.fee_cents / 100).toFixed(2).replace(".", ",") : ""} placeholder="Taxa R$" aria-label="Taxa" inputMode="decimal" className="input w-24" /><input name="eta_min" type="number" min={5} max={240} defaultValue={z?.eta_min ?? 40} aria-label="Tempo em minutos" className="input w-20" /><span className="text-sm text-slate-500">min</span><select name="active" defaultValue={z && !z.active ? "off" : "on"} aria-label="Situação" className="input w-28"><option value="on">Ativo</option><option value="off">Pausado</option></select><button className={z ? "btn-outline" : "btn"}>{z ? "Salvar" : "Adicionar"}</button></form>;
}
