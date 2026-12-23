import Link from "next/link";
import { MONEY, lawAccess, lawSettings } from "@/lib/advocacia-dados";
import { BILL_COLS, billLate, type Bill } from "@/lib/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import { BillRow } from "@/components/advocacia/Bills";

/** Cobranças: o que vence, o que atrasou, Pix pronto, link de pagamento e baixa. */
export default async function Cobrancas({ params, searchParams }: PageProps<"/s/[slug]/admin/cobrancas">) {
  const c = await lawAccess((await params).slug, MONEY), { s, a, base, supabase } = c, sp = await searchParams, f = one(sp.f) || "abertas", q = one(sp.q).trim().toLowerCase(), today = todayBR(), back = `${a}/cobrancas?f=${f}`;
  const [open, { data: done }, st, { data: due }] = await Promise.all([allRows<Bill>((x, y) => supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).eq("dir", "in").is("paid_on", null).eq("canceled", false).order("due_on").order("id").range(x, y) as never), supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).eq("dir", "in").or("paid_on.not.is.null,canceled.eq.true").order("paid_on", { ascending: false, nullsFirst: false }).limit(200), lawSettings(supabase, s.id), supabase.rpc("law_queue", { p_system: s.id })]);
  const late = open.filter((b) => b.due_on < today), week = open.filter((b) => b.due_on >= today && b.due_on <= addDays(today, 7)), auto = ((due ?? []) as { kind: string }[]).filter((d) => d.kind.startsWith("honorario")).length, list = (f === "atrasadas" ? late : f === "recebidas" ? ((done ?? []) as unknown as Bill[]) : f === "todas" ? open : [...late, ...open.filter((b) => b.due_on >= today && b.due_on <= addDays(today, 30))]).filter((b) => !q || `${b.title} ${b.law_clients?.name ?? ""}`.toLowerCase().includes(q));
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Atrasado", brl(late.reduce((t, b) => t + billLate(b, st), 0)), `${late.length} em aberto, com multa e juros`], ["Vence em 7 dias", brl(week.reduce((t, b) => t + b.amount_cents, 0)), `${week.length} cobranças`], ["Total a receber", brl(open.reduce((t, b) => t + b.amount_cents, 0)), `${open.length} cobranças`], ["Mensagens prontas", String(auto), "avisos de vencimento e atraso"]]} />
      <div className="card flex flex-wrap items-center gap-3 text-sm"><span className="min-w-60 flex-1"><b>Cobrança automática</b><span className="block text-slate-500">O sistema junta os avisos de vencimento e de atraso com o texto e o Pix prontos, e repete até pagar. {st.pix_key ? "" : "Cadastre a chave Pix em Configurações. "}{s.payments_enabled ? "O pagamento online está ligado: crie o link em cada cobrança." : "Para boleto, cartão e baixa sozinha, o dono liga a conta do Asaas em Configurações."}</span></span><Link href={`${a}/mensagens`} className="btn">Enviar avisos</Link></div>
      <div className="flex flex-wrap items-center gap-3"><Tabs on={f} items={[["abertas", "Atrasadas e próximos 30 dias", "?f=abertas"], ["atrasadas", `Atrasadas (${late.length})`, "?f=atrasadas"], ["todas", "Todas em aberto", "?f=todas"], ["recebidas", "Recebidas", "?f=recebidas"]]} /><form className="flex min-w-60 flex-1 gap-2"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={one(sp.q)} placeholder="Cliente ou descrição" aria-label="Buscar" className="input" /><button className="btn-outline">Buscar</button></form></div>
      <div className="card p-0">{!list.length && <Empty>Nenhuma cobrança aqui. Elas nascem dos contratos assinados ou em Honorários.</Empty>}{list.slice(0, 150).map((b) => <BillRow key={b.id} b={b} systemId={s.id} a={a} base={base} back={back} st={st} firm={s.name} online={s.payments_enabled} />)}</div>
    </div>
  );
}
