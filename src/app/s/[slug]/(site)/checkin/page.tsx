import Link from "next/link";
import { currentStudent } from "@/lib/aluno";
import { one } from "@/lib/estudio-admin";
import { firstName } from "@/lib/estudio";
import NoStudent from "@/components/estudio/NoStudent";

/** Destino do QR code da parede: abriu, registrou a presença. */
export default async function CheckinParede({ params, searchParams }: PageProps<"/s/[slug]/checkin">) {
  const k = one((await searchParams).k).slice(0, 64);
  const { s, base, supabase, me } = await currentStudent((await params).slug, `/checkin?k=${encodeURIComponent(k)}`);
  if (!me) return <NoStudent />;
  const { data } = await supabase.rpc("self_checkin", { p_system: s.id, p_token: k });
  const r = (data as { ok: boolean; reason: string | null; class_name: string | null }[] | null)?.[0];
  return (
    <div role="status" className={`card mx-auto max-w-md space-y-3 py-10 text-center ${r?.ok ? "border-green-200" : "border-red-300"}`}>
      <p className="text-6xl">{r?.ok ? "✅" : "✋"}</p>
      <h2 className="text-2xl font-bold">{r?.ok ? `Bom treino, ${firstName(me.name)}!` : "Entrada não liberada"}</h2>
      <p className="text-slate-500">{r?.ok ? (r.class_name ? `Presença confirmada na aula de ${r.class_name}.` : r.reason ?? "Seu check-in foi registrado.") : r?.reason ?? "Tente de novo ou fale com a recepção."}</p>
      <Link href={`${base}${r?.ok ? "/treinos" : "/mensalidades"}`} className="btn">{r?.ok ? "Ver meu treino" : "Ver minhas mensalidades"}</Link>
    </div>
  );
}
