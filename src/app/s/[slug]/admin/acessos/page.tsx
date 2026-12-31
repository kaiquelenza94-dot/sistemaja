import LawAccesses from "@/components/advocacia/Accesses";
import { isLaw } from "@/lib/advocacia";
import { getSystem } from "@/lib/tenant";
import { clinicAccess } from "@/lib/clinica-dados";
import { one } from "@/lib/estudio-admin";
import { dateTime } from "@/lib/format";
import { Empty } from "@/components/clinica/bits";
import Link from "next/link";

/** Registro de quem abriu prontuário. Só o dono vê e ninguém apaga. */
export default async function Acessos({ params, searchParams }: PageProps<"/s/[slug]/admin/acessos">) {
  if (isLaw((await getSystem((await params).slug)).niche_slug)) return <LawAccesses {...(await params)} sp={await searchParams} />;
  const { s, a, supabase } = await clinicAccess((await params).slug, []), pg = Math.max(1, Number(one((await searchParams).p)) || 1);
  const { data } = await supabase.from("clinic_access_log").select("id, who, action, created_at, patient_id, patients(name)").eq("system_id", s.id).order("id", { ascending: false }).range((pg - 1) * 100, pg * 100);
  const list = (data ?? []).slice(0, 100);
  return (
    <div className="space-y-4"><div className="card text-sm text-slate-500"><p className="font-bold text-slate-900">Quem abriu cada prontuário</p><p className="mt-1">Toda vez que alguém que atende abre ou imprime dados clínicos, fica anotado aqui. O registro não pode ser editado nem apagado e ajuda a clínica a cumprir a LGPD.</p></div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum acesso registrado ainda.</Empty>}{list.map((r) => <div key={r.id} className="flex flex-wrap items-center gap-x-3 p-3 text-sm sm:px-5"><span className="w-40 text-slate-500">{dateTime(r.created_at)}</span><b>{r.who}</b><span className="flex-1 text-slate-600">{r.action}</span>{r.patient_id && <Link href={`${a}/pacientes/${r.patient_id}?aba=cadastro`} className="brand-text">{(r.patients as unknown as { name: string } | null)?.name}</Link>}</div>)}</div>
      <div className="flex justify-center gap-2">{pg > 1 && <Link href={`?p=${pg - 1}`} className="btn-outline">← Mais novos</Link>}{(data ?? []).length > 100 && <Link href={`?p=${pg + 1}`} className="btn-outline">Mais antigos →</Link>}</div>
    </div>
  );
}
