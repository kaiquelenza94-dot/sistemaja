import { ALL, CASES, activeOf, lawAccess, loadCases, loadTeam } from "@/lib/advocacia-dados";
import { TASK_COLS, TASK_STATUS, type Task } from "@/lib/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Kpis } from "@/components/clinica/bits";
import { KitForm, People, TaskCard, TaskForm, casesList } from "@/components/advocacia/bits";

/** Quadro de tarefas. Começa mostrando as da própria pessoa. */
export default async function Tarefas({ params, searchParams }: PageProps<"/s/[slug]/admin/tarefas">) {
  const c = await lawAccess((await params).slug, ALL), { s, a, supabase } = c, sp = await searchParams, today = todayBR(), who = sp.professional_id === undefined ? (c.me && !c.owner ? c.me.id : "") : one(sp.professional_id), back = `${a}/tarefas?professional_id=${who}`, week = new Date(`${addDays(today, -7)}T00:00:00-03:00`).toISOString();
  const [all, people, cases] = await Promise.all([allRows<Task>((x, y) => supabase.from("law_tasks").select(TASK_COLS).eq("system_id", s.id).or(`status.neq.feito,done_at.gte.${week}`).order("due_on", { nullsFirst: false }).order("id").range(x, y) as never), loadTeam(supabase, s.id), c.can(CASES) ? loadCases(supabase, s.id, true) : Promise.resolve([])]);
  const list = all.filter((t) => !who || t.professional_id === who), open = list.filter((t) => t.status !== "feito"), name = new Map(people.map((p) => [p.id, p.name])), rank = ["urgente", "alta", "normal", "baixa"], options = casesList(cases);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["A fazer", String(open.length), who ? `de ${name.get(who) ?? "quem você escolheu"}` : "de toda a equipe"], ["Para hoje", String(open.filter((t) => t.due_on === today).length)], ["Atrasadas", String(open.filter((t) => t.due_on && t.due_on < today).length)], ["Concluídas em 7 dias", String(list.length - open.length)]]} />
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Nova tarefa</summary><div className="mt-4 space-y-5"><TaskForm systemId={s.id} back={back} people={activeOf(people)} cases={options} auto={c.can(["socio", "advogado", "secretaria"])} />{c.can(["socio", "advogado", "estagiario", "secretaria"]) && <KitForm systemId={s.id} back={back} cases={options} people={activeOf(people)} />}</div></details>
      <form className="flex max-w-md gap-2"><People list={activeOf(people)} value={who} empty="Toda a equipe" /><button className="btn-outline">Filtrar</button></form>
      <div className="flex gap-4 overflow-x-auto pb-3">{TASK_STATUS.map(([k, l]) => { const col = list.filter((t) => t.status === k).sort((x, y) => rank.indexOf(x.priority) - rank.indexOf(y.priority) || (x.due_on ?? "9").localeCompare(y.due_on ?? "9")); return <section key={k} className="w-80 shrink-0 space-y-3 xl:w-auto xl:flex-1"><h3 className="flex justify-between text-sm font-bold"><span>{l}</span><span className="text-slate-400">{col.length}</span></h3>{!col.length && <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}{col.slice(0, 60).map((t) => <TaskCard key={t.id} t={t} systemId={s.id} a={a} back={back} who={name.get(t.professional_id ?? "")} />)}</section>; })}</div>
    </div>
  );
}
