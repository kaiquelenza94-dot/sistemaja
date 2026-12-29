import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { isNutri } from "@/lib/nutricao";

/** Link para enviar ao cliente: ele cria a conta e já cai no agendamento (ou no app, em treino e nutrição). */
export default async function Cadastro({ params }: PageProps<"/s/[slug]/cadastro">) {
  const { slug } = await params, base = await tenantBase(slug), niche = (await getSystem(slug)).niche_slug;
  redirect(`${base}/entrar?cadastro=1&next=${encodeURIComponent(isFood(niche) || isStudio(niche) ? base || "/" : isNutri(niche) ? `${base}/painel` : `${base}/agendar`)}`);
}
