import Link from "next/link";
import { clinicAccess, loadPlaces } from "@/lib/clinica-dados";
import { allRows } from "@/lib/estudio-dados";
import { EXPENSES, billState, type Bill } from "@/lib/clinica";
import { billAction, saveBill, settleBill } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { addDays, br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { PAY_METHODS, payLabel } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Contas a pagar e a receber. A baixa entra no caixa sozinha. */
export default async function Contas({ params, searchParams }: PageProps<"/s/[slug]/admin/contas">) {
  const { s, a, supabase } = await clinicAccess((await params).slug, ["financeiro"]), sp = await searchParams, today = todayBR(), t = one(sp.t) === "receber" ? "receber" : "pagar", f = one(sp.f), m = /^\d{4}-\d{2}$/.test(one(sp.m)) ? one(sp.m) : today.slice(0, 7), back = `${a}/contas?t=${t}&f=${f}&m=${m}`;
  const [all, places] = await Promise.all([allRows<Bill>((x, y) => supabase.from("clinic_bills").select("*").eq("system_id", s.id).eq("kind", t).order("due_on").order("id").range(x, y)), loadPlaces(supabase, s.id)]);
  const open = all.filter((b) => !b.paid_on), late = open.filter((b) => b.due_on < today), week = open.filter((b) => b.due_on >= today && b.due_on <= addDays(today, 7)), paid = all.filter((b) => b.paid_on?.startsWith(m)).reverse(), sum = (l: Bill[]) => l.reduce((x, b) => x + b.amount_cents, 0);
  const list = f === "atrasadas" ? late : f === "baixadas" ? paid : open, verb = t === "pagar" ? "Pagar" : "Receber";
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="flex gap-2">{[["pagar", "Contas a pagar"], ["receber", "Contas a receber"]].map(([k, l]) => <Link key={k} href={`?t=${k}`} className={t === k ? "btn" : "btn-outline"}>{l}</Link>)}</div>
      <Kpis items={[["Atrasadas", brl(sum(late)), `${late.length} ${late.length === 1 ? "conta" : "contas"}`], ["Próximos 7 dias", brl(sum(week)), `${week.length} ${week.length === 1 ? "conta" : "contas"}`], ["Total em aberto", brl(sum(open)), `${open.length} ${open.length === 1 ? "conta" : "contas"}`], [t === "pagar" ? "Pago no mês" : "Recebido no mês", brl(paid.reduce((x, b) => x + (b.paid_cents ?? 0), 0)), `${m.slice(5)}/${m.slice(0, 4)}`]]} />
      <details className="card" open={!all.length}><summary className="cursor-pointer font-bold">+ Nova conta a {t}</summary><form action={saveBill} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back, kind: t }} />
        <Field label="Descrição" className="sm:col-span-2"><input name="description" required maxLength={140} placeholder={t === "pagar" ? "Ex.: Aluguel da clínica" : "Ex.: Tratamento parcelado"} className="input" /></Field><Field label="Valor (R$)"><input name="amount" required inputMode="decimal" placeholder="0,00" className="input" /></Field><Field label={t === "pagar" ? "Vencimento" : "Receber em"}><input type="date" name="due_on" required defaultValue={today} className="input" /></Field>
        <Field label="Categoria"><input name="category" list="categorias" className="input" /><datalist id="categorias">{(t === "pagar" ? EXPENSES : ["Tratamento", "Convênio", "Aluguel de sala", "Outros"]).map((x) => <option key={x} value={x} />)}</datalist></Field><Field label={t === "pagar" ? "Fornecedor" : "Quem paga"}><input name="party" className="input" /></Field>
        {places.units.length > 1 && <Field label="Unidade"><select name="unit_id" className="input"><option value="">Todas</option>{places.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
        <Field label="Repetir"><select name="mode" className="input"><option value="igual">Todo mês, mesmo valor</option><option value="parcelas">Dividir em parcelas</option></select></Field><Field label="Quantas vezes"><input type="number" name="times" min={1} max={24} defaultValue={1} className="input" /></Field><div className="self-end"><button className="btn w-full">Lançar conta</button></div></form></details>
      <div className="flex flex-wrap items-center gap-2">{[["", "Em aberto"], ["atrasadas", "Atrasadas"], ["baixadas", t === "pagar" ? "Pagas" : "Recebidas"]].map(([k, l]) => <Link key={k} href={`?t=${t}&f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}{f === "baixadas" && <form className="flex gap-2"><Hidden v={{ t, f }} /><input type="month" name="m" defaultValue={m} aria-label="Mês" className="input py-1.5" /><button className="btn-outline py-1.5">Ver</button></form>}</div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhuma conta aqui.</Empty>}{list.map((b) => { const [st, tone] = billState(b, today); return (
        <div key={b.id} className="space-y-2 p-3 text-sm sm:px-5"><div className="flex flex-wrap items-center gap-3"><span className="min-w-44 flex-1"><b>{b.description}</b><span className="block text-xs text-slate-500">{[b.category, b.party, b.paid_on ? `baixada em ${br(b.paid_on)} no ${payLabel(b.method)}` : `vence em ${br(b.due_on)}`, b.guide && `guia ${b.guide}`, b.denied_cents > 0 && `glosa de ${brl(b.denied_cents)}${b.denied_reason ? ` (${b.denied_reason})` : ""}`].filter(Boolean).join(" · ")}</span></span><b>{brl(b.paid_on ? b.paid_cents ?? 0 : b.amount_cents)}</b><span className={`badge ${tone}`}>{st}</span>
          {b.paid_on ? <form action={billAction}><Hidden v={{ system_id: s.id, id: b.id, do: "reabrir", back }} /><ConfirmButton message="Reabrir a conta? O lançamento sai do caixa." className={small}>Reabrir</ConfirmButton></form> : !b.appointment_id && <form action={billAction}><Hidden v={{ system_id: s.id, id: b.id, do: "apagar", back }} /><ConfirmButton message="Apagar essa conta?" className={small}>Apagar</ConfirmButton></form>}</div>
          {!b.paid_on && <details><summary className="btn w-fit cursor-pointer list-none px-3 py-1.5 text-xs">{verb}</summary><form action={settleBill} className="mt-3 grid gap-3 rounded-2xl border border-slate-200 p-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: b.id, back }} /><Field label={t === "pagar" ? "Valor pago" : "Valor recebido"}><input name="amount" defaultValue={money(b.amount_cents)} className="input" /></Field><Field label="Forma"><select name="method" className="input">{PAY_METHODS.filter(([k]) => k !== "plano").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Data"><input type="date" name="paid_on" defaultValue={today} max={today} className="input" /></Field>{b.insurer_id && <><Field label="Glosa (não pago pelo convênio)"><input name="denied" placeholder="0,00" className="input" /></Field><Field label="Motivo da glosa" className="sm:col-span-3"><input name="reason" className="input" /></Field></>}<button className="btn self-end">Confirmar</button></form></details>}</div>); })}</div>
    </div>
  );
}
