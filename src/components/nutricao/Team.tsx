import Link from "next/link";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lastWeight, loadDay, loadHistory, loadMeasures, loadOverview, loadPlan, loadPrefs, loadReport, loadRoutine, nutriTeam, pickDay } from "@/lib/nutricao-dados";
import { addDays, br, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { systemUrl } from "@/lib/tenant";
import { addToPlan, releaseGoal, removePlanItem, sendMessage } from "@/lib/actions/nutricao";
import { goalLabel, mealLabel, mealsFor, n0, n1, sum, type NutriProfile, type Overview } from "@/lib/nutricao";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis, small } from "@/components/clinica/bits";
import AddFood from "./AddFood";
import { DayNav, EntryRow } from "./Diary";
import FoodsPanel from "./FoodsPanel";
import GoalForm from "./GoalForm";
import { BmiCard, DaySummary, EnergyCard, MicroPanel, TargetCard } from "./bits";
import { AboutView } from "./AboutForm";
import { GoalTiles, HistoryView, periodOf, PeriodTabs, PlanMeal, planTotals } from "./Pages";
import { MeasuresView } from "./fase2/Body";
import { MoveList, RoutineView } from "./fase2/Routine";
import { reportDays, ReportTabs, ReportView } from "./fase2/Reports";
import { GrantCard } from "./fase2/Levels";
import type { MeasureKey } from "@/lib/nutricao-rotina";

type SP = Record<string, string | string[] | undefined>;
type Area = "admin" | "pro";
const QUIET = 3;
/** Dias sem anotar. Nulo para quem ainda não começou ou nunca anotou. */
const quiet = (o: Overview, today: string) => (o.last_day ? diffDays(today, o.last_day) : null);
const ago = (d: number | null) => (d === null ? "ainda não anotou" : d === 0 ? "anotou hoje" : d === 1 ? "anotou ontem" : `há ${d} dias sem anotar`);
const lowProtein = (o: Overview) => !!o.protein_goal && o.avg_protein !== null && Number(o.avg_protein) < o.protein_goal * 0.8;
const first = (n: string) => n.split(" ")[0];
function nudge(o: Overview, today: string, business: string, link: string) {
  const d = quiet(o, today);
  if (!o.started) return `Oi, ${first(o.name)}! Aqui é da ${business}. O seu diário alimentar já está liberado. É só entrar e anotar a primeira refeição: ${link}`;
  if (d === null || d >= QUIET) return `Oi, ${first(o.name)}! Aqui é da ${business}. Vi que faz uns dias que você não anota as refeições. Está tudo bem? Posso ajudar em alguma coisa? ${link}`;
  return `Oi, ${first(o.name)}! Aqui é da ${business}. Dei uma olhada no seu diário e queria conversar com você.`;
}

export async function TeamList({ slug, sp, area }: { slug: string; sp: SP; area: Area }) {
  const c = await nutriTeam(slug, area), all = await loadOverview(c.supabase, c.s.id), today = todayBR(), link = `${systemUrl(c.s.slug)}/diario`;
  const f = typeof sp.f === "string" ? sp.f : "", q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const stopped = (o: Overview) => o.started && (quiet(o, today) ?? 99) >= QUIET, tests: Record<string, (o: Overview) => boolean> = { hoje: (o) => o.last_day === today, sumidos: stopped, proteina: lowProtein, novos: (o) => !o.started };
  const list = all.filter((o) => (tests[f] ?? (() => true))(o) && o.name.toLowerCase().includes(q)), here = `${c.root}/nutricao`;
  const tabs: [string, string][] = [["", "Todos"], ["hoje", "Anotaram hoje"], ["sumidos", `${QUIET} dias sem anotar`], ["proteina", "Proteína baixa"], ["novos", "Ainda não começaram"]];
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <Kpis items={[["Clientes com diário", String(all.filter((o) => o.started).length), `de ${all.length} cadastrados`], ["Anotaram hoje", String(all.filter(tests.hoje).length)], [`${QUIET} dias sem anotar`, String(all.filter(stopped).length), "vale chamar"], ["Proteína baixa", String(all.filter(lowProtein).length), "menos de 80% da meta na semana"]]} />
      <section className="card flex flex-wrap items-center justify-between gap-3 text-sm"><p className="min-w-0 text-slate-500"><b className="text-slate-900">Convide os clientes:</b> envie o link do diário. Quem cria a conta aparece aqui.</p><span className="flex gap-2"><CopyButton text={link} label="Copiar link" className="btn px-3 py-2" /><a href={`https://wa.me/?text=${encodeURIComponent(`Oi! Este é o seu diário alimentar da ${c.s.name}. Crie a sua conta e anote o que comer: ${link}`)}`} target="_blank" rel="noopener" className="btn-outline px-3 py-2">Enviar no WhatsApp</a></span></section>
      <div className="flex flex-wrap items-center gap-2">{tabs.map(([k, l]) => <Link key={k} href={k ? `${here}?f=${k}` : here} className={`${f === k ? "btn" : "btn-outline"} py-2`}>{l}</Link>)}</div>
      <form className="flex gap-2">{f && <input type="hidden" name="f" value={f} />}<input type="search" name="q" defaultValue={q} placeholder="Buscar cliente" aria-label="Buscar cliente" className="input" /><button className="btn-outline">Buscar</button></form>
      <section className="card divide-y divide-slate-100 py-1">
        {!list.length && <Empty>{all.length ? "Ninguém nesta lista." : "Ainda não há clientes. Envie o link acima para o primeiro."}</Empty>}
        {list.map((o) => {
          const d = quiet(o, today), dw = o.weight !== null && o.weight_before !== null ? Number(o.weight) - Number(o.weight_before) : null;
          const info = (
            <>
              <p className="font-semibold text-slate-900">{o.name} {o.started && stopped(o) && <span className="badge ml-1 bg-amber-100 text-amber-700">Sem anotar</span>}{lowProtein(o) && <span className="badge ml-1 bg-amber-100 text-amber-700">Proteína baixa</span>}{!o.started && <span className="badge ml-1 bg-slate-100 text-slate-600">Não começou</span>}</p>
              <p className="text-sm text-slate-500">{o.started ? `${goalLabel(o.goal)} · ${ago(d)} · ${o.days7} de 7 dias` : `Cadastro em ${br(o.joined_at.slice(0, 10))}`}</p>
            </>
          );
          return (
            <div key={o.client_id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3" data-client={o.name}>
              {o.started ? <Link href={`${here}/${o.client_id}`} className="min-w-0 flex-1 basis-56 hover:underline">{info}</Link> : <div className="min-w-0 flex-1 basis-56">{info}</div>}
              {o.started && <p className="text-sm text-slate-500">Proteína <b className="text-slate-900">{o.avg_protein === null ? "-" : n0(Number(o.avg_protein))}</b>{o.protein_goal ? `/${n0(o.protein_goal)}` : ""} g<br />Calorias <b className="text-slate-900">{o.avg_kcal === null ? "-" : n0(Number(o.avg_kcal))}</b>{o.kcal_goal ? `/${n0(o.kcal_goal)}` : ""}</p>}
              {o.started && <p className="w-24 text-sm text-slate-500">{o.weight === null ? "Sem peso" : <><b className="text-slate-900">{n1(Number(o.weight))} kg</b>{dw !== null && <span className="block text-xs">{dw === 0 ? "estável" : `${dw > 0 ? "+" : "−"}${n1(Math.abs(dw))} kg em até 45 dias`}</span>}</>}</p>}
              <WhatsAppButton href={waLink(o.phone, nudge(o, today, c.s.name, link))} compact />
            </div>
          );
        })}
      </section>
      <p className="text-xs text-slate-500">As médias usam os últimos 7 dias completos e só os dias com anotação.</p>
    </div>
  );
}

export async function ClientFile({ slug, id, sp, area }: { slug: string; id: string; sp: SP; area: Area }) {
  const c = await nutriTeam(slug, area), root = `${c.root}/nutricao`, here = `${root}/${id}`;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: me }, { data: p }] = await Promise.all([
    c.supabase.from("nutri_profiles").select("*").eq("system_id", c.s.id).eq("client_id", id).maybeSingle(),
    c.supabase.from("profiles").select("full_name, phone, birthday").eq("id", id).maybeSingle(),
  ]);
  if (!me) notFound();
  const m = me as NutriProfile, name = p?.full_name || "Cliente", TABS: [string, string][] = [["diario", "Diário"], ["plano", "Plano alimentar"], ["metas", "Metas"], ["historico", "Histórico"], ["corpo", "Medidas"], ["rotina", "Treino e sono"], ["relatorio", "Relatório"]], tab = TABS.find(([k]) => k === sp.aba)?.[0] ?? "diario";
  return (
    <div className="space-y-4">
      <Link href={root} className="text-sm text-slate-500 hover:underline">← Acompanhamento</Link>
      <section className="card flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold text-slate-900">{name}</h2><p className="text-sm text-slate-500">{goalLabel(m.goal)}{m.kcal ? ` · meta de ${n0(m.protein ?? 0)} g de proteína e ${n0(m.kcal)} kcal` : " · sem meta definida"}</p></div><WhatsAppButton href={waLink(p?.phone, `Oi, ${first(name)}! Aqui é da ${c.s.name}. `)} /></section>
      <Flash sp={sp} />
      <div className="flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={k === "diario" ? here : `${here}?aba=${k}`} className={`${tab === k ? "btn" : "btn-outline"} py-2`}>{l}</Link>)}</div>
      {tab === "diario" && <DayTab supabase={c.supabase} sid={c.s.id} id={id} m={m} here={here} sp={sp} />}
      {tab === "plano" && <PlanTab supabase={c.supabase} sid={c.s.id} id={id} m={m} back={`${here}?aba=plano`} />}
      {tab === "metas" && <GoalTab supabase={c.supabase} sid={c.s.id} id={id} m={m} birthday={p?.birthday ?? null} back={`${here}?aba=metas`} />}
      {tab === "historico" && <HistoryTab supabase={c.supabase} sid={c.s.id} id={id} m={m} here={here} sp={sp} />}
      {tab === "corpo" && <MeasuresView rows={await loadMeasures(c.supabase, c.s.id, id)} height={m.height_cm ? Number(m.height_cm) : null} pick={(typeof sp.m === "string" ? sp.m : "waist") as MeasureKey} href={(k) => `${here}?aba=corpo&m=${k}`} />}
      {tab === "rotina" && <RoutineTab supabase={c.supabase} sid={c.s.id} id={id} m={m} />}
      {tab === "relatorio" && <ReportTab supabase={c.supabase} sid={c.s.id} id={id} m={m} here={here} sp={sp} />}
    </div>
  );
}
type T = { supabase: SupabaseClient; sid: string; id: string; m: NutriProfile };

async function DayTab({ supabase, sid, id, m, here, sp }: T & { here: string; sp: SP }) {
  const today = todayBR(), day = pickDay(sp.dia), [{ entries, water }, kg] = await Promise.all([loadDay(supabase, sid, id, day), lastWeight(supabase, sid, id)]);
  const who = { sex: m.sex, birthday: m.birthday, today };
  return (
    <>
      <DayNav day={day} today={today} href={(d) => (d === today ? here : `${here}?dia=${d}`)} />
      <DaySummary t={sum(entries)} goals={m} list={entries} who={who} />
      <EnergyCard me={m} kg={kg} birthday={m.birthday} today={today} team />
      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card">{!entries.length ? <Empty>Nada anotado neste dia.</Empty> : mealsFor(entries.map((e) => e.meal)).map(([k, l]) => { const list = entries.filter((e) => e.meal === k), t = sum(list); return list.length > 0 && <div key={k} className="border-t border-slate-100 pt-3 first:border-0 first:pt-0"><h3 className="font-bold text-slate-900">{l} <span className="text-sm font-normal text-slate-500">{n1(t.protein)} g de proteína · {n0(t.kcal)} kcal</span></h3><ul className="divide-y divide-slate-100">{list.map((e) => <EntryRow key={e.id} e={e} />)}</ul></div>; })}<p className="border-t border-slate-100 pt-3 text-sm text-slate-500">Água: <b className="text-slate-900">{n0(water)} ml</b> de {n0(m.water_ml)} ml</p></section>
        <div className="space-y-4"><form action={sendMessage} className="card space-y-3"><Hidden v={{ system_id: sid, client_id: id, back: day === today ? here : `${here}?dia=${day}` }} /><div><h3 className="font-bold text-slate-900">Recado para o cliente</h3><p className="text-sm text-slate-500">Aparece no topo do diário dele até você trocar.</p></div><textarea name="message" rows={5} maxLength={600} defaultValue={m.message ?? ""} aria-label="Recado" placeholder="Ex.: Ótima semana! Vamos caprichar na proteína do café." className="input" /><button className="btn">Publicar recado</button>{m.message && m.message_at && <p className="text-xs text-slate-500">Publicado em {br(new Date(m.message_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}. Para retirar, apague o texto e publique.</p>}</form>
        <BmiCard kg={kg} height={m.height_cm} birthday={m.birthday} today={today} /></div>
      </div>
      <MicroPanel list={entries} who={who} />
    </>
  );
}
async function PlanTab({ supabase, sid, id, m, back }: T & { back: string }) {
  const plan = await loadPlan(supabase, sid, id), t = planTotals(plan);
  return (
    <>
      <DaySummary t={t} goals={m} />
      <p className="text-sm text-slate-500">Soma do plano comparada com a meta. O cliente vê cada refeição e anota com um toque.</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">{mealsFor([...plan.map((p) => p.meal), "pre", "pos"]).map(([k, l]) => { const items = plan.filter((p) => p.meal === k), s = planTotals(items); return <section key={k} className="card" data-meal={k}><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">{l}</h3><p className="text-sm text-slate-500">{items.length ? `${n1(s.protein)} g de proteína · ${n0(s.kcal)} kcal` : "Vazio"}</p></div><AddFood systemId={sid} title={`Plano: ${mealLabel(k)}`} withNote save={addToPlan.bind(null, sid, id, k)} /></div>{items.length > 0 && <PlanMeal items={items} action={(p) => <form action={removePlanItem}><Hidden v={{ id: p.id, back }} /><button className={small} aria-label={`Tirar ${p.nutri_foods?.name ?? "item"}`}>Tirar</button></form>} />}</section>; })}</div>
    </>
  );
}
async function GoalTab({ supabase, sid, id, m, birthday, back }: T & { birthday: string | null; back: string }) {
  const kg = await lastWeight(supabase, sid, id);
  return (
    <>
      <section className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Meta atual <span className="badge ml-1 bg-slate-100 text-slate-600">{m.set_by === "equipe" ? "Definida pela equipe" : "Definida pelo cliente"}</span></h3>{m.set_by === "equipe" && <form action={releaseGoal}><Hidden v={{ system_id: sid, client_id: id, back }} /><button className={small}>Deixar o cliente mudar</button></form>}</div><GoalTiles g={m} /></section>
      <GrantCard supabase={supabase} sid={sid} id={id} back={back} />
      <TargetCard me={m} kg={kg} birthday={m.birthday ?? birthday} today={todayBR()} />
      <AboutView about={m.about ?? {}} />
      <GoalForm key={`${m.kcal}-${m.protein}-${m.carb}-${m.fat}`} systemId={sid} clientId={id} me={m} kg={kg} birthday={birthday} today={todayBR()} back={back} />
    </>
  );
}
async function HistoryTab({ supabase, sid, id, m, here, sp }: T & { here: string; sp: SP }) {
  const days = periodOf(sp.dias), h = await loadHistory(supabase, sid, id, days);
  return <><PeriodTabs days={days} href={(d) => `${here}?aba=historico&dias=${d}`} /><HistoryView {...h} days={days} goals={m} me={m} birthday={m.birthday} /></>;
}

async function RoutineTab({ supabase, sid, id }: T) {
  const today = todayBR(), from = addDays(today, -13), [{ moves, daily }, prefs] = await Promise.all([loadRoutine(supabase, sid, id, from, today), loadPrefs(supabase, sid, id)]);
  if (!moves.length && !daily.length) return <section className="card"><Empty>Nada anotado nos últimos 14 dias.</Empty></section>;
  return <><RoutineView moves={moves} daily={daily} prefs={prefs} days={Array.from({ length: 14 }, (_, i) => addDays(from, i))} />{moves.length > 0 && <section className="card"><h3 className="font-bold text-slate-900">Atividades dos últimos 14 dias</h3><MoveList moves={moves} /></section>}</>;
}
async function ReportTab({ supabase, sid, id, here, sp }: T & { here: string; sp: SP }) {
  const days = reportDays(sp.dias), d = await loadReport(supabase, sid, id, days);
  return <><div className="flex flex-wrap items-center justify-between gap-3"><ReportTabs days={days} href={(n) => `${here}?aba=relatorio&dias=${n}`} /><a href={`${here}/pdf?dias=${days}`} className="btn" download>Baixar em PDF</a></div><ReportView d={d} /></>;
}

export async function TeamFoods({ slug, sp, area }: { slug: string; sp: SP; area: Area }) {
  const c = await nutriTeam(slug, area);
  return <div className="space-y-4"><Flash sp={sp} /><FoodsPanel supabase={c.supabase} systemId={c.s.id} back={`${c.root}/alimentos`} sp={sp} /></div>;
}

/** Faixa no topo do painel: quem precisa de atenção hoje. */
export async function TeamStrip({ supabase, systemId, business, slug, root }: { supabase: SupabaseClient; systemId: string; business: string; slug: string; root: string }) {
  const all = await loadOverview(supabase, systemId), today = todayBR(), on = all.filter((o) => o.started), stopped = on.filter((o) => (quiet(o, today) ?? 99) >= QUIET), low = on.filter((o) => lowProtein(o) && !stopped.includes(o)), look = [...stopped, ...low].slice(0, 5);
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Diário dos clientes</h3><p className="text-sm text-slate-500"><b className="text-slate-900">{on.filter((o) => o.last_day === today).length}</b> de {on.length} já anotaram hoje</p></div><Link href={`${root}/nutricao`} className="btn-outline py-2">Ver acompanhamento →</Link></div>
      {!look.length ? <p className="mt-3 text-sm text-slate-500">{on.length ? "Ninguém precisa de atenção agora." : "Envie o link do diário para os clientes começarem."}</p> : <ul className="mt-2 divide-y divide-slate-100">{look.map((o) => <li key={o.client_id} className="flex items-center justify-between gap-3 py-2.5"><Link href={`${root}/nutricao/${o.client_id}`} className="min-w-0 hover:underline"><b className="text-slate-900">{o.name}</b><span className="block text-sm text-slate-500">{stopped.includes(o) ? ago(quiet(o, today)) : `média de ${n0(Number(o.avg_protein))} g de proteína, meta ${n0(o.protein_goal!)} g`}</span></Link><WhatsAppButton href={waLink(o.phone, nudge(o, today, business, `${systemUrl(slug)}/diario`))} compact /></li>)}</ul>}
    </section>
  );
}
