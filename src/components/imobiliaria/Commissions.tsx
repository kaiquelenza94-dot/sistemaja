import Link from "next/link";
import { loadAgents, realtyAccess } from "@/lib/imobiliaria-dados";
import { COMMISSION_STATUS, type Commission } from "@/lib/imobiliaria";
import { commissionStep } from "@/lib/actions/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { PAY_METHODS } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis, small } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";

type Row = Commission & { realty_contracts: { number: number; kind: string; amount_cents: number; fee_cents: number; signed_on: string | null } | null };
/** Comissões dos corretores: nascem na assinatura, liberam quando a imobiliária recebe e entram no caixa quando pagas. */
export default async function Commissions({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const c = await realtyAccess(slug, ["gerente", "corretor", "financeiro"]), { s, a, supabase } = c, f = one(sp.f) || "abertas", pay = c.can(["gerente", "financeiro"]), month = todayBR().slice(0, 7);
  const [rows, agents] = await Promise.all([allRows<Row>((x, y) => supabase.from("realty_commissions").select("*, realty_contracts(number, kind, amount_cents, fee_cents, signed_on)").eq("system_id", s.id).neq("status", "cancelada").order("created_at", { ascending: false }).order("id").range(x, y)), loadAgents(supabase, s.id)]);
  const sum = (l: Row[]) => l.reduce((t, r) => t + r.amount_cents, 0), name = new Map(agents.map((g) => [g.id, g.name])), wait = rows.filter((r) => r.status === "prevista"), free = rows.filter((r) => r.status === "liberada"), paid = rows.filter((r) => r.status === "paga"), list = f === "pagas" ? paid : [...free, ...wait], back = `${a}/comissoes?f=${f}`;
  const by = agents.map((g) => { const l = rows.filter((r) => r.professional_id === g.id); return { g, wait: sum(l.filter((r) => r.status === "prevista")), free: sum(l.filter((r) => r.status === "liberada")), paid: sum(l.filter((r) => r.status === "paga")) }; }).filter((x) => x.wait + x.free + x.paid > 0);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Podem ser pagas", brl(sum(free)), "a imobiliária já recebeu"], ["Esperando receber", brl(sum(wait)), "contratos assinados"], ["Pagas no mês", brl(sum(paid.filter((r) => r.paid_on?.startsWith(month)))), "saíram do caixa"]]} />
      {pay && by.length > 0 && <div className="card overflow-x-auto p-0"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Corretor</th><th className="p-3 text-right">Pode pagar</th><th className="p-3 text-right">Esperando</th><th className="p-3 text-right">Já pago</th></tr></thead><tbody>{by.map((x) => <tr key={x.g.id} className="border-t border-slate-100"><td className="p-3 font-medium">{x.g.name}</td><td className="p-3 text-right font-bold brand-text">{brl(x.free)}</td><td className="p-3 text-right">{brl(x.wait)}</td><td className="p-3 text-right">{brl(x.paid)}</td></tr>)}</tbody></table></div>}
      <Tabs on={f} items={[["abertas", `Em aberto (${free.length + wait.length})`, "?f=abertas"], ["pagas", `Pagas (${paid.length})`, "?f=pagas"]]} />
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhuma comissão aqui. Ela nasce quando o contrato é assinado.</Empty>}{list.map((r) => { const [l, tone] = COMMISSION_STATUS[r.status], k = r.realty_contracts, v = { system_id: s.id, id: r.id, back }; return (
        <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><Link href={`${a}/contratos/${r.contract_id}`} className="min-w-52 flex-1"><b>{name.get(r.professional_id)}</b> <span className="text-slate-500">{r.role === "vendedor" ? "fechou" : "captou"} o contrato nº {k?.number}</span><span className="block text-xs text-slate-500">{k?.kind === "venda" ? "Venda" : "Locação"} · {Number(r.pct).toLocaleString("pt-BR")}% de {brl(k?.fee_cents ?? 0)}{r.paid_on ? ` · paga em ${br(r.paid_on)}` : ""}</span></Link><b>{brl(r.amount_cents)}</b><span className={`badge ${tone}`}>{l}</span>
          {pay && r.status === "liberada" && <form action={commissionStep} className="flex gap-2"><Hidden v={{ ...v, step: "pagar" }} /><select name="method" aria-label="Forma" className="input w-auto py-1.5">{PAY_METHODS.filter(([m]) => m !== "plano").map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select><button className="btn">Pagar</button></form>}
          {pay && r.status === "paga" && <form action={commissionStep}><Hidden v={{ ...v, step: "estornar" }} /><ConfirmButton message="Estornar esse pagamento? O lançamento sai do caixa.">Estornar</ConfirmButton></form>}
          {c.owner && r.status !== "paga" && <details><summary className="cursor-pointer text-xs font-semibold brand-text">Alterar valor</summary><form action={commissionStep} className="mt-2 flex gap-2"><Hidden v={{ ...v, step: "valor" }} /><input name="amount" required inputMode="decimal" defaultValue={(r.amount_cents / 100).toFixed(2).replace(".", ",")} aria-label="Novo valor" className="input w-28 py-1.5" /><button className={small}>Salvar</button></form></details>}</div>); })}</div>
      <p className="text-xs text-slate-500">A porcentagem de quem fecha e de quem capta fica no cadastro de cada corretor. Ela é aplicada sobre a comissão da imobiliária, não sobre o preço do imóvel.</p>
    </div>
  );
}
