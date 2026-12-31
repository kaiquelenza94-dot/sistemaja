import type { SupabaseClient } from "@supabase/supabase-js";
import { saveAssessment } from "@/lib/actions/estudio";
import { MEASURES, type Assessment } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Evolution from "./Evolution";

export default async function StudentAssessments({ supabase, systemId, studentId, back, proId }: { supabase: SupabaseClient; systemId: string; studentId: string; back: string; proId?: string }) {
  const [{ data }, { data: pros }] = await Promise.all([
    supabase.from("body_assessments").select("*, professionals(name)").eq("student_id", studentId).order("assessed_on", { ascending: false }).limit(60),
    supabase.from("professionals").select("id, name").eq("system_id", systemId).eq("active", true).order("name"),
  ]);
  const list = (data ?? []) as Assessment[];
  const f = (name: string, label: string, ph = "", def = "") => <div key={name}><label className="label" htmlFor={name}>{label}</label><input id={name} name={name} inputMode="decimal" placeholder={ph} defaultValue={def} className="input" /></div>;
  return (
    <div className="space-y-4">
      <details className="card" open={!list.length}>
        <summary className="cursor-pointer font-bold">+ Nova avaliação física</summary>
        <form action={saveAssessment} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="student_id" value={studentId} /><input type="hidden" name="back" value={back} />
          <div><label className="label">Data</label><input type="date" name="assessed_on" defaultValue={todayBR()} className="input" /></div>
          <div><label className="label">Professor</label><select name="professional_id" defaultValue={proId ?? ""} className="input"><option value="">—</option>{(pros ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          {f("weight_kg", "Peso (kg)", "72,5")}{f("height_cm", "Altura (cm)", "170", list[0]?.height_cm ? String(Number(list[0].height_cm)) : "")}{f("body_fat_pct", "Gordura (%)", "22")}{f("muscle_kg", "Massa muscular (kg)", "30")}
          {MEASURES.map(([k, l]) => f(`m_${k}`, `${l} (cm)`))}
          <div className="col-span-2 sm:col-span-4"><label className="label">Observações</label><textarea name="notes" rows={2} className="input" placeholder="Postura, limitações, próximos passos" /></div>
          <button className="btn col-span-2 sm:col-span-4">Salvar avaliação</button>
        </form>
      </details>
      <Evolution list={list} systemId={systemId} back={back} />
    </div>
  );
}
