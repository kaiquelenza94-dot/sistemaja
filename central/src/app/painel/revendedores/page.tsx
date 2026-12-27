import { Formulario } from "@/components/Formulario";
import { salvarRevendedor } from "@/lib/acoes";
import { banco, pega, type Plano, type Revendedor, type Sistema } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const br = (n: number) => String(n).replace(".", ",");
function Campos({ r }: { r?: Revendedor }) {
  return <>{r && <input type="hidden" name="id" value={r.id} />}
    <label className="campo">Nome<input type="text" name="nome" defaultValue={r?.nome} required maxLength={80} /></label>
    <label className="campo">E-mail<input type="email" name="email" defaultValue={r?.email} /></label>
    <label className="campo">Código da carteira no Asaas (walletId)<input type="text" name="carteira" defaultValue={r?.carteira} required /><small>O revendedor precisa ter conta no Asaas. Ele encontra o código em Integrações.</small></label>
    <div className="dupla"><label className="campo">Comissão<select name="tipo" defaultValue={r?.tipo ?? "percentual"}><option value="percentual">Porcentagem</option><option value="fixo">Valor fixo em reais</option></select></label>
      <label className="campo">Quanto<input type="text" inputMode="decimal" name="valor" defaultValue={r ? br(r.tipo === "fixo" ? r.valor / 100 : r.valor) : ""} placeholder="30" required /></label></div>
    {r && <label className="fila"><input type="checkbox" name="ativo" defaultChecked={r.ativo} /> Pode vender</label>}</>;
}

export default async function Revendedores() {
  await exigeDono();
  const db = banco(), [l, planos] = await Promise.all([pega<Revendedor[]>(db.from("revendedores").select("*").order("nome")),
    pega<(Plano & { sistemas: Sistema })[]>(db.from("planos").select("*, sistemas!inner(*)").eq("ativo", true).eq("sistemas.ativo", true).order("centavos"))]);
  return <><h1>Revendedores</h1><p className="mut">A comissão sai do valor que sobra depois da tarifa e cai direto na conta Asaas do revendedor, a cada mensalidade paga.</p><div className="duas">
    {l.length > 0 && <section className="papel">{l.map((r) => <details key={r.id}><summary><span>{r.nome}, {r.tipo === "fixo" ? `${brl(r.valor)} por mensalidade` : `${br(r.valor)}%`}{!r.ativo && " (parado)"}</span></summary><div className="pilha">
      {r.ativo && planos.map((p) => <p key={p.id}><small>{p.sistemas.nome}: {p.nome}</small><br /><a className="cod" href={`/assinar/${p.sistemas.slug}/${p.codigo}?r=${r.codigo}`}>{enderecoDoSite()}/assinar/{p.sistemas.slug}/{p.codigo}?r={r.codigo}</a></p>)}
      <Formulario acao={salvarRevendedor} botao="Salvar" sec><Campos r={r} /></Formulario></div></details>)}</section>}
    <section className="papel pilha"><h2>Novo revendedor</h2><Formulario acao={salvarRevendedor} botao="Cadastrar"><Campos /></Formulario></section>
  </div></>;
}
