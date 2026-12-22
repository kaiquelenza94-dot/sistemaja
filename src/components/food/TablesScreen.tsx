import Link from "next/link";
import { foodAccess, loadMenu, one, tabTotals, type Area, type SP } from "@/lib/restaurante-dados";
import { brl, time } from "@/lib/format";
import { FOOD_PAY, ORDER_COLS, minutesSince, payName, type Order } from "@/lib/restaurante";
import { clearCall, closeTab, editTab, openTab, payTab, saveTable, setOrderStatus, tabCustomer } from "@/lib/actions/restaurante";
import Flash from "@/components/estudio/Flash";
import LiveBar from "./LiveBar";
import Pos from "./Pos";
import { Act, Empty, Hidden, ItemLines, Stat, StatusBadge } from "./bits";

type Table = { id: string; name: string; seats: number; area: string | null; active: boolean; call_kind: string | null; call_at: string | null; token: string };
type Tab = { id: string; number: number; table_id: string | null; name: string | null; people: number; waiter_id: string | null; customer_id: string | null; service_pct: number; discount_cents: number; opened_at: string; status: string; total_cents: number | null; closed_at: string | null };
type Pay = { id: string; tab_id: string | null; method: string; amount_cents: number; refunded_at: string | null; created_at: string };
const TAB = "id, number, table_id, name, people, waiter_id, customer_id, service_pct, discount_cents, opened_at, status, total_cents, closed_at";

/** Salão: mapa de mesas, comandas abertas e chamados. ?c= abre a comanda e ?c=&add=1 lança itens. */
export default async function TablesScreen({ slug, area, sp }: { slug: string; area: Area; sp: SP }) {
  const ctx = await foodAccess(slug, area, ["garcom", "caixa"]);
  const { s, base, supabase, cfg, root, owner } = ctx, list = `${root}/mesas`;
  if (one(sp.c)) return <TabDetail ctx={ctx} id={one(sp.c)} add={sp.add === "1"} sp={sp} />;
  const [{ data: t }, { data: c }] = await Promise.all([
    supabase.from("food_tables").select("id, name, seats, area, active, call_kind, call_at, token").eq("system_id", s.id).order("sort").order("name"),
    supabase.from("food_tabs").select(TAB).eq("system_id", s.id).eq("status", "open").order("opened_at"),
  ]);
  const tables = (t ?? []) as Table[], tabs = (c ?? []) as Tab[], ids = tabs.map((x) => x.id), edit = owner && area === "admin" && sp.editar === "1";
  const [{ data: ords }, { data: pays }] = ids.length ? await Promise.all([
    supabase.from("food_orders").select("tab_id, status, total_cents").in("tab_id", ids).limit(1000), supabase.from("food_payments").select("tab_id, amount_cents, refunded_at").in("tab_id", ids).limit(1000),
  ]) : [{ data: [] }, { data: [] }];
  const money = (x: Tab) => tabTotals(x, (ords ?? []).filter((o) => o.tab_id === x.id), (pays ?? []).filter((p) => p.tab_id === x.id));
  const now = new Date().getTime(), active = tables.filter((x) => x.active), busy = active.filter((x) => tabs.some((k) => k.table_id === x.id)).length, f = { system_id: s.id, back: list, list };
  const areas = Array.from(new Set(active.map((x) => x.area ?? ""))), loose = tabs.filter((x) => !x.table_id), calls = active.filter((x) => x.call_kind);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{busy} de {active.length} mesas ocupadas · {brl(tabs.reduce((x, k) => x + money(k).total, 0))} em aberto</p>
        <div className="flex flex-wrap items-center gap-2"><LiveBar ids={calls.map((x) => x.id + x.call_at)} seconds={12} />{owner && area === "admin" && <><Link href={`${base}/imprimir?mesas=1`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">QR codes das mesas</Link><Link href={edit ? list : `${list}?editar=1`} className="btn-outline px-3 py-1.5 text-xs">{edit ? "Voltar ao salão" : "Editar mesas"}</Link></>}</div>
      </div>
      {calls.map((x) => <div key={x.id} role="status" className="card flex items-center justify-between gap-3 border-amber-400 py-3 text-sm"><span className="font-semibold">🔔 Mesa {x.name} {x.call_kind === "conta" ? "pediu a conta" : "chamou o garçom"} <span className="font-normal text-slate-500">há {minutesSince(x.call_at!, now)} min</span></span><Act action={clearCall} f={{ ...f, id: x.id }}>Atendido</Act></div>)}
      {edit ? <EditTables tables={tables} f={{ ...f, back: `${list}?editar=1` }} /> : <>
        {areas.map((ar) => <section key={ar} className="space-y-3">{(areas.length > 1 || ar) && <h2 className="font-bold">{ar || "Salão"}</h2>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{active.filter((x) => (x.area ?? "") === ar).map((x) => { const mine = tabs.filter((k) => k.table_id === x.id); return (
            <div key={x.id} className="card flex min-h-32 flex-col p-4" style={mine.length ? { borderColor: "var(--brand-d, var(--brand))" } : undefined}>
              <div className="flex items-center justify-between"><b className="font-display text-2xl">{x.name}</b><span className={`badge ${mine.length ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>{mine.length ? "Ocupada" : "Livre"}</span></div>
              {mine.map((k) => <Link key={k.id} href={`${list}?c=${k.id}`} className="mt-2 block rounded-xl border border-slate-200 p-2 text-sm hover:bg-slate-50"><b>{brl(money(k).total)}</b><span className="block text-xs text-slate-500">#{k.number}{k.name ? ` ${k.name}` : ""} · {minutesSince(k.opened_at, now)} min</span></Link>)}
              {!mine.length && <><p className="text-xs text-slate-400">{x.seats} lugares</p><form action={openTab} className="mt-auto flex gap-1.5 pt-3"><Hidden f={{ ...f, table_id: x.id }} /><input name="people" type="number" min={1} max={100} defaultValue={2} aria-label={`Pessoas na mesa ${x.name}`} className="input w-14 px-2 py-1.5" /><button className="btn flex-1 px-2 py-1.5">Abrir</button></form></>}
            </div>); })}</div></section>)}
        {!active.length && <Empty>Nenhuma mesa cadastrada. {owner && area === "admin" && <Link href={`${list}?editar=1`} className="brand-text font-semibold">Criar mesas</Link>}</Empty>}
        <section className="space-y-3"><h2 className="font-bold">Comandas sem mesa</h2>
          <form action={openTab} className="card flex flex-wrap items-end gap-2 py-3"><Hidden f={f} /><div className="min-w-48 flex-1"><label className="label" htmlFor="cn">Nome na comanda</label><input id="cn" name="name" required maxLength={60} placeholder="Ex.: João, balcão" className="input" /></div><button className="btn">Abrir comanda</button></form>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{loose.map((k) => <Link key={k.id} href={`${list}?c=${k.id}`} className="card p-4"><b>{k.name}</b><p className="text-sm">{brl(money(k).total)}</p><p className="text-xs text-slate-500">#{k.number} · {minutesSince(k.opened_at, now)} min</p></Link>)}</div></section>
      </>}
      {!cfg.accept_table && <p className="text-xs text-slate-500">O pedido por QR code está desligado em Configurações: as mesas só pedem pelo garçom.</p>}
    </div>
  );
}

function EditTables({ tables, f }: { tables: Table[]; f: { system_id: string; back: string } }) {
  return (
    <div className="space-y-4">
      <form action={saveTable} className="card grid gap-3 sm:grid-cols-5 sm:items-end"><Hidden f={f} /><h2 className="font-bold sm:col-span-5">Criar mesas</h2>
        <div><label className="label" htmlFor="mq">Quantas</label><input id="mq" name="count" type="number" min={1} max={60} defaultValue={1} className="input" /></div><div><label className="label" htmlFor="mn">Nome (opcional)</label><input id="mn" name="name" maxLength={20} placeholder="numera sozinho" className="input" /></div>
        <div><label className="label" htmlFor="ml">Lugares</label><input id="ml" name="seats" type="number" min={1} max={100} defaultValue={4} className="input" /></div><div><label className="label" htmlFor="ma">Ambiente</label><input id="ma" name="area" maxLength={40} placeholder="Ex.: Varanda" className="input" /></div><button className="btn">Criar</button></form>
      <div className="card divide-y divide-slate-100 p-0">{tables.map((x) => <form key={x.id} action={saveTable} className="flex flex-wrap items-center gap-2 p-3"><Hidden f={{ ...f, id: x.id }} /><input name="name" defaultValue={x.name} required maxLength={20} aria-label="Nome" className="input w-24" /><input name="seats" type="number" min={1} max={100} defaultValue={x.seats} aria-label="Lugares" className="input w-20" /><input name="area" defaultValue={x.area ?? ""} maxLength={40} placeholder="Ambiente" aria-label="Ambiente" className="input min-w-32 flex-1" /><select name="active" defaultValue={x.active ? "on" : "off"} aria-label="Situação" className="input w-28"><option value="on">Ativa</option><option value="off">Inativa</option></select><button className="btn-outline">Salvar</button></form>)}</div>
    </div>
  );
}

async function TabDetail({ ctx, id, add, sp }: { ctx: Awaited<ReturnType<typeof foodAccess>>; id: string; add: boolean; sp: SP }) {
  const { s, base, supabase, cfg, root, money } = ctx, list = `${root}/mesas`, back = `${list}?c=${id}`;
  const { data } = await supabase.from("food_tabs").select(TAB).eq("system_id", s.id).eq("id", id).maybeSingle();
  if (!data) return <Empty>Comanda não encontrada. <Link href={list} className="brand-text font-semibold">Voltar ao salão</Link></Empty>;
  const t = data as Tab;
  const [{ data: tables }, { data: orders }, { data: pays }, { data: pros }, { data: cust }] = await Promise.all([
    supabase.from("food_tables").select("id, name").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("food_orders").select(ORDER_COLS).eq("tab_id", id).order("created_at"),
    supabase.from("food_payments").select("id, tab_id, method, amount_cents, refunded_at, created_at").eq("tab_id", id).order("created_at"),
    supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
    t.customer_id && money ? supabase.from("food_customers").select("name, phone").eq("id", t.customer_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const os = (orders ?? []) as unknown as Order[], x = tabTotals(t, os, (pays ?? []) as Pay[]), table = (tables ?? []).find((k) => k.id === t.table_id);
  const label = table ? `Mesa ${table.name}` : t.name ?? `Comanda #${t.number}`, f = { system_id: s.id, back, list, id }, open = t.status === "open";
  if (add && open) return <div className="space-y-4"><Link href={back} className="text-sm text-slate-500 hover:underline">← {label}</Link><Pos menu={await loadMenu(supabase, s.id, cfg, true)} systemId={s.id} mode="tab" tabId={id} tabLabel={label} back={back} printBase={`${base}/imprimir`} /></div>;
  const perPerson = t.people > 1 ? Math.ceil(x.total / t.people) : 0;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Link href={list} className="text-sm text-slate-500 hover:underline">← Mesas</Link>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-bold">{label}</h2><p className="text-sm text-slate-500">Comanda #{t.number}{table && t.name ? ` · ${t.name}` : ""} · {t.people} {t.people === 1 ? "pessoa" : "pessoas"} · aberta às {time(t.opened_at)}{!open && ` · ${t.status === "closed" ? "fechada" : "cancelada"}`}</p></div>
        <div className="flex gap-2"><a href={`${base}/imprimir?comanda=${id}`} target="_blank" className="btn-outline">Imprimir conta</a>{open && <Link href={`${back}&add=1`} className="btn">+ Lançar itens</Link>}</div></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat l="Consumo" v={brl(x.items)} /><Stat l={`Serviço${t.service_pct ? ` ${Number(t.service_pct)}%` : ""}`} v={brl(x.service)} /><Stat l="Já pago" v={brl(x.paid)} tone="text-emerald-600" /><Stat l="Falta pagar" v={brl(x.rest)} h={perPerson ? `${brl(perPerson)} por pessoa` : undefined} /></div>
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">{!os.length && <Empty>Nada lançado ainda.</Empty>}{os.map((o) => <div key={o.id} className={`card space-y-2 p-4 ${o.status === "canceled" ? "opacity-50" : ""}`}><div className="flex items-center justify-between text-sm"><b>Pedido #{o.number}</b><span className="flex items-center gap-2"><span className="text-slate-500">{time(o.created_at)}{o.source === "qr" ? " · QR code" : ""}</span><StatusBadge s={o.status} /></span></div><ItemLines items={o.food_order_items} prices />
          <div className="flex flex-wrap gap-2">{o.status === "new" && <Act action={setOrderStatus} f={{ ...f, id: o.id, status: "preparing" }} className="btn px-3 py-1.5 text-xs">Aceitar</Act>}{o.status === "ready" && <Act action={setOrderStatus} f={{ ...f, id: o.id, status: "done" }} className="btn px-3 py-1.5 text-xs">Entregue na mesa</Act>}{["new", "preparing", "ready"].includes(o.status) && (money || o.status === "new") && <form action={setOrderStatus} className="contents"><Hidden f={{ ...f, id: o.id, status: "canceled", reason: "Cancelado na mesa" }} /><button className="btn-danger">Cancelar pedido</button></form>}</div></div>)}</div>
        {open && <div className="space-y-4">
          <div className="card space-y-3"><h3 className="font-bold">Receber</h3>
            {x.rest > 0 ? <form action={payTab} className="space-y-2"><Hidden f={f} /><div className="grid grid-cols-2 gap-2"><input name="amount" defaultValue={(x.rest / 100).toFixed(2).replace(".", ",")} inputMode="decimal" aria-label="Valor recebido" className="input" /><select name="method" aria-label="Forma de pagamento" className="input">{FOOD_PAY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div><button className="btn w-full">Receber pagamento</button><p className="text-xs text-slate-500">Conta dividida? Mude o valor e receba uma parte de cada vez.</p></form> : <p className="text-sm font-semibold text-emerald-600">{x.items ? "✓ Conta toda paga." : "Sem consumo ainda."}</p>}
            {(pays ?? []).map((p) => <p key={p.id} className="flex justify-between text-sm text-slate-500"><span>{payName(p.method)} · {time(p.created_at)}</span><span>{brl(p.amount_cents)}</span></p>)}
            <form action={closeTab}><Hidden f={f} /><button disabled={x.rest > 0} className="btn-outline w-full">Fechar comanda e liberar mesa</button></form></div>
          <form action={editTab} className="card grid grid-cols-2 gap-2"><Hidden f={f} /><h3 className="col-span-2 font-bold">Dados da comanda</h3>
            <div><label className="label" htmlFor="tt">Mesa</label><select id="tt" name="table_id" defaultValue={t.table_id ?? ""} className="input"><option value="">Sem mesa</option>{(tables ?? []).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></div><div><label className="label" htmlFor="tp">Pessoas</label><input id="tp" name="people" type="number" min={1} max={100} defaultValue={t.people} className="input" /></div>
            <div><label className="label" htmlFor="tn">Nome</label><input id="tn" name="name" defaultValue={t.name ?? ""} maxLength={60} className="input" /></div><div><label className="label" htmlFor="tw">Garçom</label><select id="tw" name="waiter_id" defaultValue={t.waiter_id ?? ""} className="input"><option value="">Ninguém</option>{(pros ?? []).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></div>
            {money ? <div><label className="label" htmlFor="td">Desconto (R$)</label><input id="td" name="discount" defaultValue={(t.discount_cents / 100).toFixed(2).replace(".", ",")} inputMode="decimal" className="input" /></div> : <input type="hidden" name="discount" value={(t.discount_cents / 100).toFixed(2).replace(".", ",")} />}
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><input type="checkbox" name="service" defaultChecked={Number(t.service_pct) > 0} /> Taxa de serviço ({Number(cfg.service_pct)}%)</label><button className="btn-outline col-span-2">Salvar</button></form>
          <form action={tabCustomer} className="card grid grid-cols-2 gap-2"><Hidden f={f} /><h3 className="col-span-2 font-bold">Fidelidade</h3>{t.customer_id ? <p className="col-span-2 text-sm text-slate-500">✓ Ligada {cust ? `a ${cust.name}` : "a um cliente"}. O selo entra ao fechar a conta.</p> : <><input name="phone" required inputMode="tel" placeholder="WhatsApp do cliente" aria-label="WhatsApp do cliente" className="input" /><input name="name" placeholder="Nome" aria-label="Nome do cliente" className="input" /><button className="btn-outline col-span-2">Ligar cliente à comanda</button></>}</form>
        </div>}
      </div>
    </div>
  );
}
