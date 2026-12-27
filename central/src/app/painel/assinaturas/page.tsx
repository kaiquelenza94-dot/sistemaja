import { Clientes } from "@/components/Clientes";
import { Certeza, Formulario } from "@/components/Formulario";
import { cancelarAssinatura, conferirAssinatura } from "@/lib/acoes";
import { exigeDono } from "@/lib/sessao";

export default async function Pagina({ searchParams }: PageProps<"/painel/assinaturas">) {
  await exigeDono();
  return <Clientes titulo="Clientes" q={await searchParams} vazio="Ninguém assinou ainda. Mande o link de venda de um plano, que está em Sistemas."
    acoes={(a) => !a.cancelada && <><Formulario acao={conferirAssinatura} botao="Conferir pagamento" sec><input type="hidden" name="id" value={a.id} /></Formulario>
      <Certeza acao={cancelarAssinatura} id={a.id} botao="Cancelar assinatura" aviso="As cobranças param e o acesso vai até o fim do período já pago. Não dá para desfazer." /></>} />;
}
