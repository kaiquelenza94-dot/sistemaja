import { asAppts, clinicAccess, dayOf, loadPlaces } from "@/lib/clinica-dados";
import { APPT_COLS, visitLabel, type Appt, type Bill } from "@/lib/clinica";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, brShort, diffDays } from "@/lib/estudio";
import { period } from "@/lib/period";
import { brl } from "@/lib/format";
import { AreaChart, Donut } from "@/components/charts";
import { Field, Kpis } from "@/components/clinica/bits";

/** Relatórios de atendimento e de dinheiro. Só números: nenhum dado clínico entra aqui. */
export default async function Report({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, supabase } = await clinicAccess(slug, ["financeiro"]), { de, ate, startIso, endIso, today } = period(sp), unit = one(sp.unidade);
  const [raw, cash, paid, { units }, firsts] = await Promise.all([
    allRows<Appt>((x, y) => supabase.from("appointments").select(APPT_COLS).eq("system_id", s.id).gte("starts_at", startIso).lt("starts_at", endIso).order("starts_at").order("id").range(x, y)),
    allRows<{ kind: string; amount_cents: number }>((x, y) => supabase.from("cash_entries").select("kind, amount_cents").eq("system_id", s.id).gte("occurred_on", de).lte("occurred_on", ate).order("id").range(x, y)),
    allRows<Bill>((x, y) => supabase.from("clinic_bills").select("*").eq("system_id", s.id).gte("paid_on", de).lte("paid_on", ate).order("id").range(x, y)), loadPlaces(supabase, s.id),
    supabase.from("patients").select("id", { count: "exact", head: true }).eq("system_id", s.id).gte("created_at", startIso).lt("created_at", endIso),
  ]);
  const all = asAppts(raw).filter((x) => !unit || x.unit_id === unit), done = all.filter((x) => x.status === "done"), miss = all.filter((x) => x.status === "no_show"), off = all.filter((x) => x.status === "canceled"), sum = (l: { amount_cents: number }[]) => l.reduce((t, x) => t + x.amount_cents, 0);
  const tin = sum(cash.filter((c) => c.kind === "in")), out = sum(cash.filter((c) => c.kind === "out")), n = Math.min(diffDays(ate, de) + 1, 366), step = Math.max(1, Math.ceil(n / 31)), pts = Array.from({ length: Math.ceil(n / step) }, (_, i) => addDays(de, i * step)), per = new Map<string, number>();
  for (const x of done) { const k = pts[Math.floor(diffDays(dayOf(x.starts_at), de) / step)]; per.set(k, (per.get(k) ?? 0) + 1); }
  const group = (f: (x: Appt) => string) => { const m = new Map<string, Appt[]>(); for (const x of all) { const k = f(x); m.set(k, [...(m.get(k) ?? []), x]); } return [...m].map(([k, l]) => ({ k, l, done: l.filter((x) => x.status === "done"), miss: l.filter((x) => x.status === "no_show").length })).sort((x, y) => y.done.length - x.done.length); };
  const wait = done.filter((x) => x.arrived_at && x.started_at && +new Date(x.started_at) > +new Date(x.arrived_at)).map((x) => (+new Date(x.started_at!) - +new Date(x.arrived_at!)) / 60000), avg = wait.length ? Math.round(wait.reduce((t, v) => t + v, 0) / wait.length) : null, sent = all.filter((x) => x.confirm_requested_at), conf = sent.filter((x) => x.client_confirmed_at).length;
  const table = (title: string, rows: ReturnType<typeof group>, value = false) => <div className="card overflow-x-auto p-0"><h3 className="p-4 font-bold">{title}</h3><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Nome</th><th className="p-3">Atendidos</th><th className="p-3">Faltas</th>{value && <th className="p-3 text-right">Recebido no balcão</th>}</tr></thead><tbody>{!rows.length && <tr><td colSpan={4} className="p-5 text-center text-slate-500">Sem dados no período.</td></tr>}{rows.slice(0, 15).map((r) => <tr key={r.k} className="border-t border-slate-100"><td className="p-3 font-medium">{r.k}</td><td className="p-3">{r.done.length}</td><td className="p-3">{r.miss}</td>{value && <td className="p-3 text-right">{brl(r.l.reduce((t, x) => t + (x.paid_cents ?? 0), 0))}</td>}</tr>)}</tbody></table></div>;
  const ins = group((x) => x.clinic_insurers?.name ?? "Particular"), top = ins.slice(0, 4).map((r) => ({ label: r.k, value: r.done.length })).filter((p) => p.value), rest = ins.slice(4).reduce((t, r) => t + r.done.length, 0);
  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-end gap-2 py-3"><Field label="De"><input type="date" name="de" defaultValue={de} className="input" /></Field><Field label="Até"><input type="date" name="ate" defaultValue={ate} className="input" /></Field>{units.length > 1 && <Field label="Unidade"><select name="unidade" defaultValue={unit} className="input"><option value="">Todas</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}<button className="btn-outline">Filtrar</button><a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a><a href={`?de=${today.slice(0, 4)}-01-01&ate=${today}`} className="btn-outline">Este ano</a></form>
      <Kpis items={[["Atendimentos", String(done.length), `${firsts.count ?? 0} pacientes novos`], ["Faltas", String(miss.length), done.length + miss.length ? `${Math.round((miss.length / (done.length + miss.length)) * 100)}% das consultas` : "sem consultas"], ["Cancelamentos", String(off.length), "no período"], ["Espera média", avg === null ? "Sem dados" : `${avg} min`, "da chegada ao atendimento"]]} />
      <Kpis items={[["Entradas", brl(tin), unit ? "de toda a clínica" : "tudo que entrou no caixa"], ["Saídas", brl(out), "tudo que saiu do caixa"], ["Resultado", brl(tin - out), "entradas menos saídas"], ["Glosas", brl(paid.reduce((t, b) => t + b.denied_cents, 0)), "não pago pelos convênios"]]} />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"><div className="card"><h3 className="font-bold">Atendimentos no período</h3><p className="mt-1 text-sm text-slate-500">{sent.length ? `${conf} de ${sent.length} pacientes confirmaram pela mensagem` : "Nenhuma confirmação enviada no período"}</p><div className="mt-3"><AreaChart values={pts.map((d) => per.get(d) ?? 0)} labels={[0, 0.5, 1].map((f) => brShort(pts[Math.round((pts.length - 1) * f)]))} /></div></div><div className="card"><h3 className="mb-4 font-bold">Particular e convênios</h3>{done.length ? <Donut parts={rest ? [...top, { label: "Outros", value: rest }] : top} center={String(done.length)} sub="atendidos" /> : <p className="py-10 text-center text-sm text-slate-400">Sem atendimentos.</p>}</div></div>
      <div className="grid gap-6 lg:grid-cols-2">{table("Por profissional", group((x) => x.professionals?.name ?? "Sem profissional"), true)}{table("Por serviço", group((x) => x.services?.name ?? ""), true)}{table("Por tipo de consulta", group((x) => (x.online ? "Teleconsulta" : visitLabel(x.visit_kind))))}{units.length > 1 ? table("Por unidade", group((x) => x.clinic_units?.name ?? "Sem unidade"), true) : table("Por sala", group((x) => x.clinic_rooms?.name ?? (x.online ? "Por vídeo" : "Sem sala")))}</div>
    </div>
  );
}
