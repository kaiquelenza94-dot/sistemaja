import Link from "next/link";
import { currentPatient } from "@/lib/paciente";
import { clinicSite } from "@/lib/clinica-dados";
import Flash from "@/components/estudio/Flash";
import MyVisits, { PastVisits, myVisits } from "@/components/clinica/MyVisits";
import { NoPatient } from "@/components/clinica/Home";

export default async function Consultas({ params, searchParams }: PageProps<"/s/[slug]/consultas">) {
  const { s, base, supabase, user, me } = await currentPatient((await params).slug, "/consultas");
  if (!me) return <NoPatient base={base} team />;
  const [{ next, past }, site] = await Promise.all([myVisits(supabase, s.id, user.id), clinicSite(s.id)]);
  const places = new Map(site.units.map((u) => [u.id, [u.name, u.address].filter(Boolean).join(", ")]));
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-slate-900">Próximas</h2><Link href={`${base}/agendar`} className="btn">Marcar consulta</Link></div>
      {next.length ? <MyVisits list={next} base={base} back={`${base}/consultas`} places={places} /> : <p className="card text-sm text-slate-500">Nenhuma consulta marcada.</p>}
      <h2 className="font-bold text-slate-900">Anteriores</h2><PastVisits list={past} base={base} /></div>
  );
}
