import { isShop } from "@/lib/comercio";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";

/** Endereço antigo: leva para as novas páginas da área do cliente. */
export default async function MinhaConta({ params, searchParams }: PageProps<"/s/[slug]/minha-conta">) {
  const { slug } = await params;
  const base = await tenantBase(slug);
  const sp = await searchParams;
  const niche = (await getSystem(slug)).niche_slug;
  if (isShop(niche)) redirect(`${base}/app`);
  if (isRealty(niche) || isLaw(niche)) redirect(`${base}/minha-area`);
  if (isClinic(niche)) redirect(`${base}/consultas`);
  if (isFood(niche)) redirect(`${base}/meus-pedidos`);
  if (isStudio(niche)) redirect(sp.agendado ? `${base}/meus-agendamentos?agendado=1` : base || "/");
  if (typeof sp.plano === "string") redirect(`${base}/meu-plano?plano=${sp.plano}`);
  redirect(`${base}/meus-agendamentos${sp.agendado ? "?agendado=1" : ""}`);
}
