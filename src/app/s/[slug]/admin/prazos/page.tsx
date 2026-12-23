import { CASES, caseTeam, lawAccess, lawSettings, loadCases, loadTeam } from "@/lib/advocacia-dados";
import { DEADLINE_COLS, HOLIDAYS_NATIONAL, type Deadline } from "@/lib/advocacia";
import { saveHoliday } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, br, isDate } from "@/lib/estudio";
import { WEEKDAYS, todayBR } from "@/lib/format";
import { weekdayOf } from "@/lib/estudio";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import { Act, Choice, Day, DeadlineRow, People, Text, casesList, type Sp } from "@/components/advocacia/bits";
import DeadlineForm from "@/components/advocacia/DeadlineForm";

type Calc = { published: string; starts_on: string; due_on: string; internal_on: string };
const long = (d: string) => `${WEEKDAYS[weekdayOf(d)].toLowerCase()}, ${br(d)}`;
/** Controle de prazos: o que vence, a calculadora e os dias sem expediente. */
export default async function Prazos({ params, searchParams }: PageProps<"/s/[slug]/admin/prazos">) {
  const c = await lawAccess((await params).slug, CASES), { s, a, supabase } = c, sp: Sp = await searchParams, f = one(sp.f) || "abertos", who = one(sp.professional_id), today = todayBR(), back = `${a}/prazos?f=${f}${who ? `&professional_id=${who}` : ""}`, base = one(sp.base), days = Math.min(365, Math.max(0, Number(one(sp.dias)) || 0)), calc = isDate(base) && days > 0;
  const [open, { data: done }, cases, people, { data: hol }, st, { data: res }] = await Promise.all([
    allRows<Deadline>((x, y) => supabase.from("law_deadlines").select(DEADLINE_COLS).eq("system_id", s.id).eq("status", "aberto").order("due_on").order("id").range(x, y) as never), supabase.from("law_deadlines").select(DEADLINE_COLS).eq("system_id", s.id).neq("status", "aberto").order("done_at", { ascending: false, nullsFirst: false }).limit(100), loadCases(supabase, s.id, true), loadTeam(supabase, s.id),
    supabase.from("law_holidays").select("day, name").eq("system_id", s.id).gte("day", today).order("day").limit(100), lawSettings(supabase, s.id), calc ? supabase.rpc("law_calc", { p_system: s.id, p_base: base, p_basis: one(sp.contar) === "intimacao" ? "intimacao" : "disponibilizacao", p_days: days, p_mode: one(sp.modo) === "corridos" ? "corridos" : "uteis", p_recess: one(sp.recesso) !== "nao" }) : Promise.resolve({ data: null }),
  ]);
  const mine = (d: Deadline) => !who || d.professional_id === who, live = open.filter(mine), late = live.filter((d) => d.due_on < today), now = live.filter((d) => d.due_on === today), week = live.filter((d) => d.due_on > today && d.due_on <= addDays(today, 7)), list = f === "feitos" ? ((done ?? []) as unknown as Deadline[]).filter(mine) : f === "atrasados" ? late : f === "hoje" ? now : f === "semana" ? [...now, ...week] : live, r = (res as Calc[] | null)?.[0];
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Vencem hoje", String(now.length)], ["Próximos 7 dias", String(week.length)], ["Passaram da data", String(late.length), late.length ? "confira agora" : "tudo em dia"], ["Abertos", String(live.length), `${cases.length} processos em andamento`]]} />
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo prazo</summary><div className="mt-4"><DeadlineForm systemId={s.id} back={back} people={caseTeam(people)} cases={casesList(cases)} /></div></details>
      <div className="flex flex-wrap items-center gap-3"><Tabs on={f} items={[["abertos", "Abertos", "?f=abertos"], ["hoje", `Hoje (${now.length})`, "?f=hoje"], ["semana", "Semana", "?f=semana"], ["atrasados", `Passaram (${late.length})`, "?f=atrasados"], ["feitos", "Resolvidos", "?f=feitos"]]} /><form className="flex gap-2"><input type="hidden" name="f" value={f} /><People list={caseTeam(people)} value={who} empty="Todos" /><button className="btn-outline">Filtrar</button></form></div>
      <div className="card p-0">{!list.length && <Empty>{f === "feitos" ? "Nenhum prazo resolvido ainda." : "Nenhum prazo aqui."}</Empty>}{list.slice(0, 200).map((d) => <DeadlineRow key={d.id} d={d} systemId={s.id} a={a} back={back} />)}</div>
      <div className="grid gap-5 lg:grid-cols-2"><form className="card grid gap-3 sm:grid-cols-2" id="calculadora"><h3 className="font-bold sm:col-span-2">Calculadora de prazo</h3><Choice name="contar" label="Contar a partir de" list={[["disponibilizacao", "Saiu no diário em"], ["intimacao", "Intimação feita em"]]} value={one(sp.contar) || "disponibilizacao"} /><Day name="base" label="Data" value={base || today} required /><Field label="Dias"><input type="number" name="dias" min={1} max={365} defaultValue={days || 15} className="input" /></Field><Choice name="modo" label="Contagem" list={[["uteis", "Dias úteis"], ["corridos", "Dias corridos"]]} value={one(sp.modo) || "uteis"} /><Choice name="recesso" label="Recesso de 20/12 a 20/01" list={[["sim", "Para a contagem"], ["nao", "Não para"]]} value={one(sp.recesso) || "sim"} /><button className="btn self-end">Calcular</button>
          {r && <div className="rounded-xl border border-slate-200 p-4 text-sm sm:col-span-2" role="status">{one(sp.contar) !== "intimacao" && <p>Publicação considerada em {long(r.published)}</p>}<p>Primeiro dia da conta: {long(r.starts_on)}</p><p className="mt-1 text-lg font-bold">Vence em {long(r.due_on)}</p><p className="text-slate-500">Data interna sugerida: {long(r.internal_on)}</p></div>}<p className="text-xs text-slate-500 sm:col-span-2">A conta é um apoio. O advogado confere no tribunal, porque suspensões locais e indisponibilidade do sistema mudam o vencimento.</p></form>
        <div className="card space-y-3"><h3 className="font-bold">Dias sem expediente</h3><p className="text-sm text-slate-500">Fins de semana e feriados nacionais já contam: {HOLIDAYS_NATIONAL}. Aqui entram os do seu tribunal e da sua cidade.</p>{c.can(["socio"]) && <><form action={saveHoliday} className="flex flex-wrap items-end gap-2"><Hidden v={{ system_id: s.id, back }} /><Day name="day" label="Dia" required /><Text name="name" label="Motivo" required max={80} className="flex-1" /><button className="btn">Incluir</button></form><Act action={saveHoliday} v={{ system_id: s.id, back, do: "moveis" }} className="btn-outline">Incluir Carnaval, Corpus Christi e Dia da Justiça</Act></>}
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm">{!hol?.length && <li className="py-2 text-slate-500">Nenhum dia local cadastrado.</li>}{hol?.map((h) => <li key={h.day} className="flex items-center gap-3 py-2"><b>{br(h.day)}</b><span className="flex-1">{h.name}</span>{c.can(["socio"]) && <Act action={saveHoliday} v={{ system_id: s.id, back, day: h.day, do: "apagar" }}>Tirar</Act>}</li>)}</ul><p className="text-xs text-slate-500">Margem interna de {st.margin_days} dias úteis antes do vencimento. O dono muda em Configurações.</p></div></div>
    </div>
  );
}
