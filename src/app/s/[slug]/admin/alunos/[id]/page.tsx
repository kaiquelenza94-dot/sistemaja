import Link from "next/link";
import { notFound } from "next/navigation";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { loadSettings } from "@/lib/estudio-dados";
import { type Assessment, BOOKING, CHECKIN_SOURCE, GOALS, br, chargeState, firstName, hhmm, lateAmount, wording } from "@/lib/estudio";
import { brl, dateTime, todayBR } from "@/lib/format";
import { cancelEnrollment, enroll, renew, saveStudent, toggleAutoRenew } from "@/lib/actions/estudio";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import PayTuition from "@/components/estudio/PayTuition";
import Evolution from "@/components/estudio/Evolution";
import StudentWorkouts from "@/components/estudio/StudentWorkouts";
import { isGym } from "@/lib/musculacao";
import Progress from "@/components/musculacao/Progress";
import StudentAssessments from "@/components/estudio/StudentAssessments";

const TABS: [string, string][] = [["resumo", "Resumo"], ["matricula", "Matrícula e mensalidades"], ["treinos", "Treinos"], ["cargas", "Cargas"], ["avaliacoes", "Avaliação física"], ["presenca", "Presença"], ["cadastro", "Cadastro"]];

export default async function Aluno({ params, searchParams }: PageProps<"/s/[slug]/admin/alunos/[id]">) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const { s, supabase, a } = await studioAdmin(slug);
  const gym = isGym(s.niche_slug), t = wording(gym), tabs = TABS.filter(([k]) => !gym || !["presenca", "treinos"].includes(k)).map(([k, l]) => [k, gym && k === "avaliacoes" ? "Peso e medidas" : gym && k === "cargas" ? "Treinos e cargas" : t(l)]);
  const tab = tabs.some(([k]) => k === sp.aba) ? one(sp.aba) : "resumo";
  await supabase.rpc("studio_routine", { p_system: s.id });
  const [{ data: st }, { data: enrs }, { data: charges }, { data: checks }, { data: books }, { data: plans }, { data: pros }, { data: access }, cfg, { data: trained }] = await Promise.all([
    supabase.from("students").select("*, professionals(name)").eq("system_id", s.id).eq("id", id).maybeSingle(),
    supabase.from("enrollments").select("*").eq("student_id", id).order("created_at", { ascending: false }),
    supabase.from("tuition_charges").select("*").eq("student_id", id).order("due_on"),
    supabase.from("checkins").select("id, at, source, allowed, reason").eq("student_id", id).order("at", { ascending: false }).limit(60),
    supabase.from("class_bookings").select("id, class_date, status, gym_classes(name, starts)").eq("student_id", id).order("class_date", { ascending: false }).limit(60),
    supabase.from("client_plans").select("id, name, price_cents, duration_months").eq("system_id", s.id).eq("active", true).eq("kind", "plano").order("price_cents"),
    supabase.from("professionals").select("id, name").eq("system_id", s.id).order("name"),
    supabase.rpc(gym ? "can_train" : "student_access", { p_student: id }),
    loadSettings(supabase, s.id),
    supabase.from("workout_sessions").select("done_on").eq("student_id", id).order("done_on", { ascending: false }).limit(60),
  ]);
  if (!st) notFound();
  const { data: measures } = gym && tab === "avaliacoes" ? await supabase.from("body_assessments").select("*").eq("student_id", id).order("assessed_on", { ascending: false }).limit(60) : { data: null };
  const today = todayBR(), here = `${a}/alunos/${id}`, back = `${here}?aba=${tab}`;
  const active = (enrs ?? []).find((e) => e.status === "active");
  const ok = (access as { ok: boolean; reason: string | null }[] | null)?.[0];
  const list = charges ?? [];
  const open = list.filter((c) => c.status === "open"), late = open.filter((c) => c.due_on < today);
  const owed = late.reduce((t, c) => t + lateAmount(c.amount_cents, c.due_on, cfg, today), 0);
  const month = (checks ?? []).filter((c) => c.allowed && c.at >= `${today.slice(0, 7)}-01`).length;
  const link = systemUrl(s.slug), invite = `${link}/ativar?c=${st.invite_token}`, n = firstName(st.name);
  const hid = <><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={back} /></>;
  const planOpts = (plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} · {brl(p.price_cents)}/mês · {p.duration_months} {p.duration_months === 1 ? "mês" : "meses"}</option>);

  return (
    <div className="space-y-5">
      <Link href={`${a}/alunos`} className="text-sm text-slate-500 hover:underline">← {t("Alunos")}</Link>
      <Flash sp={sp} />
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{st.name}</h2>
          <p className="text-sm text-slate-500">{[st.phone ?? "Sem telefone", st.goal, st.professionals?.name && `Prof. ${st.professionals.name}`].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex items-center gap-3"><span className={`badge ${ok?.ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{ok?.ok ? "Acesso liberado" : t(ok?.reason ?? "Sem acesso")}</span><WhatsAppButton href={waLink(st.phone, `Oi, ${n}! Aqui é da ${s.name}. `)} /></div>
      </div>
      {st.health_notes && <p className="card border-red-300 text-sm text-red-600"><b>⚠ Atenção:</b> {st.health_notes}</p>}
      <nav className="flex flex-wrap gap-2">{tabs.map(([k, l]) => <Link key={k} href={`${here}?aba=${k}`} className={tab === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}</nav>

      {tab === "resumo" && <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[["Plano", active?.plan_name ?? t("Sem matrícula"), active ? `até ${br(active.ends_on)}` : t("Faça a matrícula na aba ao lado")], ["Em atraso", brl(owed), late.length ? `${late.length} mensalidade(s), já com multa e juros` : "Nada atrasado"],
            gym ? ["Treinos no mês", String(trained?.filter((x) => x.done_on >= `${today.slice(0, 7)}-01`).length ?? 0), trained?.[0] ? `Último: ${br(trained[0].done_on)}` : "Nenhum ainda"] : ["Check-ins no mês", String(month), checks?.[0] ? `Último: ${dateTime(checks[0].at)}` : "Nenhum ainda"], [t("Aluno desde"), br(st.created_at.slice(0, 10)), st.user_id ? "Já usa o app" : "Ainda não ativou o app"]].map(([l, v, h]) => (
            <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>))}
        </div>
        {!st.user_id && (
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><h3 className="font-bold">{gym ? "Convide para o app" : "Convide para o app do aluno"}</h3><p className="text-sm text-slate-500">{gym ? "Treino da semana montado, exercícios explicados e registro de cargas." : "Treino, evolução, reserva de aulas, mensalidades e QR code de entrada."} {t("O convite é só deste aluno e vale uma vez.")}</p></div>
            <div className="flex gap-2"><CopyButton text={invite} label="Copiar convite" /><WhatsAppButton label="Enviar convite" href={waLink(st.phone, `Oi, ${n}! Seu acesso ao app da ${s.name} está pronto: ${gym ? "treino da semana montado, cada exercício explicado e suas cargas" : "treino, evolução, aulas e mensalidades"}. Ative aqui: ${invite}`)} /></div>
          </div>
        )}
        {!gym && <div className="card flex flex-wrap items-center justify-between gap-2 text-sm"><span className="text-slate-500">Código de check-in (o mesmo do QR code do app)</span><b className="font-mono text-lg tracking-widest">{st.checkin_code}</b></div>}
        {st.notes && <div className="card"><h3 className="font-bold">Anotações internas</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-500">{st.notes}</p></div>}
      </>}

      {tab === "matricula" && <>
        {active ? (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-bold">{active.plan_name}</h3><p className="text-sm text-slate-500">{brl(active.price_cents)} por mês, vence dia {active.due_day} · de {br(active.starts_on)} até {br(active.ends_on)}{gym ? "" : active.weekly_limit ? ` · ${active.weekly_limit}x por semana` : " · aulas à vontade"}{active.renewals ? ` · renovado ${active.renewals}x` : ""}</p></div>
              <form action={toggleAutoRenew}>{hid}<input type="hidden" name="id" value={active.id} /><input type="hidden" name="on" value={active.auto_renew ? "0" : "1"} /><button className="btn-outline py-1.5">{active.auto_renew ? "✓ Renova sozinho" : "Ligar renovação automática"}</button></form>
            </div>
            <form action={renew} className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[2fr_1fr_auto]">{hid}<input type="hidden" name="id" value={active.id} />
              <div><label className="label">Renovar com o plano</label><select name="plan_id" defaultValue={active.plan_id ?? ""} className="input">{planOpts}</select></div>
              <div><label className="label">Novo valor (opcional)</label><input name="price" inputMode="decimal" placeholder="Mantém o atual" className="input" /></div>
              <button className="btn self-end">Renovar contrato</button>
            </form>
            <details className="border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold text-red-600">{t("Cancelar matrícula")}</summary>
              <form action={cancelEnrollment} className="mt-2 flex flex-wrap gap-2">{hid}<input type="hidden" name="id" value={active.id} /><input name="reason" placeholder="Motivo (ajuda no relatório)" className="input max-w-sm flex-1" /><ConfirmButton message={t("Cancelar a matrícula? As mensalidades futuras serão canceladas; as vencidas continuam em aberto.")}>Confirmar cancelamento</ConfirmButton></form></details>
          </div>
        ) : (
          <form action={enroll} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{hid}<input type="hidden" name="student_id" value={id} />
            <h3 className="font-bold sm:col-span-2 lg:col-span-4">{t("Nova matrícula")}</h3>
            {!plans?.length && <p className="text-sm text-amber-600 sm:col-span-2 lg:col-span-4">Cadastre um plano primeiro em <Link href={`${a}/planos`} className="underline">Planos</Link>.</p>}
            <div className="sm:col-span-2"><label className="label">Plano</label><select name="plan_id" required className="input">{planOpts}</select></div>
            <div><label className="label">Valor por mês (se combinou outro)</label><input name="price" inputMode="decimal" placeholder="Valor do plano" className="input" /></div>
            <div><label className="label">Começa em</label><input type="date" name="starts_on" defaultValue={today} required className="input" /></div>
            <div><label className="label">Dia do vencimento</label><select name="due_day" defaultValue={Math.min(28, Number(today.slice(8)))} className="input">{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>Dia {i + 1}</option>)}</select></div>
            <label className="flex items-center gap-2 self-end py-2.5 text-sm sm:col-span-2"><input type="checkbox" name="auto_renew" defaultChecked /> Renovar sozinho no fim do contrato</label>
            <button className="btn self-end">{t("Matricular")}</button>
          </form>
        )}
        <div className="card overflow-x-auto p-0"><table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Vencimento</th><th className="p-3">Valor</th><th className="p-3">Situação</th><th className="p-3" /></tr></thead>
          <tbody>{list.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-500">{t("As mensalidades aparecem quando você faz a matrícula.")}</td></tr>}
            {list.map((c) => { const [l, tone] = chargeState(c, today); return (
              <tr key={c.id} className="border-t border-slate-100"><td className="p-3 font-medium">{br(c.due_on)}</td><td className="p-3">{brl(c.paid_cents ?? c.amount_cents)}</td><td className="p-3"><span className={`badge ${tone}`}>{l}</span>{c.paid_on && <span className="ml-2 text-xs text-slate-400">em {br(c.paid_on)}</span>}</td>
                <td className="p-3"><PayTuition systemId={s.id} back={back} charge={c} cfg={cfg} /></td></tr>); })}
          </tbody></table></div>
        {(enrs ?? []).filter((e) => e.status !== "active").length > 0 && <div className="card"><h3 className="mb-2 font-bold">{t("Matrículas anteriores")}</h3>{enrs!.filter((e) => e.status !== "active").map((e) => <p key={e.id} className="border-t border-slate-100 py-2 text-sm text-slate-500">{e.plan_name} · {br(e.starts_on)} a {br(e.canceled_on ?? e.ends_on)} · {e.status === "canceled" ? `cancelada${e.cancel_reason ? `: ${e.cancel_reason}` : ""}` : "encerrada"}</p>)}</div>}
      </>}

      {!gym && tab === "treinos" && <StudentWorkouts supabase={supabase} systemId={s.id} studentId={id} back={back} proId={st.professional_id ?? undefined} />}
      {tab === "cargas" && <Progress supabase={supabase} studentId={id} here={back} ex={one(sp.ex)} />}
      {tab === "avaliacoes" && (gym ? <Evolution list={(measures ?? []) as Assessment[]} mine /> : <StudentAssessments supabase={supabase} systemId={s.id} studentId={id} back={back} proId={st.professional_id ?? undefined} />)}

      {tab === "presenca" && <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><h3 className="mb-2 font-bold">Entradas (check-in)</h3>{!checks?.length && <p className="text-sm text-slate-500">Nenhum check-in ainda.</p>}
          {checks?.map((c) => <p key={c.id} className="flex justify-between gap-2 border-t border-slate-100 py-2 text-sm"><span>{dateTime(c.at)} <span className="text-slate-400">· {CHECKIN_SOURCE[c.source]}</span></span><span className={c.allowed ? "text-emerald-600" : "text-red-600"}>{c.allowed ? (c.reason ?? "Liberado") : c.reason}</span></p>)}</div>
        <div className="card"><h3 className="mb-2 font-bold">Aulas reservadas</h3>{!books?.length && <p className="text-sm text-slate-500">Nenhuma reserva ainda.</p>}
          {books?.map((b) => { const c = b.gym_classes as unknown as { name: string; starts: string } | null; return <p key={b.id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2 text-sm"><span>{br(b.class_date)} {c && hhmm(c.starts)} · {c?.name}</span><span className={`badge ${BOOKING[b.status][1]}`}>{BOOKING[b.status][0]}</span></p>; })}</div>
      </div>}

      {tab === "cadastro" && (
        <form action={saveStudent} className="card grid gap-3 sm:grid-cols-3">{hid}<input type="hidden" name="id" value={id} />
          {([["name", "Nome completo", "text"], ["phone", "WhatsApp", "text"], ["email", "E-mail", "email"], ["cpf", "CPF", "text"], ["birthday", "Nascimento", "date"], ["emergency_contact", "Contato de emergência", "text"]] as const).map(([k, l, t]) => <div key={k}><label className="label">{l}</label><input name={k} type={t} required={k === "name"} defaultValue={st[k] ?? ""} className="input" /></div>)}
          <div><label className="label">Objetivo</label><input name="goal" list="goals" defaultValue={st.goal ?? ""} className="input" /><datalist id="goals">{GOALS.map((g) => <option key={g} value={g} />)}</datalist></div>
          {!gym && <div><label className="label">Professor responsável</label><select name="professional_id" defaultValue={st.professional_id ?? ""} className="input"><option value="">—</option>{(pros ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <div><label className="label">Situação</label><select name="active" defaultValue={st.active ? "on" : "off"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></div>
          <div className="sm:col-span-3"><label className="label">Saúde: lesões, restrições, remédios (aparece em destaque para a equipe)</label><textarea name="health_notes" rows={2} defaultValue={st.health_notes ?? ""} className="input" /></div>
          <div className="sm:col-span-3"><label className="label">{t("Anotações internas (o aluno não vê)")}</label><textarea name="notes" rows={2} defaultValue={st.notes ?? ""} className="input" /></div>
          <button className="btn sm:col-span-3">Salvar cadastro</button>
        </form>
      )}
    </div>
  );
}
