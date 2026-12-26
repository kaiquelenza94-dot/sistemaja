import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { enderecoDoSite } from "@/lib/site";
import { iasPublicas } from "@/lib/ia/catalogo";
import { CriarMarca } from "./CriarMarca";
import { Painel, type Cliente, type MinhaMarca } from "./Painel";

export default async function PaginaPainel() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?para=/painel");
  const { data: casa } = await supabase.rpc("my_home");
  if (!casa?.brand) return <main className="conta-tela"><CriarMarca dono={!!casa?.is_owner} /></main>;
  const { data: clientes } = await supabase.rpc("brand_members");
  return <Painel marca={casa.brand as MinhaMarca} clientes={(clientes ?? []) as Cliente[]} ias={iasPublicas()} link={`${enderecoDoSite()}/m/${casa.brand.slug}`} dono={!!casa.is_owner} nome={casa.name} />;
}
