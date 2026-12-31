import Link from "next/link";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { allRows, loadSettings } from "@/lib/estudio-dados";
import { addDays, br, brShort, chargeState, firstName, lateAmount } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { saveStudioSettings } from "@/lib/actions/estudio";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import { isGym } from "@/lib/musculacao";
import Flash from "@/components/estudio/Flash";
import PayTuition from "@/components/estudio/PayTuition";

type C = { id: string; status: string; due_on: string; amount_cents: number; paid_cents: number | null; paid_on: string | null; student_id: string; students: { name: string; phone: string | null } | null; enrollments: { plan_name: string } | null };

export default async function Mensalidades({ params, searchParams }: PageProps<"/s/[slug]/admin/mensalidades">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams;
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR(), mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(sp.mes)) ? one(sp.mes) : today.slice(0, 7);
  const first = `${mes}-01`, last = addDays(addDays(first, 32).slice(0, 8) + "01", -1);
  const f = ["atraso", "abertas", "pagas"].includes(one(sp.f)) ? one(sp.f) : "";
  const cols = "id, status, due_on, amount_cents, paid_cents, paid_on, student_id, students(name, phone), enrollments(plan_name)";
  const [month, late, cfg] = await Promise.all([
    allRows<C>((x, y) => supabase.from("tuition_charges").select(cols).eq("system_id", s.id).neq("status", "canceled").gte("due_on", first).lte("due_on", last).order("due_on").order("id").range(x, y)),
    allRows<C>((x, y) => supabase.from("tuition_charges").select(cols).eq("system_id", s.id).eq("status", "open").lt("due_on", today).order("due_on").order("id").range(x, y)),
    loadSettings(supabase, s.id),
  ]);
  const paid = month.filter((c) => c.status === "paid"), open = month.filter((c) => c.status === "open" && c.due_on >= today);
  const owed = late.reduce((t, c) => t + lateAmount(c.amount_cents, c.due_on, cfg, today), 0);
  const total = month.reduce((t, c) => t + c.amount_cents, 0), lateMonth = month.filter((c) => c.status === "open" && c.due_on < today).reduce((t, c) => t + c.amount_cents, 0);
  const list = f === "atraso" ? late : f === "abertas" ? open : f === "pagas" ? paid : month;
  const link = `${systemUrl(s.slug)}/mensalidades`, back = `${a}/mensalidades?mes=${mes}&f=${f}`;
  const tabs: [string, string, number][] = [["", "Todas do mês", month.length], ["atraso", "Atrasadas (todas)", late.length], ["abertas", "A vencer", open.length], ["pagas", "Pagas", paid.length]];
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[["Previsto no mês", brl(total), `${month.length} mensalidades`], ["Recebido", brl(paid.reduce((t, c) => t + (c.paid_cents ?? 0), 0)), `${paid.length} pagas`], ["Atrasado hoje", brl(owed), `${late.length} em aberto, com multa e juros`], ["Inadimplência do mês", total ? `${Math.round((lateMonth / total) * 100)}%` : "0%", "do valor previsto já venceu sem pagar"]].map(([l, v, h]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form className="flex gap-2"><input type="hidden" name="f" value={f} /><input type="month" name="mes" aria-label="Mês" defaultValue={mes} className="input w-44 py-1.5" /><button className="btn-outline py-1.5">Ver mês</button></form>
        {tabs.map(([k, l, n]) => <Link key={k} href={`?mes=${mes}&f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l} <span className="opacity-70">{n}</span></Link>)}
      </div>
      <div className="card divide-y divide-slate-100 p-0">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">{f === "atraso" ? "Ninguém em atraso. 🎉" : "Nenhuma mensalidade aqui. Elas nascem sozinhas quando " + (isGym(s.niche_slug) ? "a pessoa assina um plano no app." : "você matricula um aluno.")}</p>}
        {list.map((c) => {
          const [l, t] = chargeState(c, today), isLate = c.status === "open" && c.due_on < today, v = lateAmount(c.amount_cents, c.due_on, cfg, today), n = firstName(c.students?.name ?? "");
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-3 p-3 sm:px-5">
              <Link href={`${a}/alunos/${c.student_id}?aba=matricula`} className="min-w-40 flex-1"><p className="truncate font-semibold">{c.students?.name}</p><p className="text-xs text-slate-500">{c.enrollments?.plan_name} · {c.paid_on ? `paga em ${br(c.paid_on)}` : `vence ${br(c.due_on)}`}</p></Link>
              <span className={`badge ${t}`}>{l}</span>
              <b className="w-24 text-right">{brl(c.status === "paid" ? c.paid_cents ?? 0 : isLate ? v : c.amount_cents)}</b>
              {c.status === "open" && <WhatsAppButton compact label="Cobrar" href={waLink(c.students?.phone, isLate ? `Oi, ${n}! Tudo bem? A mensalidade da ${s.name} que venceu dia ${brShort(c.due_on)} ainda está em aberto (${brl(v)} hoje). Consegue acertar? Se já pagou, me avisa 🙏 ${link}` : `Oi, ${n}! Lembrando da mensalidade da ${s.name}: ${brl(c.amount_cents)}, vence dia ${brShort(c.due_on)}. ${link}`)} />}
              <PayTuition systemId={s.id} back={back} charge={c} cfg={cfg} />
            </div>
          );
        })}
      </div>
      <form action={saveStudioSettings} className="card grid gap-3 sm:grid-cols-4"><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={back} />
        <div className="sm:col-span-4"><h2 className="font-bold">Regras de cobrança e acesso</h2><p className="text-sm text-slate-500">{s.payments_enabled ? "Pagamento online ligado: quem assina paga pelo app e a baixa é automática." : <>Hoje a baixa é manual. Para receber online com baixa automática, ative os pagamentos em <Link href={`${a}/configuracoes`} className="underline">Configurações</Link>.</>}</p></div>
        {([["late_fee_pct", "Multa por atraso (%)"], ["interest_month_pct", "Juros por mês (%)"], ["tolerance_days", "Tolerância (dias)"], ["assessment_days", "Avaliar a cada (dias)"]] as const).map(([k, l]) => k === "assessment_days" && isGym(s.niche_slug) ? <input key={k} type="hidden" name={k} value={cfg[k]} /> : <div key={k}><label className="label">{l}</label><input name={k} inputMode="decimal" defaultValue={String(Number(cfg[k])).replace(".", ",")} className="input" /></div>)}
        <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="block_overdue" defaultChecked={cfg.block_overdue} /> {isGym(s.niche_slug) ? "Considerar atrasado depois da tolerância (quem pode treinar fica em Configurações)" : "Bloquear check-in e reserva de aula depois da tolerância"}</label>
        <button className="btn">Salvar regras</button>
      </form>
    </div>
  );
}
