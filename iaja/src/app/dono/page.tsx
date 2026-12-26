import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { MarcaIaja } from "@/components/Marca";
import { CATALOGO, chave, dolar, iasLigadas, type Fornecedor } from "@/lib/ia/catalogo";
import { brl } from "@/lib/marca";
import { Marcas, type LinhaMarca } from "./Marcas";

const FORNECEDORES: [Fornecedor, string][] = [["openai", "OpenAI"], ["anthropic", "Anthropic"], ["google", "Google"], ["xai", "xAI"], ["deepseek", "DeepSeek"], ["fal", "fal.ai"]];

export default async function Dono() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?para=/dono");
  const { data } = await supabase.rpc("owner_overview");
  if (!data) redirect("/painel");
  const custo = (micros: number) => brl((micros / 1e6) * dolar() * 100);
  const marcas = (data.brands as (Omit<LinhaMarca, "custo"> & { cost_micros: number })[]).map(({ cost_micros, ...b }) => ({ ...b, custo: custo(cost_micros) }));
  const cartoes = [["Marcas", String(marcas.length), `${marcas.filter((b) => b.status === "active").length} ativas`], ["Clientes na ponta", String(marcas.reduce((t, b) => t + b.clients, 0)), "somando todas as marcas"],
    ["Gasto com IA neste mês", custo(data.cost_micros), `dólar a ${brl(dolar() * 100)}`], ["IAs ligadas", String(iasLigadas().length), `de ${CATALOGO.length}`]];
  return (
    <main className="wrap" style={{ paddingBlock: 24, display: "grid", gap: 24 }}>
      <div className="row sp"><MarcaIaja /><Link className="btn sec" href="/painel">Minha marca</Link></div>
      <h2>Painel do dono</h2>
      <div className="grid" style={{ "--w": "200px" } as React.CSSProperties}>{cartoes.map(([t, v, h]) => <div className="card" key={t}><p className="mut">{t}</p><p className="num">{v}</p><small>{h}</small></div>)}</div>
      <section className="card"><h3>Contas das IAs</h3><p className="mut">A chave de cada conta fica guardada na hospedagem, nunca aqui.</p><div className="chips">{FORNECEDORES.map(([id, n]) => <span className={`tag ${chave(id) ? "ok" : "warn"}`} key={id}>{n}: {chave(id) ? "ligada" : "falta a chave"}</span>)}</div></section>
      <h2>Quem revende</h2><Marcas marcas={marcas} />
    </main>
  );
}
