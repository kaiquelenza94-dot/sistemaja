import { redirect } from "next/navigation";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { sair } from "@/lib/acoes";
import { asaasLigado } from "@/lib/asaas";
import { buscarMarca } from "@/lib/buscarMarca";
import { iasDoCliente } from "@/lib/iasDoCliente";
import { data, zap } from "@/lib/marca";
import { getUser } from "@/lib/supabase/server";
import { Assinatura, type Acesso } from "../Assinatura";
import { Chat } from "./Chat";

function quandoVence(a: Acesso) {
  const fim = a.pay && a.paid_until ? new Date(a.paid_until).getTime() : 0;
  return fim && fim - Date.now() < 6 * 864e5 ? data(new Date(fim - 1).toISOString()) : null;
}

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
      <p>{bloqueado ? `Fale com a ${m.name} para voltar a usar.` : venceu ? `Pague a mensalidade para voltar a usar. Suas conversas continuam guardadas.` : "Falta só o pagamento. Assim que ele cair, o chat abre aqui sozinho."}</p>
      {!bloqueado && a && <Assinatura slug={m.slug} preco={m.price_cents} acesso={a} vende={m.sells && asaasLigado()} />}
      {m.whatsapp && <a className="btn sec" href={zap(m.whatsapp, bloqueado ? `Olá! Meu acesso à ${m.name} está pausado. Meu e-mail é ${user.email}.` : `Olá! Preciso de ajuda para assinar a ${m.name}. Meu e-mail é ${user.email}.`)} target="_blank" rel="noreferrer">Falar no WhatsApp</a>}
      <div className="row sp"><a href={`/m/${m.slug}/tutoriais`}>Ver os tutoriais</a><form action={sair}><input type="hidden" name="para" value={`/m/${m.slug}`} /><button className="lk">Sair</button></form></div></div></main>;
  }
  // Cobrança a vencer em 5 dias ou menos: avisa dentro do chat, porque não há e-mail de lembrete
  const vence = quandoVence(a);
  return <Chat vence={vence} marca={{ slug: m.slug, name: m.name, logo: m.logo }} modo={a.mode} ias={await iasDoCliente(m.off, a.mode)} creditos={a.credits} doMes={a.monthly} conversas={a.conversations} meu={a.mine} />;
}
