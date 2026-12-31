import { loadMember, SUB_LABEL, SUB_TONE } from "@/lib/portal";
import { brl } from "@/lib/format";
import { isPet } from "@/lib/petshop";
import { MyPackages } from "@/components/petshop/Site";
import Link from "next/link";
import ClientPlanForm from "../minha-conta/ClientPlanForm";

export default async function MeuPlano({ params, searchParams }: PageProps<"/s/[slug]/meu-plano">) {
  const { slug } = await params;
  const sp = await searchParams;
  const m = await loadMember(slug, `/meu-plano${typeof sp.plano === "string" ? `?plano=${sp.plano}` : ""}`);
  const { data: plans } = await m.supabase.from("client_plans").select("*").eq("system_id", m.s.id).eq("active", true).order("sort");
  const chosen = typeof sp.plano === "string" ? plans?.find((p) => p.id === sp.plano) : null;
  const current = m.subs.filter((x) => x.status !== "canceled");
  return (
    <div className="space-y-6">
      {isPet(m.s.niche_slug) && <MyPackages slug={slug} />}
      {chosen && (
        <div className="card">
          <h2 className="font-bold text-slate-900">Assinar: {chosen.name} · {brl(chosen.price_cents)}/mês</h2>
          <p className="text-sm text-slate-500">Pague por Pix, boleto ou cartão. Renova todo mês e você pode cancelar quando quiser falando com a gente.</p>
          <ClientPlanForm planId={chosen.id} />
        </div>
      )}
      <section>
        <h2 className="mb-3 text-lg font-bold text-slate-900">Meus planos</h2>
        {current.length === 0 ? <p className="card text-sm text-slate-500">Você ainda não tem plano. Escolha um abaixo.</p> : (
          <div className="grid gap-4 md:grid-cols-2">
            {current.map((sub) => {
              const p = sub.client_plans;
              return (
                <div key={sub.id} className="card">
                  <div className="flex items-center justify-between"><h3 className="text-lg font-bold text-slate-900">{p?.name}</h3><span className={`badge ${SUB_TONE[sub.status]}`}>{SUB_LABEL[sub.status]}</span></div>
                  <p className="text-sm text-slate-500">{brl(p?.price_cents ?? 0)}/mês</p>
                  {sub.status === "active" && p?.included_visits && (
                    <div className="mt-3">
                      <p className="text-xs text-slate-500">{m.usedThisMonth} de {p.included_visits} atendimentos usados neste mês</p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${Math.min(100, (m.usedThisMonth / p.included_visits) * 100)}%` }} /></div>
                    </div>
                  )}
                  <ul className="mt-3 space-y-1 text-sm text-slate-600">{((p?.benefits as string[]) ?? []).map((b) => <li key={b}>✓ {b}</li>)}</ul>
                  {sub.status !== "active" && sub.payment_url && <a href={sub.payment_url} target="_blank" className="btn mt-4">Pagar agora</a>}
                </div>
              );
            })}
          </div>
        )}
      </section>
      {plans && plans.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-slate-900">Planos disponíveis</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="card flex flex-col">
                <h3 className="font-bold text-slate-900">{p.name}</h3>
                <p className="mt-1 text-2xl font-extrabold brand-text">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">{p.kind === "pacote" ? " pagamento antecipado" : "/mês"}</span></p>
                <ul className="mt-2 flex-1 space-y-1 text-sm text-slate-600">
                  <li>✓ {p.included_visits ? `${p.included_visits} atendimentos por mês` : "Atendimentos ilimitados"}</li>
                  {(p.benefits as string[]).map((b) => <li key={b}>✓ {b}</li>)}
                </ul>
                <Link href={`${m.base}/meu-plano?plano=${p.id}`} className="btn mt-4">Assinar</Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
