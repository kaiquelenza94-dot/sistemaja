import { redirect } from "next/navigation";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { sair } from "@/lib/acoes";
import { buscarMarca } from "@/lib/buscarMarca";
import { iasPublicas } from "@/lib/ia/catalogo";
import { brl, zap } from "@/lib/marca";
import { getUser } from "@/lib/supabase/server";
import { Chat } from "./Chat";

export default async function PaginaChat({ params }: PageProps<"/m/[slug]/chat">) {
  const m = await buscarMarca((await params).slug);
  if (!m.open) return <ForaDoAr m={m} />;
  const { supabase, user } = await getUser();
  if (!user) redirect(`/m/${m.slug}/entrar`);
  const ler = async () => (await supabase.rpc("my_access", { p_slug: m.slug })).data;
  let a = await ler();
  if (!a) { await supabase.rpc("join_brand", { p_slug: m.slug }); a = await ler(); }
  if (!a?.ok) {
    const bloqueado = a?.status === "blocked", venceu = !!a?.paid_until && !bloqueado;
    return <main className="conta-tela"><div className="card"><div className="row"><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></div>
      <h1>{bloqueado ? "Acesso pausado" : venceu ? "Sua assinatura venceu" : "Conta criada"}</h1>
      <p>{bloqueado ? `Fale com a ${m.name} para voltar a usar.` : venceu ? `Pague a mensalidade para voltar a usar. Suas conversas continuam guardadas.` : `Falta o pagamento. Assim que a ${m.name} confirmar e liberar, o chat abre aqui.`}</p>
      {!bloqueado && m.pay_url && <a className="btn" href={m.pay_url} target="_blank" rel="noreferrer">Pagar {brl(m.price_cents)}</a>}
      {m.whatsapp && <a className="btn sec" href={zap(m.whatsapp, bloqueado ? `Olá! Meu acesso à ${m.name} está pausado. Meu e-mail é ${user.email}.` : `Olá! Paguei a assinatura da ${m.name}. Meu e-mail é ${user.email}.`)} target="_blank" rel="noreferrer">{bloqueado ? "Falar no WhatsApp" : "Já paguei, avisar no WhatsApp"}</a>}
      <a className="btn sec" href={`/m/${m.slug}/chat`}>Já fui liberado</a><div className="row sp"><a href={`/m/${m.slug}/tutoriais`}>Ver os tutoriais</a><form action={sair}><input type="hidden" name="para" value={`/m/${m.slug}`} /><button className="lk">Sair</button></form></div></div></main>;
  }
  return <Chat marca={{ slug: m.slug, name: m.name, logo: m.logo }} ias={iasPublicas(m.off)} creditos={a.credits} doMes={a.monthly} conversas={a.conversations} meu={a.mine} />;
}
