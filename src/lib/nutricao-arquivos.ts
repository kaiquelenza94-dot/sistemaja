import "server-only";
import { notFound, redirect } from "next/navigation";
import { currentEater, loadAccess, loadReport, nutriTeam } from "@/lib/nutricao-dados";
import { pdfResponse, reportPdf } from "@/lib/nutricao-pdf";

const period = (req: Request) => { const d = new URL(req.url).searchParams.get("dias"); return d === "30" ? 30 : d === "90" ? 90 : 7; };
/** PDF do próprio cliente, conforme o plano. */
export async function myPdf(slug: string, req: Request) {
  const c = await currentEater(slug, "/relatorios");
  if (!c.me) redirect(`${c.base}/relatorios`);
  if (!(await loadAccess(c.supabase, c.s.id))?.can.relatorio) redirect(`${c.base}/planos-app`);
  const days = period(req);
  return pdfResponse(await reportPdf(await loadReport(c.supabase, c.s.id, c.userId, days), c.s.name, c.s.primary_color), days);
}
/** PDF de um cliente, para a equipe levar à consulta. */
export async function teamPdf(slug: string, area: "admin" | "pro", id: string, req: Request) {
  const c = await nutriTeam(slug, area);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const days = period(req), d = await loadReport(c.supabase, c.s.id, id, days);
  if (!d.me) notFound();
  return pdfResponse(await reportPdf(d, c.s.name, c.s.primary_color), days);
}
/** Cópia de tudo o que a pessoa anotou (portabilidade, LGPD). */
export async function myData(slug: string) {
  const c = await currentEater(slug, "/metas"), sid = c.s.id;
  if (!c.me) redirect(`${c.base}/metas`);
  const get = async (t: string, cols: string) => {
    const all: unknown[] = [];
    for (let i = 0; ; i += 1000) { const { data, error } = await c.supabase.from(t).select(cols).eq("system_id", sid).eq("client_id", c.userId).range(i, i + 999); if (error) throw new Error("export"); all.push(...(data ?? [])); if (!data || data.length < 1000) return all; }
  };
  const [diario, agua, peso, medidas, atividades, rotina, semana, pratos] = await Promise.all([
    get("nutri_entries", "day, meal, name, label, grams, kcal, protein, carb, fat, fiber, sodium, micro"), get("nutri_water", "day, ml"), get("nutri_weights", "day, kg"), get("nutri_measures", "day, waist, hip, chest, arm, thigh, calf, neck, fat_pct, muscle_kg"), get("nutri_moves", "day, kind, effort, minutes, kcal, note"), get("nutri_daily", "day, steps, slept, woke, quality, habits"), get("nutri_week", "day, meal, title, portions, kcal, protein, carb, fat"), get("nutri_saved", "name, meal, items"),
  ]);
  const { data: alimentos } = await c.supabase.from("nutri_foods").select("name, brand, kcal, protein, carb, fat, fiber, sodium, ean").eq("system_id", sid).eq("owner_id", c.userId), { data: receitas } = await c.supabase.from("nutri_recipes").select("name, servings, items, steps").eq("system_id", sid).eq("owner_id", c.userId);
  const { set_by: _s, client_id: _c, ...perfil } = c.me; void _s; void _c;
  return new Response(JSON.stringify({ gerado_em: new Date().toISOString(), perfil, diario, agua, peso, medidas, atividades, rotina, semana, pratos, alimentos, receitas }, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="meus-dados.json"', "Cache-Control": "private, no-store" } });
}
