import { currentStudent } from "@/lib/aluno";
import { loadSettings } from "@/lib/estudio-dados";
import { br, chargeState, lateAmount } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { joinPlan } from "@/lib/actions/musculacao";
import { isGym } from "@/lib/musculacao";
import Flash from "@/components/estudio/Flash";
import NoStudent from "@/components/estudio/NoStudent";
import PayOnline from "@/components/estudio/PayOnline";

export default async function MinhasMensalidades({ params, searchParams }: PageProps<"/s/[slug]/mensalidades">) {
  const { s, base, supabase, me } = await currentStudent((await params).slug, "/mensalidades");
  const gym = isGym(s.niche_slug);
  if (!me) return <NoStudent gym={gym} />;
  await supabase.rpc("studio_routine", { p_system: s.id });
  const [{ data: enr }, { data: charges }, cfg] = await Promise.all([
    supabase.from("enrollments").select("plan_name, price_cents, due_day, starts_on, ends_on, auto_renew, weekly_limit").eq("student_id", me.id).eq("status", "active").maybeSingle(),
    supabase.from("tuition_charges").select("id, status, due_on, amount_cents, paid_cents, paid_on, payment_url").eq("student_id", me.id).neq("status", "canceled").order("due_on").limit(200),
    loadSettings(supabase, s.id),
  ]);
  const { data: plans } = gym && !enr ? await supabase.from("client_plans").select("id, name, price_cents, duration_months, benefits").eq("system_id", s.id).eq("active", true).eq("kind", "plano").order("duration_months") : { data: null };
  const today = todayBR(), open = (charges ?? []).filter((c) => c.status === "open"), paid = (charges ?? []).filter((c) => c.status === "paid").reverse();
  const wa = waLink(s.whatsapp, `Olá! Sou ${me.name} e quero falar sobre a minha mensalidade.`);
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <div className="hero-grad rounded-3xl border border-slate-200 p-6">
        {enr ? <><p className="text-sm text-slate-500">Seu plano</p><h2 className="text-2xl font-bold">{enr.plan_name}</h2><p className="mt-1 text-slate-600">{brl(enr.price_cents)} por mês, todo dia {enr.due_day}. {enr.auto_renew ? "Renova sozinho em" : "Vale até"} {br(enr.ends_on)}.</p></> : <><h2 className="text-2xl font-bold">{gym ? "Escolha o seu plano" : "Você ainda não tem matrícula ativa"}</h2><p className="mt-1 text-slate-600">{gym && plans?.length ? "Treino montado, exercícios explicados e suas cargas guardadas." : "Fale com a equipe para escolher o seu plano."}</p></>}
        {wa && <a href={wa} target="_blank" className="btn-outline mt-4 inline-flex">Falar no WhatsApp</a>}
      </div>
      {!!plans?.length && <div className="grid gap-4 md:grid-cols-3">{plans.map((p) => (
        <form key={p.id} action={joinPlan} className="card flex flex-col"><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="plan_id" value={p.id} /><input type="hidden" name="back" value={`${base}/mensalidades`} />
          <h3 className="font-bold">{p.name}</h3><p className="mt-1 text-2xl font-extrabold">{brl(p.price_cents)}<span className="text-sm font-medium text-slate-500">/mês</span></p><p className="text-xs text-slate-500">{p.duration_months === 1 ? "Mês a mês" : `Contrato de ${p.duration_months} meses`}</p>
          <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">{(p.benefits as string[]).map((b) => <li key={b}>✓ {b}</li>)}</ul><button className="btn mt-4 w-full">Assinar</button></form>))}</div>}
      <section className="card"><h3 className="mb-2 font-bold">Em aberto</h3>
        {!open.length && <p className="text-sm text-slate-500">Nada em aberto. Tudo certo! 🎉</p>}
        {open.map((c, i) => { const [l, t] = chargeState(c, today); return (
          <div key={c.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3"><div className="min-w-32 flex-1"><p className="font-semibold">{brl(lateAmount(c.amount_cents, c.due_on, cfg, today))}</p><p className="text-xs text-slate-500">vence {br(c.due_on)}{c.due_on < today ? ", com multa e juros" : ""}</p></div><span className={`badge ${t}`}>{l}</span>{s.payments_enabled && (i === 0 || c.due_on <= today) && <PayOnline id={c.id} hasLink={!!c.payment_url} />}</div>); })}
        {open.length > 0 && !s.payments_enabled && <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">O pagamento é combinado direto com a equipe.</p>}
      </section>
      {paid.length > 0 && <section className="card"><h3 className="mb-2 font-bold">Pagas</h3>{paid.map((c) => <p key={c.id} className="flex justify-between border-t border-slate-100 py-2.5 text-sm"><span>{br(c.due_on)}</span><span className="text-slate-500">{brl(c.paid_cents ?? c.amount_cents)} em {br(c.paid_on!)}</span></p>)}</section>}
    </div>
  );
}
