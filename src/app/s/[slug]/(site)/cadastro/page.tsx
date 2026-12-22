import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { isFood } from "@/lib/restaurante";

/** Link para o barbeiro enviar: o cliente cria a conta e já cai no agendamento. */
export default async function Cadastro({ params }: PageProps<"/s/[slug]/cadastro">) {
  const { slug } = await params, base = await tenantBase(slug), food = isFood((await getSystem(slug)).niche_slug);
  redirect(`${base}/entrar?cadastro=1&next=${encodeURIComponent(food ? base || "/" : `${base}/agendar`)}`);
}
