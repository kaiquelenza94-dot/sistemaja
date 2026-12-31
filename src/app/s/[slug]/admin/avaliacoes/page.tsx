import Link from "next/link";
import { studioAdmin } from "@/lib/estudio-admin";
import { allRows, loadSettings, loadStudents } from "@/lib/estudio-dados";
import { br, diffDays, firstName, num1 } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";

export default async function Avaliacoes({ params }: PageProps<"/s/[slug]/admin/avaliacoes">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const [students, rows, cfg] = await Promise.all([
    loadStudents(supabase, s.id),
    allRows<{ student_id: string; assessed_on: string; weight_kg: number | null; body_fat_pct: number | null }>((x, y) => supabase.from("body_assessments").select("student_id, assessed_on, weight_kg, body_fat_pct").eq("system_id", s.id).order("assessed_on", { ascending: false }).order("id").range(x, y)),
    loadSettings(supabase, s.id),
  ]);
  const today = todayBR(), by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.student_id, [...(by.get(r.student_id) ?? []), r]);
  const list = students.map((x) => ({ x, l: by.get(x.id) ?? [] })).sort((p, q) => (p.l[0]?.assessed_on ?? "").localeCompare(q.l[0]?.assessed_on ?? "") || p.x.name.localeCompare(q.x.name));
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Quem está há mais tempo sem avaliar aparece primeiro. O prazo para refazer é de {cfg.assessment_days} dias.</p>
      <div className="card divide-y divide-slate-100 p-0">
        {!list.length && <p className="p-6 text-center text-sm text-slate-500">Cadastre o primeiro aluno para avaliar.</p>}
        {list.map(({ x, l }) => {
          const last = l[0], due = !last || diffDays(today, last.assessed_on) >= cfg.assessment_days, w = l.filter((r) => r.weight_kg), d = w.length > 1 ? Number(w[0].weight_kg) - Number(w.at(-1)!.weight_kg) : 0;
          return (
            <div key={x.id} className="flex flex-wrap items-center gap-3 p-3 sm:px-5">
              <Link href={`${a}/alunos/${x.id}?aba=avaliacoes`} className="min-w-40 flex-1"><p className="truncate font-semibold">{x.name}</p><p className="text-xs text-slate-500">{last ? `Última em ${br(last.assessed_on)}${last.weight_kg ? ` · ${num1(Number(last.weight_kg))} kg` : ""}${last.body_fat_pct ? ` · ${num1(Number(last.body_fat_pct))}% de gordura` : ""}${d ? ` · ${d > 0 ? "+" : ""}${num1(d)} kg desde o começo` : ""}` : "Nunca avaliado"}</p></Link>
              <span className={`badge ${due ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>{due ? "Avaliar" : "Em dia"}</span>
              {due && <WhatsAppButton compact label="Marcar avaliação" href={waLink(x.phone, `Oi, ${firstName(x.name)}! Vamos marcar sua avaliação física na ${s.name}? Qual o melhor dia para você?`)} />}
              <Link href={`${a}/alunos/${x.id}?aba=avaliacoes`} className="btn px-3 py-1.5 text-xs">Avaliar</Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
