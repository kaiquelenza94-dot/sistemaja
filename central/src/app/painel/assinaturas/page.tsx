import { Certeza, Formulario } from "@/components/Formulario";
import { cancelarAssinatura, conferirAssinatura } from "@/lib/acoes";
import { banco, pega, type Assinatura } from "@/lib/banco";
import { brl, hojeSP, ultimoDia } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

type Linha = Assinatura & { sistemas: { nome: string }; planos: { nome: string }; revendedores: { nome: string } | null; pagamentos: { vence: string; estado: string }[] };
const SITUACOES = [["", "Todas as situações"], ["em-dia", "Em dia"], ["atrasadas", "Em atraso"], ["sem-pagar", "Nunca pagaram"], ["canceladas", "Canceladas"]];

export default async function Clientes({ searchParams }: PageProps<"/painel/assinaturas">) {
  await exigeDono();
  const q = await searchParams, sit = String(q.situacao ?? ""), busca = String(q.busca ?? "").replace(/[%_,()"\\*]/g, " ").trim().slice(0, 80), db = banco();
  const atraso = sit === "atrasadas"; // só quem tem cobrança vencida em aberto
  let c = db.from("assinaturas").select(`*, sistemas(nome), planos(nome), revendedores(nome), pagamentos${atraso ? "!inner" : ""}(vence, estado)`);
  if (atraso) c = c.eq("pagamentos.estado", "aberta").lt("pagamentos.vence", hojeSP()).eq("cancelada", false).not("pago_ate", "is", null);
  if (sit === "em-dia") c = c.eq("liberado", true).eq("cancelada", false);
  if (sit === "sem-pagar") c = c.is("pago_ate", null).eq("cancelada", false);
  if (sit === "canceladas") c = c.eq("cancelada", true);
  if (busca) c = c.or(`nome.ilike.*${busca}*,email.ilike.*${busca}*`);
  const l = await pega<Linha[]>(c.order("criado_em", { ascending: false }).limit(100));
  const estado = (a: Linha) => {
    const vencida = a.pagamentos.some((p) => p.estado === "aberta" && p.vence < hojeSP());
    if (a.cancelada) return ["", "Cancelada"];
    if (!a.pago_ate) return ["", "Nunca pagou"];
    return a.liberado ? (vencida ? ["alerta", "Em atraso, ainda liberado"] : ["ok", "Em dia"]) : ["ruim", "Bloqueado"];
  };
  return <><h1>Clientes</h1>
    <form className="filtro"><input type="search" name="busca" aria-label="Nome ou e-mail" placeholder="Nome ou e-mail" defaultValue={busca} /><select name="situacao" aria-label="Situação" defaultValue={sit}>{SITUACOES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select><button className="btn sec">Buscar</button></form>
    <section className="papel">{l.length ? l.map((a) => { const [cor, nome] = estado(a); return <details key={a.id}><summary><span className="fila entre" style={{ width: "100%", padding: "10px 0" }}><span>{a.nome}</span><span className={`selo ${cor}`}>{nome}</span></span></summary><div className="pilha" style={{ paddingBottom: 18 }}>
      <p>{a.sistemas.nome}: {a.planos.nome}, {brl(a.centavos)} por mês{a.revendedores && `, vendido por ${a.revendedores.nome}`}<br /><small>{a.email}{a.pago_ate && `. Pago até ${ultimoDia(a.pago_ate)}`}</small></p>
      {a.alerta && <p className="erro">{a.alerta}</p>}
      {!a.cancelada && <><p><a href={`/pagar/${a.id}`}>Abrir a tela de pagamento</a></p><Formulario acao={conferirAssinatura} botao="Conferir pagamento" sec><input type="hidden" name="id" value={a.id} /></Formulario>
        <Certeza acao={cancelarAssinatura} id={a.id} botao="Cancelar assinatura" aviso="As cobranças param e o acesso vai até o fim do período já pago. Não dá para desfazer." /></>}</div></details>; })
      : <p className="vazio">{busca || sit ? "Ninguém com esse filtro." : "Ninguém assinou ainda. Mande o link de venda de um plano, que está em Sistemas."}</p>}</section>
    {l.length === 100 && <p className="mut">Mostrando os 100 mais recentes. Use a busca para achar os outros.</p>}</>;
}
