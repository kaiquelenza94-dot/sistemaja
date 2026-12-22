import Link from "next/link";
import { brl } from "@/lib/format";
import { loadOwner } from "@/lib/dono";
import { daysLeft, isExpired } from "@/lib/metrics";
import { setSubscriberBlocked, setSubscriberPlace, setSubscriberPlan } from "@/lib/actions/dono";
import { extendSubscriber, setExtraClients } from "@/lib/actions/venda";
import { StatusCards } from "@/components/Analytics";
import BrazilMap, { type PlaceTotals } from "@/components/BrazilMap";
import PlaceFields from "@/components/PlaceFields";
import ExtendMenu from "@/components/ExtendMenu";
import ResetLinkButton from "@/components/ResetLinkButton";

/** Painel do dono da plataforma (você). */
const STATUS: Record<string, [string, string]> = {
  trial: ["Teste grátis", "bg-blue-100 text-blue-700"], active: ["Ativo", "bg-green-100 text-green-700"],
  pending: ["Aguardando pagamento", "bg-amber-100 text-amber-700"], overdue: ["Atrasado", "bg-red-100 text-red-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-600"],
};

export default async function OwnerAdmin({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const { supabase, plans, rows, recs, products, clientSys } = await loadOwner();
  const { data: map } = await supabase.rpc("owner_map");
  const geo = map as PlaceTotals | null;
  const finals = geo?.finals ?? 0, num = (n: number) => n.toLocaleString("pt-BR");
  const active = rows.filter((r) => r.status === "active" && !r.blocked);
  const mrr = active.reduce((t, r) => t + (r.platform_plans?.price_cents ?? 0), 0);
  const gmv = rows.reduce((t, r) => t + r.revenue, 0);
  const totalClients = rows.reduce((t, r) => t + r.clients, 0);
  const open = typeof sp.ver === "string" ? sp.ver : "";
  const list = [...rows].sort((a, b) => (a.expires ?? "9").localeCompare(b.expires ?? "9"));

  return (
    <div className="space-y-6">
      <div className="hero-grad rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold">Sua plataforma hoje</h2>
        <p className="mt-2 max-w-xl text-slate-400">{active.length} assinantes pagando e {products.length} sistemas à venda. Seus assinantes atendem {num(totalClients)} {totalClients === 1 ? "negócio, que paga" : "negócios, que pagam"} {brl(gmv)} por mês a eles e {totalClients === 1 ? "atende" : "atendem"} {num(finals)} {finals === 1 ? "cliente final" : "clientes finais"}. Sua receita recorrente é {brl(mrr)} por mês.</p>
      </div>
      <StatusCards list={recs} totalLabel="Total de assinantes" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[["Sua receita mensal", brl(mrr), "assinaturas ativas"], ["Sistemas criados", num(products.length), "à venda pelos assinantes"], ["Clientes dos assinantes", num(totalClients), "negócios que usam os sistemas"], ["Clientes finais", num(finals), "clientes desses negócios"], ["Movimentam por mês", brl(gmv), "pago pelos negócios"]].map(([l, v, h]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="text-2xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>
        ))}
      </div>

      {geo && <BrazilMap data={geo} kinds={[["s", "Assinantes"], ["b", "Negócios"], ["c", "Clientes finais"]]} title="Onde estão seus clientes" hint="Assinantes, os negócios que eles atendem e os clientes desses negócios." />}

      <div className="card p-0">
        <div className="flex items-center justify-between p-5 pb-3"><h3 className="font-bold">Assinantes da plataforma</h3><Link href="/admin/assinantes/novo" className="btn px-3 py-1.5 text-xs">+ Cadastrar assinante</Link></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Nome</th><th className="p-3">E-mail</th><th className="p-3">Plano</th><th className="p-3">Status</th><th className="p-3">Expira em</th><th className="p-3">Sistemas</th><th className="p-3">Clientes</th><th className="p-3">Vende/mês</th><th className="p-3">Ações</th></tr></thead>
            <tbody>
              {list.map((s) => {
                const d = daysLeft(s.expires);
                const exp = isExpired({ group: "", created: s.created_at, expires: s.expires, canceled: s.status === "canceled", revenue: 0 });
                const st: [string, string] = s.blocked ? ["Bloqueado", "bg-red-100 text-red-700"] : exp ? ["Expirado", "bg-red-100 text-red-700"] : d !== null && d <= 7 ? [`Expira em ${d} ${d === 1 ? "dia" : "dias"}`, "bg-amber-100 text-amber-700"] : STATUS[s.status] ?? [s.status, ""];
                return (
                  <tr key={s.id} className="border-t border-slate-100">
                    <td className="p-3"><Link href={`/admin?ver=${s.id}`} className="font-semibold hover:underline">{s.profiles?.full_name || "—"}</Link><div className="text-xs text-slate-500">{s.profiles?.phone}</div>{s.profiles?.uf && <div className="text-xs text-slate-500">{s.profiles.city ? `${s.profiles.city}, ` : ""}{s.profiles.uf}</div>}</td>
                    <td className="p-3 text-slate-500">{s.email}</td>
                    <td className="p-3">{s.platform_plans?.name}</td>
                    <td className="p-3"><span className={`badge ${st[1]}`}>{st[0]}</span></td>
                    <td className="p-3">{s.expires ? new Date(s.expires).toLocaleDateString("pt-BR") : "Sem data"}</td>
                    <td className="p-3">{s.systems}/{s.platform_plans?.max_systems}</td>
                    <td className="p-3">{s.clients}/{(s.platform_plans?.max_clients ?? 0) + s.extra_clients}<div className="whitespace-nowrap text-xs text-slate-500">{num(geo?.owners[s.user_id] ?? 0)} finais</div></td>
                    <td className="p-3 font-semibold">{brl(s.revenue)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <details className="relative inline-block">
                          <summary className="btn-outline cursor-pointer list-none px-3 py-1.5 text-xs">Editar</summary>
                          <div className="card mt-2 w-72 space-y-3">
                            <form action={setSubscriberPlan} className="space-y-2">
                              <input type="hidden" name="id" value={s.id} />
                              <label className="label">Plano</label>
                              <select name="plan_id" defaultValue={s.plan_id} className="input">{plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({brl(p.price_cents)})</option>)}</select>
                              <button className="btn w-full">Trocar plano</button>
                            </form>
                            <form action={setExtraClients} className="space-y-2">
                              <input type="hidden" name="id" value={s.id} />
                              <label className="label">Clientes extras liberados</label>
                              <input name="extra" type="number" step="100" min="0" defaultValue={s.extra_clients} className="input" />
                              <button className="btn-outline w-full">Salvar extras</button>
                            </form>
                            <form action={setSubscriberPlace} className="space-y-2">
                              <input type="hidden" name="user_id" value={s.user_id} />
                              <PlaceFields uf={s.profiles?.uf} city={s.profiles?.city} className="space-y-2" />
                              <button className="btn-outline w-full">Salvar localização</button>
                            </form>
                            <form action={setSubscriberBlocked}>
                              <input type="hidden" name="id" value={s.id} /><input type="hidden" name="blocked" value={s.blocked ? "0" : "1"} />
                              <button className="btn-outline w-full">{s.blocked ? "Liberar acesso" : "Bloquear acesso"}</button>
                            </form>
                          </div>
                        </details>
                        <ResetLinkButton userId={s.user_id} phone={s.profiles?.phone} />
                        <ExtendMenu id={s.id} action={extendSubscriber} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {open && (() => {
        const s = rows.find((r) => r.id === open);
        if (!s) return null;
        return (
          <div className="card">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Sistemas de {s.profiles?.full_name}</h3><Link href="/admin" className="text-sm brand-text">Fechar</Link></div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Sistema</th><th className="p-3">Nicho</th><th className="p-3">Cobra</th><th className="p-3">Clientes</th><th className="p-3">Vende/mês</th></tr></thead>
              <tbody>{s.perProduct.map((p) => <tr key={p.id} className="border-t border-slate-100"><td className="p-3 font-semibold">{p.name}</td><td className="p-3">{(p.niches as unknown as { name: string } | null)?.name}</td><td className="p-3">{brl(p.price_cents)}</td><td className="p-3">{p.clients}</td><td className="p-3">{brl(p.revenue)}</td></tr>)}
                {s.perProduct.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">Ainda não criou sistemas para vender.</td></tr>}</tbody>
            </table>
          </div>
        );
      })()}
      <p className="text-xs text-slate-400">{clientSys.length} negócios cadastrados no total (incluindo cancelados e expirados).</p>
    </div>
  );
}
