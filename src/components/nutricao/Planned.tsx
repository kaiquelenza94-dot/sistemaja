import { ate } from "@/lib/actions/nutricao";
import { n1, type Entry, type MealKey, type PlanItem, type Saved } from "@/lib/nutricao";
import { Hidden } from "@/components/clinica/bits";

type Row = { f: string; g: number; l: string | null; n: string };
/** O que está previsto para a refeição (plano da equipe e pratos do cliente), esperando o "comi". O que já foi anotado sai da lista. */
export default function Planned({ meal, plan, plates, list, hid }: { meal: MealKey; plan: PlanItem[]; plates: Saved[]; list: Entry[]; hid: Record<string, string> }) {
  const had = new Set(list.map((e) => e.food_id));
  const team: Row[] = plan.filter((p) => p.meal === meal && p.nutri_foods && !had.has(p.food_id)).map((p) => ({ f: p.food_id, g: Number(p.grams), l: p.label, n: p.nutri_foods!.name }));
  // Prato do cliente aparece enquanto a refeição está vazia ou enquanto falta algo dele.
  const own = plates.filter((s) => s.meal === meal && (!list.length || s.items.some((i) => had.has(i.f)))).map((s) => ({ id: s.id, name: s.name, rows: s.items.filter((i) => !had.has(i.f)) })).filter((s) => s.rows.length);
  const box = (key: string, title: string, rows: Row[], all: string) => (
    <div key={key} className="mt-3 rounded-xl border border-dashed border-slate-300 p-3" data-planned={title}>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 text-sm font-semibold text-slate-900">{title}</p>{rows.length > 1 && <form action={ate}><Hidden v={{ ...hid, meal, items: JSON.stringify(rows.map(({ f, g, l }) => ({ f, g, l }))) }} /><button className="btn px-3 py-2">✓ {all}</button></form>}</div>
      <ul className="mt-1 divide-y divide-slate-100">{rows.map((r) => <li key={r.f} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 text-slate-600"><span className="text-slate-900">{r.n}</span> <span className="text-xs text-slate-500">{r.l ? `${r.l}, ` : ""}{n1(r.g)} g</span></span><form action={ate} className="shrink-0"><Hidden v={{ ...hid, meal, items: JSON.stringify([{ f: r.f, g: r.g, l: r.l }]) }} /><button aria-label={`Comi: ${r.n}`} className="btn-outline whitespace-nowrap px-3 py-1.5 text-sm">✓ Comi</button></form></li>)}</ul>
    </div>
  );
  return <>{team.length > 0 && box("plano", "No seu plano", team, "Comi o do plano")}{own.map((s) => box(s.id, s.name, s.rows, "Comi este prato"))}</>;
}
