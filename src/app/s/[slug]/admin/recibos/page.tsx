import Link from "next/link";
import { clinicAccess, clinicSettings, loadStaff } from "@/lib/clinica-dados";
import { cpfMask } from "@/lib/clinica";
import { cancelReceipt, issueReceipt } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { period } from "@/lib/period";
import { brl, todayBR } from "@/lib/format";
import { PAY_METHODS, payLabel } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import PatientPicker from "@/components/clinica/PatientPicker";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";

/** Recibos numerados. Cancelado mantém o número. */
export default async function Recibos({ params, searchParams }: PageProps<"/s/[slug]/admin/recibos">) {
  const { s, a, base, supabase, owner } = await clinicAccess((await params).slug, ["financeiro", "recepcao"]), sp = await searchParams, { de, ate } = period(sp), back = `${a}/recibos?de=${de}&ate=${ate}`;
  const [st, staff, { data }] = await Promise.all([clinicSettings(supabase, s.id), loadStaff(supabase, s.id), supabase.from("clinic_receipts").select("*, patients(name), professionals(name)").eq("system_id", s.id).gte("issued_on", de).lte("issued_on", ate).order("number", { ascending: false }).limit(500)]);
  const list = data ?? [], ok = list.filter((r) => !r.canceled_at), print = (id: string) => `${base}/imprimir/clinica?recibo=${id}`;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      {one(sp.novo) && list.some((r) => r.id === one(sp.novo)) && <div className="card flex flex-wrap items-center justify-between gap-3 border-green-200"><p className="text-sm font-medium">Recibo pronto para imprimir ou salvar em PDF.</p><a href={print(one(sp.novo))} target="_blank" className="btn">Abrir recibo</a></div>}
      {(!st.receipt_name || !st.receipt_doc) && <p className="card border-amber-300 text-sm">Falta o nome e o CPF ou CNPJ de quem emite o recibo.{owner ? <> <Link href={`${a}/configuracoes`} className="font-semibold brand-text">Preencher em Configurações</Link></> : " Peça para o dono preencher em Configurações."}</p>}
      <Kpis items={[["Recibos no período", String(ok.length), `${br(de)} a ${br(ate)}`], ["Valor total", brl(ok.reduce((t, r) => t + r.amount_cents, 0)), "sem os cancelados"], ["Próximo número", String(st.receipt_next).padStart(4, "0"), "a numeração não se repete"]]} />
      <details className="card"><summary className="cursor-pointer font-bold">+ Emitir recibo avulso</summary><form action={issueReceipt} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back }} /><div className="sm:col-span-2"><span className="label">Paciente (opcional)</span><PatientPicker systemId={s.id} required={false} /></div><Field label="Recebemos de"><input name="payer_name" required maxLength={120} className="input" /></Field><Field label="CPF ou CNPJ"><input name="payer_doc" maxLength={20} className="input" /></Field><Field label="Referente a" className="sm:col-span-2"><input name="description" defaultValue="Atendimento em saúde" maxLength={200} className="input" /></Field><Field label="Valor (R$)"><input name="amount" required placeholder="0,00" className="input" /></Field><Field label="Forma"><select name="method" className="input">{PAY_METHODS.filter(([k]) => k !== "plano").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Profissional"><select name="professional_id" className="input"><option value="">Nenhum</option>{staff.filter((p) => p.job === "medico").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Data"><input type="date" name="issued_on" defaultValue={todayBR()} className="input" /></Field><button className="btn self-end sm:col-span-2">Emitir recibo</button></form><p className="mt-2 text-xs text-slate-500">O recibo não lança nada no caixa. O da consulta é emitido na própria agenda, ao receber.</p></details>
      <form className="card flex flex-wrap items-end gap-2 py-3"><Field label="De"><input type="date" name="de" defaultValue={de} className="input" /></Field><Field label="Até"><input type="date" name="ate" defaultValue={ate} className="input" /></Field><button className="btn-outline">Filtrar</button></form>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum recibo no período.</Empty>}{list.map((r) => <div key={r.id} className={`flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5 ${r.canceled_at ? "opacity-50" : ""}`}><b className="w-14 brand-text">{String(r.number).padStart(4, "0")}</b><span className="min-w-40 flex-1"><b>{r.payer_name}</b><span className="block text-xs text-slate-500">{[br(r.issued_on), r.patients?.name && r.patients.name !== r.payer_name && `paciente ${r.patients.name}`, cpfMask(r.payer_doc), payLabel(r.method), r.professionals?.name].filter(Boolean).join(" · ")}</span></span><b>{brl(r.amount_cents)}</b>{r.canceled_at ? <span className="badge bg-slate-100 text-slate-500">Cancelado</span> : <><a href={print(r.id)} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Imprimir</a><form action={cancelReceipt}><Hidden v={{ system_id: s.id, id: r.id, back }} /><ConfirmButton message={`Cancelar o recibo ${r.number}?`} className={small}>Cancelar</ConfirmButton></form></>}</div>)}</div>
    </div>
  );
}
