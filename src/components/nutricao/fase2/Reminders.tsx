import { loadPrefs } from "@/lib/nutricao-dados";
import { saveReminders } from "@/lib/actions/nutricao-fase2";
import { MEALS } from "@/lib/nutricao";
import { WEEKDAYS } from "@/lib/format";
import { vapidPublic } from "@/lib/nutricao-push";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import { open, type SP } from "./Levels";
import PushToggle from "./PushToggle";

const USUAL: Record<string, string> = { cafe: "08:00", lanche1: "10:30", almoco: "12:30", lanche2: "16:00", jantar: "19:30", ceia: "22:00" };
const Row = ({ name, label, on, children }: { name: string; label: string; on: boolean; children: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-3 py-3"><label className="flex items-center gap-3 font-medium text-slate-900"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5" />{label}</label><span className="flex flex-wrap items-center gap-2 text-sm text-slate-500">{children}</span></div>;
const Time = ({ name, v, label }: { name: string; v: string; label: string }) => <input type="time" name={name} defaultValue={v} aria-label={label} className="input w-auto" />;
const Day = ({ name, v, label }: { name: string; v: number; label: string }) => <select name={name} defaultValue={v} aria-label={label} className="input w-auto">{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>;

export async function RemindersPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/lembretes", "lembretes", sp);
  if (o.view) return o.view;
  const { c, here } = o, [{ reminders: r }, { data: n }, key] = await Promise.all([loadPrefs(c.supabase, c.s.id, c.userId), c.supabase.rpc("nutri_push_count", { p_system: c.s.id }), vapidPublic()]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Flash sp={sp} />
      <PushToggle systemId={c.s.id} base={c.base} vapid={key} devices={Number(n ?? 0)} />
      <form action={saveReminders} className="card"><Hidden v={{ system_id: c.s.id, back: here }} /><h2 className="font-bold text-slate-900">O que lembrar</h2><p className="text-sm text-slate-500">O aviso de refeição só chega se ela ainda não foi anotada, e o de água para quando você bate a meta.</p>
        <div className="mt-2 divide-y divide-slate-100">
          {MEALS.map(([k, l]) => <Row key={k} name={`on_${k}`} label={l} on={!!r.meals?.[k]}><Time name={`at_${k}`} v={r.meals?.[k] ?? USUAL[k]} label={`Hora do aviso: ${l}`} /></Row>)}
          <Row name="on_water" label="Água" on={!!r.water}>das <Time name="water_from" v={r.water?.from ?? "08:00"} label="Água: começo" /> às <Time name="water_to" v={r.water?.to ?? "20:00"} label="Água: fim" /><select name="water_every" defaultValue={r.water?.every ?? 120} aria-label="Água: de quanto em quanto tempo" className="input w-auto">{[60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>a cada {m % 60 ? "1h30" : `${m / 60}h`}</option>)}</select></Row>
          <Row name="on_weight" label="Pesar" on={!!r.weight}><Day name="weight_dow" v={r.weight?.dow ?? 1} label="Dia de pesar" /><Time name="weight_at" v={r.weight?.at ?? "07:00"} label="Hora de pesar" /></Row>
          <Row name="on_summary" label="Resumo do dia" on={!!r.summary}><Time name="summary_at" v={r.summary?.at ?? "21:00"} label="Hora do resumo do dia" /></Row>
          <Row name="on_weekly" label="Resumo da semana" on={!!r.weekly}><Day name="weekly_dow" v={r.weekly?.dow ?? 0} label="Dia do resumo" /><Time name="weekly_at" v={r.weekly?.at ?? "19:00"} label="Hora do resumo da semana" /></Row>
        </div><button className="btn mt-3 w-full">Salvar lembretes</button></form>
      <p className="text-xs text-slate-500">Os avisos seguem o horário de Brasília e podem chegar alguns minutos depois da hora marcada.</p>
    </div>
  );
}
