import { currentPatient } from "@/lib/paciente";
import { clinicSite } from "@/lib/clinica-dados";
import { healthQuestions } from "@/lib/clinica";
import { saveMyHealthForm } from "@/lib/actions/clinica";
import { dateTime } from "@/lib/format";
import AnamnesisField from "@/components/estetica/AnamnesisField";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import { NoPatient } from "@/components/clinica/Home";

/** Ficha de saúde preenchida pelo próprio paciente antes da consulta. */
export default async function Ficha({ params, searchParams }: PageProps<"/s/[slug]/ficha">) {
  const { s, base, supabase, me } = await currentPatient((await params).slug, "/ficha");
  if (!me) return <NoPatient base={base} team />;
  const [site, { data: an }, { data: sys }] = await Promise.all([clinicSite(s.id), supabase.from("clinic_anamnesis").select("answers, updated_at").eq("patient_id", me.id).maybeSingle(), supabase.from("systems").select("anamnesis_questions").eq("id", s.id).single()]);
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <form action={saveMyHealthForm} className="card space-y-4"><Hidden v={{ system_id: s.id, back: `${base}/ficha` }} /><div><h2 className="font-bold text-slate-900">Ficha de saúde</h2><p className="text-sm text-slate-500">🔒 Só quem atende você lê essas respostas. A recepção não tem acesso.{an ? ` Atualizada em ${dateTime(an.updated_at)}.` : ""}</p></div>
        <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">{healthQuestions(site.kind, sys?.anamnesis_questions).map((q) => <AnamnesisField key={q.key} q={q} answers={(an?.answers ?? {}) as Record<string, string>} />)}</div><button className="btn">Enviar ficha</button></form></div>
  );
}
