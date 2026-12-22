import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { isStudio } from "@/lib/estudio";

/** Endereço antigo: leva para as novas páginas da área do cliente. */
export default async function MinhaConta({ params, searchParams }: PageProps<"/s/[slug]/minha-conta">) {
  const { slug } = await params;
  const base = await tenantBase(slug);
  const sp = await searchParams;
  if (isStudio((await getSystem(slug)).niche_slug)) redirect(sp.agendado ? `${base}/meus-agendamentos?agendado=1` : base || "/");
  if (typeof sp.plano === "string") redirect(`${base}/meu-plano?plano=${sp.plano}`);
  redirect(`${base}/meus-agendamentos${sp.agendado ? "?agendado=1" : ""}`);
}
