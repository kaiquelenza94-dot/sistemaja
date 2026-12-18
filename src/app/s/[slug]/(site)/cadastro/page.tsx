import { redirect } from "next/navigation";
import { tenantBase } from "@/lib/tenant";

/** Link para o barbeiro enviar: o cliente cria a conta e já cai no agendamento. */
export default async function Cadastro({ params }: PageProps<"/s/[slug]/cadastro">) {
  const base = await tenantBase((await params).slug);
  redirect(`${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/agendar`)}`);
}
