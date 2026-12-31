import Link from "next/link";
import { notFound } from "next/navigation";
import { LAWYERS, MONEY, lawAccess, lawyersOf, loadTeam, uuidOf } from "@/lib/advocacia-dados";
import { contractBody } from "@/lib/advocacia-textos";
import { BILL_COLS, CONTRACT_COLS, CONTRACT_STATUS, billState, contractKind, feeLine, gaps, type Bill, type Contract } from "@/lib/advocacia";
import { contractStep, saveContractBody } from "@/lib/actions/advocacia";
import { br, firstName } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "@/components/clinica/bits";
import { Act, Badge, Day, Text, type Sp } from "@/components/advocacia/bits";
import { ContractForm } from "@/components/advocacia/Contracts";
import Docs from "@/components/advocacia/Docs";

/** Contrato de honorários: condições, texto, assinatura e cobranças. Assinado não muda mais. */
export default async function ContractPage({ slug, id, sp }: { slug: string; id: string; sp: Sp }) {
  const c = await lawAccess(slug, ["socio", "advogado", "financeiro"]), { s, a, base, supabase } = c, back = `${a}/contratos/${id}`;
  if (!uuidOf(id)) notFound();
  const k = (await supabase.from("law_contracts").select(CONTRACT_COLS).eq("id", id).eq("system_id", s.id).maybeSingle()).data as unknown as Contract | null;
  if (!k) notFound();
  const [people, { data: bl }, text] = await Promise.all([loadTeam(supabase, s.id), supabase.from("law_bills").select(BILL_COLS).eq("contract_id", id).order("due_on").limit(200), k.body ?? contractBody(supabase, s.id, k)]), bills = (bl ?? []) as unknown as Bill[], draft = ["rascunho", "enviado"].includes(k.status), money = c.can(MONEY), v = { system_id: s.id, id, back }, miss = gaps(text), today = todayBR();
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <div className="card"><div className="flex flex-wrap items-center gap-3"><div className="min-w-60 flex-1"><p className="text-sm font-semibold brand-text">Contrato nº {k.number} · {contractKind(k.kind)}</p><h2 className="text-2xl font-bold"><Link href={`${a}/clientes/${k.client_id}`}>{k.law_clients?.name ?? "Cliente"}</Link></h2><p className="mt-1 text-sm text-slate-500">{k.object}</p><p className="mt-2 font-bold">{feeLine(k)}</p>{k.case_id && c.can(LAWYERS) && <Link href={`${a}/processos/${k.case_id}`} className="text-sm brand-text">Processo {k.law_cases?.code}</Link>}</div><Badge t={CONTRACT_STATUS[k.status]} />{k.signed_on && <span className="text-sm text-slate-500">assinado em {br(k.signed_on)}</span>}<Link href={`${base}/imprimir/advocacia?contrato=${id}`} target="_blank" className="btn-outline">Imprimir ou salvar PDF</Link></div>
        {k.close_reason && <p className="mt-2 text-sm text-slate-500">Motivo: {k.close_reason}</p>}
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">{k.status === "rascunho" && <Act action={contractStep} v={{ ...v, step: "enviar" }} className="btn">Marcar como enviado</Act>}{draft && <WhatsAppButton label="Mandar ao cliente" href={waLink(k.law_clients?.phone, `Olá, ${firstName(k.law_clients?.name ?? "")}! O contrato de honorários nº ${k.number} do escritório ${s.name} está pronto.${k.sign_url ? ` Leia e assine aqui: ${k.sign_url}` : " Vou te enviar o arquivo para leitura e assinatura."}`)} />}{draft && money && <form action={contractStep} className="flex flex-wrap items-end gap-2"><Hidden v={{ ...v, step: "assinar" }} /><Day name="date" label="Assinado em" value={today} /><button className="btn">Marcar assinado e criar cobranças</button></form>}
          {k.status === "assinado" && money && <>{k.kind === "mensal" && <Act action={contractStep} v={{ ...v, step: "mensalidades" }} className="btn-outline">Criar mais 12 mensalidades</Act>}{k.kind === "hora" && <form action={contractStep} className="flex flex-wrap items-end gap-2"><Hidden v={{ ...v, step: "horas" }} /><Day name="until" label="Cobrar horas até" value={today} /><Day name="due_on" label="Vencimento" value={today} /><button className="btn">Cobrar horas</button></form>}</>}
          {["rascunho", "enviado", "assinado"].includes(k.status) && money && <details><summary className="cursor-pointer text-sm font-semibold brand-text">Encerrar ou cancelar</summary><form action={contractStep} className="mt-2 flex flex-wrap items-end gap-2"><Hidden v={v} /><Text name="reason" label="Motivo" max={300} />{k.status === "assinado" && <button name="step" value="encerrar" className="btn-outline">Encerrar</button>}<input type="hidden" name="step" value="cancelar" /><ConfirmButton message="Cancelar o contrato? As cobranças em aberto dele somem.">Cancelar contrato</ConfirmButton></form></details>}</div></div>
      {draft && <details className="card"><summary className="cursor-pointer font-bold">Mudar condições</summary><div className="mt-4"><ContractForm systemId={s.id} back={back} k={k} clients={[]} cases={[]} people={lawyersOf(people)} pick={money} /></div></details>}
      {miss.length > 0 && draft && <div className="card text-sm"><b>Falta completar ({miss.length})</b><p className="mt-2 flex flex-wrap gap-2">{miss.map((g) => <span key={g} className="badge bg-amber-100 text-amber-700">{g}</span>)}</p><p className="mt-2 text-slate-500">Complete no cadastro do cliente ou em Configurações, ou escreva direto no texto.</p></div>}
      <div className="card space-y-3"><h3 className="font-bold">Texto do contrato</h3>{draft ? <form action={saveContractBody} className="space-y-3"><Hidden v={v} /><p className="text-sm text-slate-500">Modelo de partida: um advogado precisa revisar antes de enviar. Para mudar o texto de todos os próximos, edite o modelo em <Link href={`${a}/modelos?t=modelos`} className="brand-text">Modelos</Link>.</p><textarea name="body" rows={20} defaultValue={text} aria-label="Texto do contrato" className="input leading-relaxed" /><Text name="sign_url" label="Link do seu serviço de assinatura digital (opcional)" max={500} value={k.sign_url} placeholder="https://" /><div className="flex flex-wrap gap-2"><button className="btn">Salvar texto</button>{k.body && <button name="do" value="refazer" className="btn-outline">Refazer pelo modelo</button>}</div></form> : <p className="max-h-[480px] overflow-y-auto whitespace-pre-line text-sm leading-relaxed">{text}</p>}</div>
      {money && <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Cobranças deste contrato</h3>{!bills.length && <Empty>{draft ? "As cobranças nascem quando o contrato é assinado." : "Nenhuma cobrança."}</Empty>}{bills.map((b) => <div key={b.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5"><b className="min-w-52 flex-1">{b.title}</b><b>{brl(b.paid_cents ?? b.amount_cents)}</b><Badge t={billState(b)} /></div>)}</div>}
      <Docs supabase={supabase} systemId={s.id} back={back} link={{ contract_id: id }} canDelete={c.can(LAWYERS)} />
    </div>
  );
}
