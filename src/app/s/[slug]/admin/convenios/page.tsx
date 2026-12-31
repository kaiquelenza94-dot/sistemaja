import Link from "next/link";
import { clinicAccess } from "@/lib/clinica-dados";
import { allRows } from "@/lib/estudio-dados";
import type { Bill } from "@/lib/clinica";
import { billAction, saveInsurer, savePrices, sendBatch } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Convênios: cadastro, tabela de preços por serviço, guias enviadas e glosas. */
export default async function Convenios({ params, searchParams }: PageProps<"/s/[slug]/admin/convenios">) {
  const { s, a, supabase } = await clinicAccess((await params).slug, ["financeiro"]), sp = await searchParams;
  const [{ data: insurers }, { data: services }, { data: prices }, bills] = await Promise.all([
    supabase.from("clinic_insurers").select("*").eq("system_id", s.id).order("name"), supabase.from("services").select("id, name, price_cents").eq("system_id", s.id).eq("active", true).order("sort").order("name"), supabase.from("clinic_insurer_prices").select("*").eq("system_id", s.id),
    allRows<Bill>((x, y) => supabase.from("clinic_bills").select("*").eq("system_id", s.id).not("insurer_id", "is", null).order("due_on").order("id").range(x, y)),
  ]);
  const cur = (insurers ?? []).find((i) => i.id === one(sp.id)), open = bills.filter((b) => !b.paid_on), month = todayBR().slice(0, 7), sum = (l: Bill[]) => l.reduce((t, b) => t + b.amount_cents, 0), back = `${a}/convenios${cur ? `?id=${cur.id}` : ""}`;
  const mine = cur ? open.filter((b) => b.insurer_id === cur.id) : [], toSend = mine.filter((b) => !b.sent_on), sent = mine.filter((b) => b.sent_on), px = new Map((prices ?? []).filter((p) => p.insurer_id === cur?.id).map((p) => [p.service_id, p]));
  const form = (i?: NonNullable<typeof cur>) => <form action={saveInsurer} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: i?.id, back }} /><Field label="Nome do convênio" className="sm:col-span-2"><input name="name" defaultValue={i?.name} required maxLength={80} className="input" /></Field><Field label="Registro na ANS"><input name="ans_code" defaultValue={i?.ans_code ?? ""} className="input" /></Field><Field label="Paga em quantos dias"><input type="number" name="days_to_pay" min={0} max={365} defaultValue={i?.days_to_pay ?? 30} className="input" /></Field><Field label="Observações" className="sm:col-span-2"><input name="notes" defaultValue={i?.notes ?? ""} placeholder="Contato, regras de autorização" className="input" /></Field><Field label="Situação"><select name="active" defaultValue={i?.active === false ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></Field><button className="btn self-end">{i ? "Salvar" : "Cadastrar convênio"}</button></form>;
  if (cur) return (
    <div className="space-y-5"><Flash sp={sp} /><Link href={`${a}/convenios`} className="text-sm text-slate-500 hover:underline">← Convênios</Link>
      <Kpis items={[["Para enviar", brl(sum(toSend)), `${toSend.length} atendimentos`], ["Enviado, esperando pagamento", brl(sum(sent)), `${sent.length} atendimentos`], ["Glosas", brl(bills.filter((b) => b.insurer_id === cur.id).reduce((t, b) => t + b.denied_cents, 0)), "valores não pagos pelo convênio"]]} />
      <details className="card"><summary className="cursor-pointer font-bold">{cur.name}: dados do convênio</summary><div className="mt-4">{form(cur)}</div></details>
      <form action={savePrices} className="card space-y-3"><Hidden v={{ system_id: s.id, insurer_id: cur.id, back }} /><h3 className="font-bold">Tabela de preços</h3><p className="text-sm text-slate-500">Quanto o convênio paga por serviço. O valor já aparece preenchido na hora de receber.</p>{(services ?? []).map((v) => <div key={v.id} className="grid grid-cols-2 items-center gap-2 border-t border-slate-100 pt-2 text-sm sm:grid-cols-[1fr_140px_160px]"><input type="hidden" name="service_id" value={v.id} /><span className="col-span-2 sm:col-span-1">{v.name} <span className="text-slate-400">particular {brl(v.price_cents)}</span></span><input name={`p_${v.id}`} defaultValue={px.has(v.id) ? money(px.get(v.id)!.price_cents) : ""} placeholder="Não cobre" aria-label={`Valor de ${v.name}`} className="input py-1.5" /><input name={`t_${v.id}`} defaultValue={px.get(v.id)?.tuss ?? ""} placeholder="Código TUSS" aria-label={`Código TUSS de ${v.name}`} className="input py-1.5" /></div>)}<button className="btn">Salvar tabela</button></form>
      <div className="card space-y-3"><h3 className="font-bold">Atendimentos para enviar ao convênio</h3>{!toSend.length && <p className="text-sm text-slate-500">Nenhum atendimento esperando envio.</p>}
        {toSend.map((b) => <div key={b.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2 text-sm"><input type="checkbox" form="lote" name="ids" value={b.id} defaultChecked aria-label={`Incluir ${b.description}`} /><span className="min-w-40 flex-1">{b.description}</span><b>{brl(b.amount_cents)}</b><form action={billAction} className="flex gap-1"><Hidden v={{ system_id: s.id, id: b.id, do: "guia", back }} /><input name="guide" defaultValue={b.guide ?? ""} placeholder="Nº da guia" aria-label="Número da guia" className="input w-32 py-1" /><button className={small}>Salvar</button></form></div>)}
        {toSend.length > 0 && <form id="lote" action={sendBatch}><Hidden v={{ system_id: s.id, back }} /><button className="btn">Marcar como enviados</button></form>}
        <p className="text-xs text-slate-500">O envio das guias ainda é feito no portal do convênio. O arquivo eletrônico no padrão TISS da ANS não faz parte desta versão.</p></div>
      <div className="card space-y-2"><h3 className="font-bold">Enviados, esperando pagamento</h3>{!sent.length && <p className="text-sm text-slate-500">Nada pendente.</p>}{sent.map((b) => <div key={b.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2 text-sm"><span className="min-w-40 flex-1">{b.description}<span className="block text-xs text-slate-500">{b.guide ? `guia ${b.guide} · ` : ""}enviado em {br(b.sent_on!)} · previsto para {br(b.due_on)}</span></span><b>{brl(b.amount_cents)}</b></div>)}{sent.length > 0 && <Link href={`${a}/contas?t=receber`} className="btn-outline">Dar baixa em Contas a receber</Link>}</div>
    </div>);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["A receber dos convênios", brl(sum(open)), `${open.length} atendimentos`], ["Recebido no mês", brl(bills.filter((b) => b.paid_on?.startsWith(month)).reduce((t, b) => t + (b.paid_cents ?? 0), 0)), "já baixado no caixa"], ["Glosas no mês", brl(bills.filter((b) => b.paid_on?.startsWith(month)).reduce((t, b) => t + b.denied_cents, 0)), "valores não pagos"]]} />
      <details className="card" open={!insurers?.length}><summary className="cursor-pointer font-bold">+ Novo convênio</summary><div className="mt-4">{form()}</div></details>
      <div className="card divide-y divide-slate-100 p-0">{!insurers?.length && <Empty>Nenhum convênio. Se a clínica só atende particular, não precisa cadastrar nada aqui.</Empty>}{insurers?.map((i) => { const o = open.filter((b) => b.insurer_id === i.id), n = (prices ?? []).filter((p) => p.insurer_id === i.id).length; return <Link key={i.id} href={`?id=${i.id}`} className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"><span className="min-w-40 flex-1"><b>{i.name}</b><span className="block text-xs text-slate-500">paga em {i.days_to_pay} dias · {n ? `${n} ${n === 1 ? "serviço" : "serviços"} na tabela` : "tabela de preços vazia"}</span></span><b>{brl(sum(o))}</b><span className={`badge ${i.active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{i.active ? "Ativo" : "Inativo"}</span></Link>; })}</div>
    </div>
  );
}
