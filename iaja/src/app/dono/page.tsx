import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { MarcaStartia } from "@/components/Marca";
import { CATALOGO, chave, dolar, iasLigadas, type Fornecedor } from "@/lib/ia/catalogo";
import { brl, reais } from "@/lib/marca";
import { asaasDeTeste, asaasLigado } from "@/lib/asaas";
import { Tom, type NomeIcone } from "@/components/Desenhos";
import { Ajustes, Assinantes, Avisos, type Assinante, type Regras } from "./Assinantes";

const FORNECEDORES: [Fornecedor, string][] = [["openai", "OpenAI"], ["anthropic", "Anthropic"], ["google", "Google"], ["xai", "xAI"], ["deepseek", "DeepSeek"], ["fal", "fal.ai"]];

export default async function Dono() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?para=/dono");
  const { data } = await supabase.rpc("owner_overview");
  if (!data) redirect("/painel");
  const subs = data.subs as Assinante[];
  const pagando = subs.filter((s) => s.ok && !s.is_owner).length, ligado = asaasLigado();
  const cartoes: [string, string, string, NomeIcone, string][] = [["Quem revende", String(subs.filter((s) => s.brand).length), `${pagando} com a mensalidade em dia`, "loja", "var(--bd)"], ["Clientes na ponta", String(subs.reduce((t, b) => t + b.clients, 0)), "somando todas as plataformas", "gente", "#38bdf8"],
    ["Mensalidades neste mês", brl(data.received_cents), "pagas pelo Asaas", "din", "#34d399"],
    ["Saldo colocado neste mês", brl(data.topup_cents), "por quem revende e por clientes", "sobe", "#34d399"], ["Gasto com IA neste mês", reais(data.cost_micros), `${reais(data.own_micros)} sai do seu bolso`, "chip", "#fbbf24"],
    ["Taxa das vendas de quem revende", brl(data.fee_cents), "neste mês, antes da taxa do Asaas", "custo", "#34d399"], ["Suas vendas diretas neste mês", brl(data.own_sales_cents), "antes da taxa do Asaas", "coroa", "var(--bd)"],
    ["Uso de IA cobrado", reais(data.billed_micros), `custou ${reais(data.cost_micros - data.own_micros)}, dólar a ${brl(dolar() * 100)}`, "custo", "#a78bfa"]];
  return (
    <main className="wrap" style={{ paddingBlock: 24, display: "grid", gap: 24 }}>
      <div className="row sp"><MarcaStartia /><Link className="btn sec" href="/painel">Minha marca</Link></div>
      <h1>Painel do dono</h1>
      <div className="kpis">{cartoes.map(([t, v, h, i, c]) => <div className="card kpi" style={{ "--c": c } as React.CSSProperties} key={t}><div className="row"><Tom n={i} c={c} /><div><p className="mut">{t}</p><p className="num">{v}</p></div></div><small>{h}</small></div>)}</div>
      <h2>Quem revende</h2><Assinantes lista={subs} />
      <div className="dois"><Ajustes regras={data.platform as Regras} />
        <div className="ajeita"><section className="card ajeita"><h3>Recebimentos</h3><p><span className={`tag ${ligado ? "ok" : "warn"}`}>Asaas: {ligado ? (asaasDeTeste() ? "ligado no modo de teste" : "ligado") : "falta a chave"}</span></p>{ligado && <Avisos />}</section>
          <section className="card"><h3>Contas das IAs</h3><p className="mut">{iasLigadas().length} de {CATALOGO.length} IAs ligadas. A chave de cada conta fica guardada na hospedagem, nunca aqui.</p><div className="chips">{FORNECEDORES.map(([id, n]) => <span className={`tag ${chave(id) ? "ok" : "warn"}`} key={id}>{n}: {chave(id) ? "ligada" : "falta a chave"}</span>)}</div></section></div></div>
    </main>
  );
}
