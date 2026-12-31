import Link from "next/link";
import { Copiar } from "@/components/Copiar";
import { Formulario } from "@/components/Formulario";
import { criarPlano, salvarPlano } from "@/lib/acoes";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const br = (n: number) => String(Number(n)).replace(".", ",");
const Campos = ({ p }: { p?: Plano }) => <>
  <div className="dupla"><label className="campo">Nome do produto<input type="text" name="nome" defaultValue={p?.nome} required maxLength={60} placeholder="Ex.: Profissional" /></label>
    <label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" defaultValue={p && (p.centavos / 100).toFixed(2).replace(".", ",")} placeholder="129,90" required /></label></div>
  <label className="campo">Comissão do parceiro, em %<input type="text" inputMode="decimal" name="comissao" defaultValue={p?.comissao ? br(p.comissao) : ""} placeholder="Ex.: 30" /><small>O parceiro ganha em toda mensalidade, enquanto o cliente pagar. É sobre o que sobra depois da taxa do Asaas. Vazio: só você vende.</small></label>
  <label className="campo">Sistemas próprios que este plano deixa vender<input type="number" name="vagas" min={0} max={1000} defaultValue={p?.vagas ?? 0} /><small>Para planos de revenda. Quem assina cria o painel e cadastra até este número. Nos outros, deixe 0.</small></label></>;

/** Tudo o que o dono vende, de todos os sistemas: preço, link de venda e se está aberto para revenda. */
export default async function Produtos() {
  await exigeDono();
  const l = await pega<(Sistema & { planos: Plano[] })[]>(banco().from("sistemas").select("*, planos(*)").order("nome")), site = enderecoDoSite();
  const grupos = l.map((s) => ({ s, meus: s.planos.filter((p) => !p.revendedor_id).sort((a, b) => a.centavos - b.centavos) }));
  return <><h1>Produtos</h1><p className="mut">Aqui ficam o preço e o link de venda. Quem paga pelo link é liberado no sistema sozinho, e bloqueado se parar de pagar.</p><div className="duas">
    <div className="pilha">{grupos.filter((g) => g.meus.length).map(({ s, meus }) => <section className="papel" key={s.id}><div className="fila entre"><h2>{s.nome}</h2>{!s.ativo && <span className="selo">Vendas pausadas</span>}</div>
      {meus.map((p) => { const link = `${site}/assinar/${s.slug}/${p.codigo}`; return <div className="produto" key={p.id}>
        <div className="fila entre"><b>{p.nome}</b><span className={`selo ${p.ativo && s.ativo ? "ok" : ""}`}>{p.ativo && s.ativo ? "À venda" : "Fora de venda"}</span></div>
        <p>{brl(p.centavos)} por mês{p.comissao && <><br /><small>Parceiros podem vender, com {br(p.comissao)}% de comissão</small></>}{p.vagas > 0 && <><br /><small>Dá direito a vender {p.vagas} {p.vagas === 1 ? "sistema próprio" : "sistemas próprios"}</small></>}</p>
        <p className="copia um cod">{link}</p><div><Copiar texto={link} botao="Copiar link de venda" /></div>
        <details><summary>Editar</summary><Formulario acao={salvarPlano} botao="Salvar produto" sec><input type="hidden" name="id" value={p.id} /><Campos p={p} /><label className="fila"><input type="checkbox" name="ativo" defaultChecked={p.ativo} /> À venda</label><p><small>Código no sistema: <code>{p.codigo}</code></small></p></Formulario></details></div>; })}</section>)}</div>
    <div className="pilha"><section className="papel pilha"><h2>Novo produto</h2>{l.length ? <Formulario acao={criarPlano} botao="Cadastrar produto"><label className="campo">Sistema<select name="sistema">{l.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label><Campos /></Formulario> : <p>Primeiro <Link href="/painel/sistemas">cadastre o sistema</Link> que vai ser vendido.</p>}</section>
      {grupos.some((g) => g.s.ativo && g.meus.some((p) => p.ativo && (p.comissao || p.vagas))) && <section className="papel pilha"><h2>Página de parceiros</h2><p className="mut">Divulgue este link. A pessoa vê quanto ganha, cria a conta e já sai com o link de venda, sem convite.</p>
        {grupos.filter((g) => g.s.ativo && g.meus.some((p) => p.ativo && (p.comissao || p.vagas))).map(({ s }) => <div className="pilha" key={s.id}><b>{s.nome}</b><a className="copia um cod" href={`/parceiro/${s.slug}`}>{site}/parceiro/{s.slug}</a><div><Copiar texto={`${site}/parceiro/${s.slug}`} botao="Copiar link da página" /></div></div>)}</section>}</div>
  </div></>;
}
