import type { Bill, LawSettings } from "@/lib/advocacia";
import { billKind, billLate, billPix, billState } from "@/lib/advocacia";
import { billStep, onlineBill, saveBill } from "@/lib/actions/advocacia";
import { br, firstName } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { PAY_METHODS, waLink } from "@/lib/whatsapp";
import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import { Hidden } from "@/components/clinica/bits";
import { Money } from "@/components/imobiliaria/bits";
import { Act, Badge, Choice, Day, Text } from "@/components/advocacia/bits";

/** Um valor a receber ou a pagar: cobrar, dar baixa, corrigir ou desfazer. */
export function BillRow({ b, systemId, back, base, a, st, firm, online }: { b: Bill; systemId: string; back: string; base: string; a: string; st: LawSettings; firm: string; online?: boolean }) {
  const open = !b.paid_on && !b.canceled, late = open && b.due_on < todayBR(), total = b.dir === "in" && open ? billLate(b, st) : b.amount_cents, v = { system_id: systemId, id: b.id, back }, pix = b.dir === "in" && open ? billPix(st, firm, b, total) : null;
  const text = `Olá, ${firstName(b.law_clients?.name ?? "")}! Aqui é do escritório ${firm}. ${b.title}, no valor de ${brl(total)}, ${late ? `venceu em ${br(b.due_on)} e segue em aberto` : `vence em ${br(b.due_on)}`}.${b.payment_url ? ` Pague por aqui: ${b.payment_url}` : pix ? `\nPix copia e cola: ${pix}` : ""}`;
  return (
    <article className="border-t border-slate-100 p-3 text-sm sm:px-5"><div className="flex flex-wrap items-center gap-3"><span className="min-w-52 flex-1"><b>{b.title}</b><span className="block text-xs text-slate-500">{[b.law_clients?.name, billKind(b.kind), b.law_cases?.code].filter(Boolean).join(" · ")}</span></span><span className="text-right"><b>{brl(b.paid_cents ?? total)}</b>{total !== b.amount_cents && <span className="block text-xs text-slate-500">{brl(b.amount_cents)} mais multa e juros</span>}</span><Badge t={billState(b)} />{b.dir === "in" && open && b.law_clients && <WhatsAppButton label="Cobrar" href={waLink(b.law_clients.phone, text)} />}{b.dir === "in" && b.paid_on && <Link href={`${base}/imprimir/advocacia?recibo=${b.id}`} target="_blank" className="text-xs font-semibold brand-text">Recibo</Link>}{b.settle_id && b.kind === "repasse" && <Link href={`${base}/imprimir/advocacia?prestacao=${b.settle_id}`} target="_blank" className="text-xs font-semibold brand-text">Prestação de contas</Link>}</div>
      <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold brand-text">{open ? (b.dir === "in" ? "Receber ou mudar" : "Pagar ou mudar") : "Mais opções"}</summary><div className="mt-3 space-y-3">{open ? <>
        <form action={billStep} className="grid gap-2 sm:grid-cols-5"><Hidden v={{ ...v, step: "pagar" }} /><Money name="paid" label={b.dir === "in" ? "Valor recebido" : "Valor pago"} value={total} required /><Choice name="method" label="Forma" list={PAY_METHODS} value="pix" /><Day name="date" label="Dia" value={todayBR()} /><Choice name="rest" label="Se for menos que o total" list={[["restante", "Deixar o restante em aberto"], ["desconto", "Dar desconto"]]} value="restante" /><button className="btn self-end">{b.dir === "in" ? "Dar baixa" : "Pagar"}</button></form>
        <form action={saveBill} className="grid gap-2 sm:grid-cols-5"><Hidden v={{ ...v, kind: b.kind }} /><Text name="title" label="Descrição" value={b.title} max={160} required className="sm:col-span-2" /><Money name="amount" label="Valor" value={b.amount_cents} required /><Day name="due_on" label="Vencimento" value={b.due_on} required /><button className="btn-outline self-end">Salvar</button></form>
        <div className="flex flex-wrap gap-2">{pix && <CopyButton text={pix} label="Copiar Pix" />}{b.dir === "in" && online && (b.payment_url ? <CopyButton text={b.payment_url} label="Copiar link de pagamento" /> : <Act action={onlineBill} v={v}>Criar link de pagamento</Act>)}{b.kind === "custas" && b.client_id && !b.reimbursed && <Act action={billStep} v={{ ...v, step: "reembolsar" }}>Cobrar do cliente</Act>}<Act action={billStep} v={{ ...v, step: "cancelar" }} sure="Cancelar esse valor?">Cancelar</Act></div></>
        : <div className="flex flex-wrap gap-2">{b.kind === "custas" && b.client_id && !b.reimbursed && !b.canceled && <Act action={billStep} v={{ ...v, step: "reembolsar" }}>Cobrar do cliente</Act>}{b.reimbursed && <span className="text-xs text-slate-500">Já cobrada do cliente.</span>}{b.canceled ? <Act action={billStep} v={{ ...v, step: "reabrir" }}>Reabrir</Act> : <Act action={billStep} v={{ ...v, step: "estornar" }} sure="Desfazer a baixa? O lançamento sai do caixa.">Desfazer baixa</Act>}{b.case_id && <Link href={`${a}/clientes/${b.client_id}`} className="text-xs brand-text">Ver cliente</Link>}</div>}</div></details></article>
  );
}
