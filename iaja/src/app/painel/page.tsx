import { redirect } from "next/navigation";
import { after } from "next/server";
import { MarcaStartia } from "@/components/Marca";
import { sair } from "@/lib/acoes";
import { asaasLigado, paraCobrancasDeQuemFechou } from "@/lib/asaas";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { enderecoDoSite } from "@/lib/site";
import { iasPublicas, precosDeUso } from "@/lib/ia/catalogo";
import { CriarMarca } from "./CriarMarca";
import { Mensalidade, type Sub } from "./Mensalidade";
import { type Carteira } from "./Saldo";
import { Painel, type Cliente, type MinhaMarca } from "./Painel";

export default async function PaginaPainel() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?para=/painel");
  await supabase.rpc("start_sub");
  const { data: casa, error } = await supabase.rpc("my_home");
  if (error || !casa) throw new Error(error?.message ?? "sem perfil");
  const marca = casa.brand as MinhaMarca | null, sub = casa.sub as Sub, dono = !!casa.is_owner, ligado = asaasLigado();

  // Mensalidade vencida: fecha tudo, menos o que serve para pagar
  if (!sub.ok) {
    if (marca) after(paraCobrancasDeQuemFechou);
    return <main className="conta-tela larga"><div className="card"><MarcaStartia /><h1>{sub.blocked ? "Conta bloqueada" : marca ? "Sua plataforma está bloqueada" : "Falta só a mensalidade"}</h1>
      <p>{marca ? `A página da ${marca.name} e o chat dos seus clientes estão parados. Nada foi apagado: ao pagar, tudo volta como estava.` : "Pagou, criou: escolha o nome, a cor e a logo, e a sua plataforma já está no ar."}</p>
      <Mensalidade sub={sub} preco={casa.price_cents} ligado={ligado} /><form action={sair}><button className="lk">Sair</button></form></div></main>;
  }
  if (!marca) return <CriarMarca dono={dono} site={enderecoDoSite()} />;
  const [{ data: clientes }, { data: margem }] = await Promise.all([supabase.rpc("brand_members"), createAdminClient().rpc("ai_margin")]);
  return <Painel marca={marca} clientes={(clientes ?? []) as Cliente[]} ias={iasPublicas()} link={`${enderecoDoSite()}/m/${marca.slug}`} dono={dono} nome={casa.name} sub={sub} preco={casa.price_cents} ligado={ligado}
    email={user.email ?? ""} taxa={casa.client_fee_pct} carteira={casa.wallet as Carteira} precos={precosDeUso(dono ? 0 : margem ?? 0)} />;
}
