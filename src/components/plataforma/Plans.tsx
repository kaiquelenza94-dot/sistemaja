import Link from "next/link";
import { Icon } from "@/components/AdminShell";
import { brl } from "@/lib/format";
import { COMING_SOON, PLAN_SHOW, RECOMMENDED_PLAN, clientsToCover, planItems } from "@/lib/plataforma";
import { Check } from "./NicheCards";

export type PlanRow = { id: string; name: string; price_cents: number; max_systems: number; max_clients: number; features: string[] };
type Props = { plans: PlanRow[]; examplePrice: number; fee: number; stepPrice: number; stepClients: number };

const num = (n: number) => n.toLocaleString("pt-BR");
const short = (c: number) => brl(c).replace(",00", "");
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

const INCLUDED: [string, string, string][] = [
  ["layers", "Sistema completo do nicho", "Todas as funções, sem versão reduzida."],
  ["site", "Site para o cliente final", "Com a marca de cada negócio."],
  ["card", "Venda e cobrança pelo link", "Pix, boleto ou cartão, todo mês."],
  ["chart", "Seu painel de assinante", "Clientes, receita e quem está em atraso."],
  ["megaphone", "Seu site de vendas", "Página sua para divulgar os sistemas."],
  ["play", "Tutoriais em vídeo", "Narrados, para você e para os seus clientes."],
];

export default function Plans({ plans, examplePrice, fee, stepPrice, stepClients }: Props) {
  const signup = `/entrar?next=${encodeURIComponent("/painel/novo")}`;
  const rows: [string, (p: PlanRow) => string][] = [
    ["Sistemas que você pode vender", (p) => num(p.max_systems)],
    ["Clientes somados", (p) => num(p.max_clients)],
    ["Custo por sistema", (p) => brl(Math.round(p.price_cents / p.max_systems))],
    ["Custo por cliente, com o plano cheio", (p) => brl(Math.round(p.price_cents / p.max_clients))],
    ["Clientes que pagam o plano", (p) => num(clientsToCover(p.price_cents, examplePrice, fee))],
  ];
  const faq: [string, string][] = [
    ["O que conta como sistema?", "Cada nicho que você coloca à venda com nome, logo e preço seus. Exemplo: um sistema para barbearias e outro para clínicas são dois sistemas."],
    ["O que conta como cliente?", "Cada negócio que assina o sistema de você, como uma barbearia ou uma clínica. As pessoas que agendam ou compram nesses negócios não entram na conta."],
    ["E se eu passar do limite de clientes?", `Você não precisa trocar de plano: cada ${num(stepClients)} clientes a mais custam ${brl(stepPrice)} por mês.`],
    ...(fee > 0 ? [["Tem alguma taxa além da mensalidade?", `Sim. Quando um cliente seu paga a mensalidade dele pela plataforma, ${brl(fee)} ficam com o SistemaJá e o restante é seu, menos a tarifa do meio de pagamento. Cliente em teste ou em atraso não gera taxa.`] as [string, string]] : []),
    ["Como funciona o teste grátis?", "São 7 dias, sem cartão, para montar 1 sistema e ver tudo funcionando. Depois você escolhe o plano. Se não quiser continuar, não paga nada."],
    ["Posso mudar de plano depois?", "Pode, quando quiser. Ao subir no meio do mês, você paga só a diferença dos dias que faltam."],
  ];
  return (
    <div className="space-y-8">
      <div className="grid gap-5 pt-3 lg:grid-cols-3">
        {plans.map((p) => {
          const s = PLAN_SHOW[p.name], top = p.name === RECOMMENDED_PLAN, cover = clientsToCover(p.price_cents, examplePrice, fee);
          return (
            <div key={p.id} className={`plano-card ${top ? "plano-top" : ""}`}>
              {top && <span className="plano-selo">Mais indicado</span>}
              <p className="text-xs font-bold uppercase tracking-[0.16em] brand-text">{s?.tag}</p>
              <h3 className="font-display mt-2 text-3xl font-bold text-white">{p.name}</h3>
              <p className="mt-2 text-sm text-slate-300 lg:min-h-10">{s?.who}</p>
              <p className="mt-5 text-5xl font-extrabold tracking-tight text-white">{short(p.price_cents)}<span className="text-base font-medium text-slate-300"> /mês</span></p>
              <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 text-center">
                {[[num(p.max_systems), p.max_systems === 1 ? "sistema" : "sistemas"], [num(p.max_clients), "clientes"]].map(([v, l]) => (
                  <div key={l} className="bg-[#0b1122] px-2 py-3"><p className="text-2xl font-bold text-white">{v}</p><p className="text-xs text-slate-300">{l}</p></div>
                ))}
              </div>
              <ul className="my-6 flex-1 space-y-3 text-sm text-slate-200">
                {[...planItems(p.features), ...(s ? [s.extra] : [])].map((f) => (
                  <li key={f} className="flex gap-2.5"><Check /><span>{f}{COMING_SOON.includes(f) && <span className="ml-2 rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-slate-300">em breve</span>}</span></li>
                ))}
              </ul>
              <p className="mb-4 rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-200"><b className="text-white">{plural(cover, "cliente", "clientes")}</b> pagando {brl(examplePrice)} já {cover === 1 ? "cobre" : "cobrem"} o plano.</p>
              <Link href={signup} className={`${top ? "btn" : "btn-outline"} w-full py-3`}>{s?.cta ?? "Começar"}</Link>
              <p className="mt-3 text-center text-xs text-slate-300">7 dias grátis, sem cartão</p>
            </div>
          );
        })}
      </div>

      <div className="plano-painel p-6 sm:p-8">
        <h3 className="text-lg font-bold text-white">Incluído em todos os planos</h3>
        <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {INCLUDED.map(([i, t, d]) => (
            <div key={t} className="flex gap-3">
              <span className="nicho-icone"><Icon name={i} /></span>
              <div><p className="font-semibold text-white">{t}</p><p className="text-sm text-slate-300">{d}</p></div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="plano-painel overflow-hidden">
          <h3 className="px-5 pt-6 text-lg font-bold text-white sm:px-6">Compare os números</h3>
          <table className="plano-tabela mt-4 w-full text-sm">
            <thead><tr><td />{plans.map((p) => <th key={p.id} scope="col" className={p.name === RECOMMENDED_PLAN ? "dest" : ""}>{p.name}</th>)}</tr></thead>
            <tbody>
              {rows.map(([l, f]) => <tr key={l}><th scope="row">{l}</th>{plans.map((p) => <td key={p.id} className={p.name === RECOMMENDED_PLAN ? "dest" : ""}>{f(p)}</td>)}</tr>)}
            </tbody>
          </table>
          <p className="px-5 pb-6 pt-4 text-xs text-slate-300 sm:px-6">Conta feita com o cliente pagando {brl(examplePrice)} por mês{fee > 0 ? `, já sem a taxa de ${brl(fee)}` : ""}. Não inclui a tarifa do meio de pagamento. Quem define o preço é você.</p>
        </div>
        <div className="plano-painel px-5 py-3 sm:px-6">
          {faq.map(([q, a], i) => (
            <details key={q} className="plano-faq" open={i === 0}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </div>
    </div>
  );
}
