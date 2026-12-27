import { Copiar } from "@/components/Copiar";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { exigeRevendedor } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const br = (n: number) => String(n).replace(".", ",");

/** Os sistemas do revendedor e, quando ele tem comissão, os planos do dono que ele pode vender. */
export default async function OQueVendo() {
  const eu = await exigeRevendedor(), l = await pega<(Plano & { sistemas: Pick<Sistema, "nome" | "slug" | "ativo"> })[]>(banco().from("planos").select("*, sistemas!inner(nome, slug, ativo)").or(`revendedor_id.eq.${eu.id},revendedor_id.is.null`).order("nome"));
  const meus = l.filter((p) => p.revendedor_id === eu.id), outros = Number(eu.valor) > 0 ? l.filter((p) => !p.revendedor_id && p.ativo && p.sistemas.ativo) : [];
  const item = (p: (typeof l)[number], fim = "") => { const vende = eu.ativo && p.ativo && p.sistemas.ativo, link = `${enderecoDoSite()}/assinar/${p.sistemas.slug}/${p.codigo}${fim}`; return <div className="produto" key={p.id}>
    <div className="fila entre"><b>{p.nome}</b><span className={`selo ${vende ? "ok" : ""}`}>{vende ? "À venda" : "Fora de venda"}</span></div><p>{brl(p.centavos)} por mês <small>em {p.sistemas.nome}</small></p>
    {vende && <><p className="copia um cod">{link}</p><div><Copiar texto={link} botao="Copiar link de venda" /></div></>}</div>; };
  return <><h1>O que eu vendo</h1><div className="duas">
    <section className="papel pilha"><h2>Meus sistemas</h2><p className="mut">De cada venda, já sem a tarifa do Asaas, {br(100 - Number(eu.taxa))}% ficam com você.</p>{meus.length ? <div>{meus.map((p) => item(p))}</div> : <p className="vazio">Nenhum sistema seu ainda. Ele aparece aqui quando for cadastrado para venda.</p>}</section>
    {outros.length > 0 && <section className="papel pilha"><h2>Outros planos que você pode vender</h2><p className="mut">Sua comissão é de {eu.tipo === "fixo" ? `${brl(Number(eu.valor))} por mensalidade paga` : `${br(eu.valor)}% de cada mensalidade paga, já sem a tarifa do Asaas`}.</p><div>{outros.map((p) => item(p, `?r=${eu.codigo}`))}</div></section>}
  </div></>;
}
