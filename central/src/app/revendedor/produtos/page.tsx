import Link from "next/link";
import { CampoMarca } from "@/components/CampoMarca";
import { Copiar } from "@/components/Copiar";
import { Formulario } from "@/components/Formulario";
import { salvarMeuProduto } from "@/lib/acoes-revenda";
import { banco, pega, type Plano, type Sistema, type Vaga } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { suaParte } from "@/lib/revenda";
import { faltaAtivar } from "@/lib/ativar";
import { exigeRevendedor } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

type Item = Plano & { sistemas: Pick<Sistema, "nome" | "slug" | "ativo"> };
const Campos = ({ p }: { p?: Item }) => <>
  <CampoMarca rotulo="Nome do seu sistema ou plataforma" nome={p?.nome ?? ""} cor={p?.cor || "#0c1510"} logo={p?.logo ?? ""} />
  <label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" defaultValue={p && (p.centavos / 100).toFixed(2).replace(".", ",")} placeholder="79,90" required /></label>
  <label className="campo">Endereço do sistema<input type="url" name="volta_url" defaultValue={p?.volta_url} placeholder="https://" /><small>Pode ficar vazio. O cliente vai para lá depois de pagar.</small></label></>;

/** O revendedor cadastra o que vende, com a marca dele, até o limite do plano. */
export default async function MeusProdutos() {
  const eu = await exigeRevendedor(), db = banco(), [l, vagas] = await Promise.all([
    pega<Item[]>(db.from("planos").select("*, sistemas!inner(nome, slug, ativo)").or(`revendedor_id.eq.${eu.id},revendedor_id.is.null`).order("nome")), pega<Vaga[]>(db.rpc("vagas", { p_rev: eu.id }))]);
  const meus = l.filter((p) => p.revendedor_id === eu.id), outros = eu.ativo ? l.filter((p) => !p.revendedor_id && p.ativo && p.sistemas.ativo && (p.comissao || Number(eu.valor) > 0)) : [], livres = vagas.filter((v) => v.usados < v.quantos);
  const Venda = ({ p, fim = "" }: { p: Item; fim?: string }) => { const link = `${enderecoDoSite()}/assinar/${p.sistemas.slug}/${p.codigo}${fim}`; return <><p className="copia um cod">{link}</p><div><Copiar texto={link} botao="Copiar link de venda" /></div></>; };
  return <><h1>Meus produtos</h1>{await faltaAtivar(eu) && <p className="selo-largo">Falta pouco: <Link href="/revendedor/financeiro">envie os seus documentos</Link> para liberar o saque.</p>}
    {vagas.some((v) => v.quantos) && <div className="fila">{vagas.filter((v) => v.quantos).map((v) => <span key={v.sistema_id} className={`selo ${v.usados < v.quantos ? "ok" : ""}`}>{v.nome}: {v.usados} de {v.quantos}</span>)}</div>}
    <div className="duas">
      {outros.length > 0 && <section className="papel pilha"><h2>Seus links de parceiro</h2><p className="mut">Mande o link para o cliente. A venda entra no seu nome e você ganha todo mês, enquanto ele continuar pagando.</p><div>{outros.map((p) => <div className="produto" key={p.id}><b>{p.nome}</b><p>{brl(p.centavos)} por mês <small>em {p.sistemas.nome}</small><br /><small>Você recebe perto de {brl(suaParte(p, eu))} por mês de cada cliente</small></p><Venda p={p} fim={`?r=${eu.codigo}`} /></div>)}</div></section>}
      {meus.length > 0 && <section className="papel">{meus.map((p) => { const vende = eu.ativo && p.ativo && p.sistemas.ativo; return <div className="produto" key={p.id}>
        <div className="fila entre"><b>{p.nome}</b><span className={`selo ${vende ? "ok" : ""}`}>{vende ? "À venda" : "Fora de venda"}</span></div><p>{brl(p.centavos)} por mês <small>em {p.sistemas.nome}</small></p>{vende && <Venda p={p} />}
        <details><summary>Editar</summary><Formulario acao={salvarMeuProduto} botao="Salvar produto"><input type="hidden" name="id" value={p.id} /><Campos p={p} /><label className="fila"><input type="checkbox" name="ativo" defaultChecked={p.ativo} /> À venda</label></Formulario></details></div>; })}</section>}
      <section className="papel pilha"><h2>{livres.length || meus.length ? "Novo produto" : "Vender com a sua marca"}</h2>{!eu.ativo ? <p className="mut">Suas vendas novas estão paradas.</p> : livres.length ? <Formulario acao={salvarMeuProduto} botao="Cadastrar produto">
        {livres.length > 1 ? <label className="campo">Onde ele foi criado<select name="sistema">{livres.map((v) => <option key={v.sistema_id} value={v.sistema_id}>{v.nome}</option>)}</select></label> : <input type="hidden" name="sistema" value={livres[0].sistema_id} />}<Campos /></Formulario>
        : <p className="mut">{vagas.some((v) => v.quantos) ? "Você já usou todos os sistemas do seu plano. Para cadastrar mais, aumente o plano." : "Para vender sistemas criados por você, com o seu nome e o seu preço, é preciso ter um plano de revenda. Assim que ele for pago, o cadastro abre aqui."}</p>}</section>
    </div></>;
}
