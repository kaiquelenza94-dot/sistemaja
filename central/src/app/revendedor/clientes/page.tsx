import { Clientes } from "@/components/Clientes";
import { exigeRevendedor } from "@/lib/sessao";

export default async function Pagina({ searchParams }: PageProps<"/revendedor/clientes">) {
  const eu = await exigeRevendedor();
  return <Clientes titulo="Meus clientes" revendedor={eu.id} q={await searchParams} vazio="Você ainda não tem clientes. Mande um dos seus links de venda, que estão em O que eu vendo." />;
}
