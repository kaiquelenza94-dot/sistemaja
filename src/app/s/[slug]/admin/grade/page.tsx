import { studioAdmin } from "@/lib/estudio-admin";
import { hhmm } from "@/lib/estudio";
import { WEEKDAYS } from "@/lib/format";
import { saveClass } from "@/lib/actions/estudio";
import Flash from "@/components/estudio/Flash";

export default async function Grade({ params, searchParams }: PageProps<"/s/[slug]/admin/grade">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams;
  const [{ data: classes }, { data: pros }] = await Promise.all([
    supabase.from("gym_classes").select("*, professionals(name)").eq("system_id", s.id).order("weekday").order("starts"),
    supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
  ]);
  type C = NonNullable<typeof classes>[number];
  const fields = (c?: C) => <>
    <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={`${a}/grade`} />{c && <input type="hidden" name="id" value={c.id} />}
    <div><label className="label">Aula</label><input name="name" required defaultValue={c?.name} placeholder="Funcional" className="input" /></div>
    <div><label className="label">Começa às</label><input type="time" name="starts" required defaultValue={c ? hhmm(c.starts) : "07:00"} className="input" /></div>
    <div><label className="label">Duração (min)</label><input type="number" name="duration_min" min={10} max={300} defaultValue={c?.duration_min ?? 60} className="input" /></div>
    <div><label className="label">Vagas</label><input type="number" name="capacity" min={1} max={200} defaultValue={c?.capacity ?? 10} className="input" /></div>
    <div><label className="label">Professor</label><select name="professional_id" defaultValue={c?.professional_id ?? ""} className="input"><option value="">A definir</option>{(pros ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
    <div><label className="label">Local</label><input name="room" defaultValue={c?.room ?? ""} placeholder="Sala 1" className="input" /></div>
  </>;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <form action={saveClass} className="card grid gap-3 sm:grid-cols-3">
        <h2 className="font-bold sm:col-span-3">Nova aula na semana</h2>
        {fields()}
        <fieldset className="flex flex-wrap items-center gap-2 sm:col-span-2"><legend className="label">Dias da semana</legend>{WEEKDAYS.map((d, i) => <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" name="weekday" value={i} />{d.slice(0, 3)}</label>)}</fieldset>
        <button className="btn self-end">Criar aula</button>
      </form>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6, 0].map((wd) => { const l = (classes ?? []).filter((c) => c.weekday === wd); return l.length ? (
          <div key={wd} className="card"><h3 className="mb-2 font-bold">{WEEKDAYS[wd]}</h3>
            {l.map((c) => (
              <details key={c.id} className="border-t border-slate-100 py-2.5"><summary className="flex cursor-pointer items-center gap-3"><b className="brand-text">{hhmm(c.starts)}</b><span className={`min-w-0 flex-1 ${c.active ? "" : "line-through opacity-60"}`}><span className="block truncate font-medium">{c.name}</span><span className="block text-xs text-slate-500">{c.professionals?.name ?? "Professor a definir"} · {c.capacity} vagas</span></span><span className="text-xs brand-text">Editar</span></summary>
                <form action={saveClass} className="mt-3 grid grid-cols-2 gap-2">{fields(c)}<div className="col-span-2 flex gap-2"><select name="active" defaultValue={c.active ? "on" : "off"} aria-label="Situação" className="input"><option value="on">Na grade</option><option value="off">Fora da grade</option></select><button className="btn shrink-0">Salvar</button></div></form></details>))}
          </div>) : null; })}
      </div>
    </div>
  );
}
