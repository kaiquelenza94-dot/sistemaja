import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isPet } from "@/lib/petshop";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isStudio } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";

/** Convite enviado pelo estúdio ou pela clínica: liga a conta do aluno ou paciente ao cadastro feito pela equipe. */
export default async function Ativar({ params, searchParams }: PageProps<"/s/[slug]/ativar">) {
  const { slug } = await params;
  const c = one((await searchParams).c).slice(0, 64);
  const s = await getSystem(slug);
  const clinic = isClinic(s.niche_slug);
  const realty = isRealty(s.niche_slug);
  const law = isLaw(s.niche_slug);
  const pet = isPet(s.niche_slug);
  if (!isStudio(s.niche_slug) && !clinic && !realty && !law && !pet) notFound();
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/ativar?c=${c}`)}`);
  const { data: ok } = await supabase.rpc(pet ? "pet_claim" : law ? "law_claim" : realty ? "realty_claim" : clinic ? "claim_patient" : "claim_student", { p_system: s.id, p_token: c });
  if (ok && pet) redirect(`${base}/meus-pets?ok=${encodeURIComponent("Acesso ativado! A ficha, a carteirinha e os horários dos seus pets ficam aqui.")}`);
  if (ok && law) redirect(`${base}/minha-area?ok=${encodeURIComponent("Acesso ativado! O andamento dos seus processos fica aqui.")}`);
  if (ok && realty) redirect(`${base}/minha-area?ok=${encodeURIComponent("Acesso ativado! Suas visitas, propostas e contratos ficam aqui.")}`);
  if (ok && clinic) redirect(`${base}/consultas?ok=${encodeURIComponent("Acesso ativado! Suas consultas, receitas e exames ficam aqui.")}`);
  if (ok) redirect(`${base}/treinos?ok=${encodeURIComponent("Acesso ativado! Seu treino, suas aulas e mensalidades ficam aqui.")}`);
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center"><h2 className="text-xl font-bold">Este convite não vale mais</h2><p className="text-sm text-slate-500">Ele já foi usado, foi trocado ou esta conta é da equipe. Se você já ativou, é só entrar. Se não, peça um convite novo para {s.name}.</p><Link href={base || "/"} className="btn">Ir para o início</Link></div>
  );
}
