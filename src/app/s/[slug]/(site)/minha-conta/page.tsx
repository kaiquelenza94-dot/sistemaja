import { redirect } from "next/navigation";
import { tenantBase } from "@/lib/tenant";

/** Endereço antigo: leva para as novas páginas da área do cliente. */
export default async function MinhaConta({ params, searchParams }: PageProps<"/s/[slug]/minha-conta">) {
  const base = await tenantBase((await params).slug);
  const sp = await searchParams;
  if (typeof sp.plano === "string") redirect(`${base}/meu-plano?plano=${sp.plano}`);
  redirect(`${base}/meus-agendamentos${sp.agendado ? "?agendado=1" : ""}`);
}
