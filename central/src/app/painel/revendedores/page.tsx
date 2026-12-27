import { Certeza, Formulario } from "@/components/Formulario";
import { convidarRevendedor, criarProduto, salvarLimites, salvarRevendedor, tirarAcesso } from "@/lib/acoes";
import { banco, config, pega, type Plano, type Revendedor, type Sistema } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const br = (n: number) => String(n).replace(".", ",");
function Campos({ r, taxa }: { r?: Revendedor; taxa: number }) {
  return <>{r && <input type="hidden" name="id" value={r.id} />}
    <label className="campo">Nome<input type="text" name="nome" defaultValue={r?.nome} required maxLength={80} /></label>
    <label className="campo">E-mail<input type="email" name="email" defaultValue={r?.email} /></label>
    <label className="campo">Código da carteira no Asaas (walletId)<input type="text" name="carteira" defaultValue={r?.carteira} required /><small>O revendedor precisa ter conta no Asaas. Ele encontra o código em Integrações.</small></label>
    <label className="campo">Sua taxa quando ele vende os sistemas dele, em %<input type="text" inputMode="decimal" name="taxa" defaultValue={br(r?.taxa ?? taxa)} required /><small>O resto, já sem a tarifa do Asaas, vai para ele.</small></label>
    <div className="dupla"><label className="campo">Comissão dele quando vende os seus planos<select name="tipo" defaultValue={r?.tipo ?? "percentual"}><option value="percentual">Porcentagem</option><option value="fixo">Valor fixo em reais</option></select></label>
      <label className="campo">Quanto<input type="text" inputMode="decimal" name="valor" defaultValue={r ? br(r.tipo === "fixo" ? r.valor / 100 : r.valor) : ""} placeholder="30" required /><small>Use 0 se ele só vende os sistemas dele.</small></label></div>
    {r && <label className="campo">Chave de API da conta Asaas dele, para o saque<input type="password" name="conta_chave" autoComplete="off" placeholder={r.conta_chave ? "Já ligada. Preencha só para trocar" : ""} /><small>Com ela o revendedor vê o saldo e saca pelo painel, sempre para o Pix do CPF ou CNPJ dele. Fica guardada cifrada.</small></label>}
    {r && <label className="fila"><input type="checkbox" name="ativo" defaultChecked={r.ativo} /> Pode vender</label>}</>;
}

export default async function Revendedores() {
  await exigeDono();
  const c = await config(), db = banco(), [l, todos] = await Promise.all([pega<Revendedor[]>(db.from("revendedores").select("*").order("nome")),
    pega<(Plano & { sistemas: Sistema })[]>(db.from("planos").select("*, sistemas!inner(*)").order("centavos"))]);
  const planos = todos.filter((p) => !p.revendedor_id && p.ativo && p.sistemas.ativo), sistemas = await pega<Pick<Sistema, "id" | "nome">[]>(db.from("sistemas").select("id, nome").order("nome"));
  const limites = await pega<{ revendedor_id: string; sistema_id: string; quantos: number }[]>(db.from("limites").select("*"));
  return <><h1>Revendedores</h1><p className="mut">A cada mensalidade paga, o Asaas separa a parte de cada um. A do revendedor cai direto na conta Asaas dele, já sem a tarifa.</p><div className="duas">
    {l.length > 0 && <section className="papel">{l.map((r) => <details key={r.id}><summary><span>{r.nome}{!r.ativo && " (parado)"}<br /><small>Sua taxa {br(r.taxa)}%{Number(r.valor) > 0 && `, comissão dele ${r.tipo === "fixo" ? brl(r.valor) : `${br(r.valor)}%`}`}</small></span></summary><div className="pilha">
      <h3>Sistemas dele</h3>
      {todos.filter((p) => p.revendedor_id === r.id).map((p) => <p key={p.id}><b>{p.nome}</b>, {brl(p.centavos)} por mês <small>em {p.sistemas.nome}{!p.ativo && ", fora de venda"}</small><br /><a className="cod" href={`/assinar/${p.sistemas.slug}/${p.codigo}`}>{enderecoDoSite()}/assinar/{p.sistemas.slug}/{p.codigo}</a></p>)}
      <details><summary>Quantos ele pode cadastrar{!limites.some((m) => m.revendedor_id === r.id && m.quantos) && " (nenhum ainda)"}</summary><Formulario acao={salvarLimites} botao="Salvar limites" sec><input type="hidden" name="id" value={r.id} /><p className="mut">Conforme o plano que ele comprou. Ele mesmo cadastra no painel dele, até este número.</p>
        <div className="dupla">{sistemas.map((s) => <label className="campo" key={s.id}>Em {s.nome}<input type="number" name={`limite-${s.id}`} min={0} max={1000} defaultValue={limites.find((m) => m.revendedor_id === r.id && m.sistema_id === s.id)?.quantos ?? 0} required /></label>)}</div></Formulario></details>
      <details><summary>Cadastrar um sistema dele</summary><Formulario acao={criarProduto} botao="Cadastrar sistema" sec><input type="hidden" name="id" value={r.id} /><div className="dupla"><label className="campo">Nome do sistema<input type="text" name="nome" required maxLength={60} /></label><label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" placeholder="79,90" required /></label><label className="campo">Criado em<select name="sistema">{sistemas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label></div></Formulario></details>
      {r.ativo && Number(r.valor) > 0 && planos.length > 0 && <h3>Links dele para os seus planos</h3>}
      {r.ativo && Number(r.valor) > 0 && planos.map((p) => <p key={p.id}><small>{p.sistemas.nome}: {p.nome}</small><br /><a className="cod" href={`/assinar/${p.sistemas.slug}/${p.codigo}?r=${r.codigo}`}>{enderecoDoSite()}/assinar/{p.sistemas.slug}/{p.codigo}?r={r.codigo}</a></p>)}
      <h3>Painel dele</h3>
      <p className="mut">{r.user_id ? `${r.nome} já entra no painel com o e-mail ${r.email}.` : "Ele cadastra os produtos dele e acompanha as próprias vendas e clientes. Não vê os seus números nem os de outros revendedores."}</p>
      {r.user_id ? <Certeza acao={tirarAcesso} id={r.id} botao="Tirar o acesso ao painel" aviso="Ele deixa de entrar. As vendas e a parte dele continuam. Para voltar, crie um convite novo." />
        : <Formulario acao={convidarRevendedor} botao="Criar convite para o painel" sec><input type="hidden" name="id" value={r.id} /></Formulario>}
      <details><summary>Editar o cadastro</summary><Formulario acao={salvarRevendedor} botao="Salvar" sec><Campos r={r} taxa={c.taxa} /></Formulario></details></div></details>)}</section>}
    <section className="papel pilha"><h2>Novo revendedor</h2><Formulario acao={salvarRevendedor} botao="Cadastrar"><Campos taxa={c.taxa} /></Formulario></section>
  </div></>;
}
