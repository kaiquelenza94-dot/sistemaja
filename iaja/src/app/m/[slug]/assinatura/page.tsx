import { redirect } from "next/navigation";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { asaasLigado } from "@/lib/asaas";
import { buscarMarca } from "@/lib/buscarMarca";
import { getUser } from "@/lib/supabase/server";
import { Assinatura, SaldoCliente } from "../Assinatura";

export default async function MinhaAssinatura({ params }: PageProps<"/m/[slug]/assinatura">) {
  const m = await buscarMarca((await params).slug);
  if (!m.open) return <ForaDoAr m={m} />;
  const { supabase, user } = await getUser();
  if (!user) redirect(`/m/${m.slug}/entrar`);
  const { data: a } = await supabase.rpc("my_access", { p_slug: m.slug });
  if (!a?.ok || a.mine) redirect(`/m/${m.slug}/chat`);
  return <main className="conta-tela"><div className="card"><div className="row"><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></div><h1>Minha assinatura</h1>
    <Assinatura slug={m.slug} preco={m.price_cents} acesso={a} vende={m.sells && asaasLigado()} />{a.mode === "client" && <SaldoCliente slug={m.slug} centavos={a.credits} entradas={a.topups} cadastrado={a.customer} />}<a className="btn sec" href={`/m/${m.slug}/chat`}>Voltar ao chat</a></div></main>;
}
