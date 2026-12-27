import { Formulario } from "@/components/Formulario";
import { reenviarAviso } from "@/lib/acoes";
import { banco, pega } from "@/lib/banco";
import { quando } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

type Aviso = { id: string; evento: string; tentativas: number; proxima: string | null; entregue_em: string | null; erro: string; criado_em: string; sistemas: { nome: string }; assinaturas: { nome: string } };
const NOMES: Record<string, string> = { "acesso.liberado": "Liberar", "acesso.bloqueado": "Bloquear", "cobranca.lembrete": "Lembrar de pagar" };

export default async function Avisos() {
  await exigeDono();
  const l = await pega<Aviso[]>(banco().from("avisos").select("*, sistemas(nome), assinaturas(nome)").order("criado_em", { ascending: false }).limit(100));
  return <><h1>Avisos aos sistemas</h1><p className="mut">Cada pagamento, atraso ou cancelamento vira um aviso. Se o sistema não responder, a central tenta de novo por até quatro dias.</p>
    <section className="papel">{l.length ? l.map((a) => <div className="item" key={a.id}><span><b>{NOMES[a.evento]} {a.assinaturas.nome}</b><br /><small>{a.sistemas.nome}, {quando(a.criado_em)}{!a.entregue_em && a.erro && `. ${a.erro}, ${a.tentativas} ${a.tentativas === 1 ? "tentativa" : "tentativas"}`}</small></span>
      {a.entregue_em ? <span className="selo ok">Entregue</span> : a.tentativas ? <Formulario acao={reenviarAviso} botao="Tentar agora" sec><input type="hidden" name="id" value={a.id} /></Formulario> : <span className="selo">Na fila</span>}</div>)
      : <p className="vazio">Nenhum aviso ainda. Eles começam quando um sistema tem o endereço de avisos cadastrado.</p>}</section></>;
}
