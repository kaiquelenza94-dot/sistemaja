import { Certeza, Formulario } from "@/components/Formulario";
import { convidarRevendedor, criarProduto, salvarLimites, salvarRevendedor, tirarAcesso } from "@/lib/acoes";
import { banco, config, pega, type Plano, type Revendedor, type Sistema, type Vaga } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const br = (n: number) => String(n).replace(".", ",");
function Campos({ r, taxa }: { r?: Revendedor; taxa: number }) {
  return <>{r && <input type="hidden" name="id" value={r.id} />}
    <label className="campo">Nome<input type="text" name="nome" defaultValue={r?.nome} required maxLength={80} /></label>
    <label className="campo">E-mail<input type="email" name="email" defaultValue={r?.email} /></label>
    <label className="campo">Código da carteira no Asaas (walletId)<input type="text" name="carteira" defaultValue={r?.carteira} required /><small>Está na conta Asaas da pessoa, em Integrações. Quem se cadastra pela página já vem com ele.</small></label>
    <label className="campo">Sua taxa quando ele vende os sistemas dele, em %<input type="text" inputMode="decimal" name="taxa" defaultValue={br(r?.taxa ?? taxa)} required /><small>O resto, já sem a tarifa do Asaas, vai para ele.</small></label>
    <div className="dupla"><label className="campo">Comissão dele quando vende os seus planos<select name="tipo" defaultValue={r?.tipo ?? "percentual"}><option value="percentual">Porcentagem</option><option value="fixo">Valor fixo em reais</option></select></label>
      <label className="campo">Quanto<input type="text" inputMode="decimal" name="valor" defaultValue={r ? br(r.tipo === "fixo" ? r.valor / 100 : r.valor) : ""} placeholder="30" required /><small>Com 0, vale a comissão que estiver no produto.</small></label></div>
    {r && <label className="campo">Chave de API da conta Asaas dele, para o saque<input type="password" name="conta_chave" autoComplete="off" placeholder={r.conta_chave ? "Já ligada. Preencha só para trocar" : ""} /><small>Com ela o revendedor vê o saldo e saca pelo painel, sempre para o Pix do CPF ou CNPJ dele. Fica guardada cifrada.</small></label>}
    {r && <label className="fila"><input type="checkbox" name="ativo" defaultChecked={r.ativo} /> Pode vender</label>}</>;
}

export default async function Revendedores() {
  await exigeDono();
  const c = await config(), db = banco(), [l, todos] = await Promise.all([pega<Revendedor[]>(db.from("revendedores").select("*").order("nome")),
    pega<(Plano & { sistemas: Sistema })[]>(db.from("planos").select("*, sistemas!inner(*)").order("centavos"))]);
  const planos = todos.filter((p) => !p.revendedor_id && p.ativo && p.sistemas.ativo), sistemas = await pega<Pick<Sistema, "id" | "nome">[]>(db.from("sistemas").select("id, nome").order("nome"));
  const limites = await pega<{ revendedor_id: string; sistema_id: string; quantos: number }[]>(db.from("limites").select("*")), comVaga = await Promise.all(l.map((r) => pega<Vaga[]>(db.rpc("vagas", { p_rev: r.id }))));
  // Tem lugar para sistemas próprios, ou já criou algum: é revendedor. Os outros são parceiros
  const revende = (id: string) => todos.some((p) => p.revendedor_id === id) || comVaga[l.findIndex((r) => r.id === id)].some((v) => v.quantos > 0);
  return <><h1>Parceiros e revendedores</h1><p className="mut">Parceiro vende os seus planos e ganha comissão. Revendedor vende os sistemas dele, e você ganha a sua taxa. A cada mensalidade paga, o Asaas separa a parte de cada um. A deles cai direto na conta de cada um, já sem a tarifa.</p><div className="duas">
    {l.length > 0 && <section className="papel">{l.map((r) => <details key={r.id}><summary><span>{r.nome}{!r.ativo && " (parado)"} <span className="selo">{revende(r.id) ? "Revendedor" : "Parceiro"}</span><br /><small>{revende(r.id) ? `Sua taxa ${br(r.taxa)}%` : "Vende os seus planos"}{Number(r.valor) > 0 && `, comissão dele ${r.tipo === "fixo" ? brl(r.valor) : `${br(r.valor)}%`}`}</small></span></summary><div className="pilha">
      <h3>Sistemas dele</h3>
      {todos.filter((p) => p.revendedor_id === r.id).map((p) => <p key={p.id}><b>{p.nome}</b>, {brl(p.centavos)} por mês <small>em {p.sistemas.nome}{!p.ativo && ", fora de venda"}</small><br /><a className="cod" href={`/assinar/${p.sistemas.slug}/${p.codigo}`}>{enderecoDoSite()}/assinar/{p.sistemas.slug}/{p.codigo}</a></p>)}
      <details><summary>Quantos ele pode cadastrar{!limites.some((m) => m.revendedor_id === r.id && m.quantos) && " (nenhum ainda)"}</summary><Formulario acao={salvarLimites} botao="Salvar limites" sec><input type="hidden" name="id" value={r.id} /><p className="mut">Conforme o plano que ele comprou. Ele mesmo cadastra no painel dele, até este número.</p>
        <div className="dupla">{sistemas.map((s) => <label className="campo" key={s.id}>Em {s.nome}<input type="number" name={`limite-${s.id}`} min={0} max={1000} defaultValue={limites.find((m) => m.revendedor_id === r.id && m.sistema_id === s.id)?.quantos ?? 0} required /></label>)}</div></Formulario></details>
      <details><summary>Cadastrar um sistema dele</summary><Formulario acao={criarProduto} botao="Cadastrar sistema" sec><input type="hidden" name="id" value={r.id} /><div className="dupla"><label className="campo">Nome do sistema<input type="text" name="nome" required maxLength={60} /></label><label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" placeholder="79,90" required /></label><label className="campo">Criado em<select name="sistema">{sistemas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label></div></Formulario></details>
      {r.ativo && planos.some((p) => p.comissao || Number(r.valor) > 0) && <h3>Links dele para os seus planos</h3>}
      {r.ativo && planos.filter((p) => p.comissao || Number(r.valor) > 0).map((p) => <p key={p.id}><small>{p.sistemas.nome}: {p.nome}</small><br /><a className="cod" href={`/assinar/${p.sistemas.slug}/${p.codigo}?r=${r.codigo}`}>{enderecoDoSite()}/assinar/{p.sistemas.slug}/{p.codigo}?r={r.codigo}</a></p>)}
      <h3>Painel dele</h3>
      <p className="mut">{r.user_id ? `${r.nome} já entra no painel com o e-mail ${r.email}.` : "Ele cadastra os produtos dele e acompanha as próprias vendas e clientes. Não vê os seus números nem os de outros revendedores."}</p>
      {r.user_id ? <Certeza acao={tirarAcesso} id={r.id} botao="Tirar o acesso ao painel" aviso="Ele deixa de entrar. As vendas e a parte dele continuam. Para voltar, crie um convite novo." />
        : <Formulario acao={convidarRevendedor} botao="Criar convite para o painel" sec><input type="hidden" name="id" value={r.id} /></Formulario>}
      <details><summary>Editar o cadastro</summary><Formulario acao={salvarRevendedor} botao="Salvar" sec><Campos r={r} taxa={c.taxa} /></Formulario></details></div></details>)}</section>}
    <section className="papel pilha"><h2>Cadastrar quem já tem conta no Asaas</h2><p className="mut">Para todos os outros, mande a página de parceiros, que está em Produtos. A pessoa se cadastra só na PagLiber e aparece aqui sozinha. Depois você pode mudar a comissão dela.</p><Formulario acao={salvarRevendedor} botao="Cadastrar"><Campos taxa={c.taxa} /></Formulario></section>
  </div></>;
}
