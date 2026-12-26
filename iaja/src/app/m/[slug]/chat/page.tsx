import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { sair } from "@/lib/acoes";
import { buscarMarca } from "@/lib/buscarMarca";
import { iasPublicas } from "@/lib/ia/catalogo";
import { getUser } from "@/lib/supabase/server";
import { Chat } from "./Chat";

export default async function PaginaChat({ params }: PageProps<"/m/[slug]/chat">) {
  const m = await buscarMarca((await params).slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`/m/${m.slug}/entrar`);
  const ler = async () => (await supabase.rpc("my_access", { p_slug: m.slug })).data;
  let a = await ler();
  if (!a) { await supabase.rpc("join_brand", { p_slug: m.slug }); a = await ler(); }
  if (!a?.ok) {
    return <main className="conta-tela"><div className="card"><div className="row"><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></div>
      <h1>{a?.paid_until ? "Sua assinatura venceu" : a?.status === "blocked" ? "Acesso pausado" : "Conta criada"}</h1>
      <p>{a?.paid_until || a?.status === "blocked" ? `Fale com a ${m.name} para voltar a usar.` : `Falta a ${m.name} confirmar o seu pagamento. Assim que liberar, o chat abre aqui.`}</p>
      <a className="btn" href={`/m/${m.slug}/chat`}>Já fui liberado</a><form action={sair}><input type="hidden" name="para" value={`/m/${m.slug}`} /><button className="lk">Sair</button></form></div></main>;
  }
  return <Chat marca={{ slug: m.slug, name: m.name, logo: m.logo }} ias={iasPublicas(m.off)} creditos={a.credits} doMes={a.monthly} conversas={a.conversations} />;
}
