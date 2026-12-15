import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveProfessional, deleteProfessional, saveHours } from "@/lib/actions/admin";
import { WEEKDAYS } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";

export default async function Equipe({ params }: PageProps<"/s/[slug]/admin/equipe">) {
  const s = await getSystem((await params).slug);
  const supabase = await createClient();
  const [{ data: pros }, { data: hours }] = await Promise.all([
    supabase.from("professionals").select("*").eq("system_id", s.id).order("name"),
    supabase.from("working_hours").select("*").eq("system_id", s.id),
  ]);
  const byDay = new Map((hours ?? []).map((h) => [h.weekday, h]));
  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <h2 className="font-bold">Equipe</h2>
        <p className="text-sm text-slate-500">Cada profissional tem sua própria agenda. Os clientes podem escolher com quem querem ser atendidos.</p>
        {pros?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2">
            <form action={saveProfessional} className="flex flex-1 gap-2">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <input name="name" defaultValue={p.name} className="input" required />
              <select name="active" defaultValue={p.active ? "on" : "off"} className="input w-32"><option value="on">Ativo</option><option value="off">Inativo</option></select>
              <button className="btn-outline">Salvar</button>
            </form>
            <form action={deleteProfessional}>
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <ConfirmButton message={`Remover ${p.name}?`}>Remover</ConfirmButton>
            </form>
          </div>
        ))}
        <form action={saveProfessional} className="flex gap-2 border-t border-slate-100 pt-3">
          <input type="hidden" name="system_id" value={s.id} />
          <input name="name" placeholder="Nome do novo profissional" className="input" required />
          <button className="btn shrink-0">Adicionar</button>
        </form>
      </div>

      <form action={saveHours} className="card space-y-3">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold">Horário de funcionamento</h2>
        {WEEKDAYS.map((d, wd) => {
          const h = byDay.get(wd);
          return (
            <div key={wd} className="flex items-center gap-3 text-sm">
              <label className="flex w-28 items-center gap-2"><input type="checkbox" name={`open_${wd}`} defaultChecked={!!h} /> {d}</label>
              <input type="time" name={`opens_${wd}`} defaultValue={h?.opens.slice(0, 5) ?? "09:00"} className="input w-32" />
              <span>às</span>
              <input type="time" name={`closes_${wd}`} defaultValue={h?.closes.slice(0, 5) ?? "18:00"} className="input w-32" />
            </div>
          );
        })}
        <button className="btn">Salvar horários</button>
      </form>
    </div>
  );
}
