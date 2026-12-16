import { loadMember, SUB_LABEL, SUB_TONE } from "@/lib/portal";
import { brl } from "@/lib/format";

export default async function Pagamentos({ params }: PageProps<"/s/[slug]/pagamentos">) {
  const m = await loadMember((await params).slug, "/pagamentos");
  const monthly = m.subs.filter((x) => x.status === "active").reduce((t, x) => t + (x.client_plans?.price_cents ?? 0), 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card"><p className="text-sm text-slate-500">Mensalidade atual</p><p className="mt-1 text-3xl font-bold text-slate-900">{brl(monthly)}</p><p className="text-xs text-slate-400">Soma dos planos ativos</p></div>
        <div className="card"><p className="text-sm text-slate-500">Forma de pagamento</p><p className="mt-1 text-lg font-bold text-slate-900">Pix, boleto ou cartão</p><p className="text-xs text-slate-400">Você escolhe na hora de pagar</p></div>
      </div>
      <div className="card p-0">
        <div className="p-5 pb-2"><h2 className="font-bold text-slate-900">Mensalidades</h2></div>
        {m.subs.length === 0 ? <p className="p-5 pt-2 text-sm text-slate-500">Você ainda não assinou nenhum plano.</p> : (
          <div className="divide-y divide-slate-100">
            {m.subs.map((x) => (
              <div key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="font-semibold text-slate-900">{x.client_plans?.name}</p>
                  <p className="text-sm text-slate-500">{brl(x.client_plans?.price_cents ?? 0)}/mês · desde {new Date(x.created_at).toLocaleDateString("pt-BR")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`badge ${SUB_TONE[x.status]}`}>{SUB_LABEL[x.status]}</span>
                  {x.status !== "active" && x.status !== "canceled" && x.payment_url && <a href={x.payment_url} target="_blank" className="btn px-3 py-1.5 text-xs">Pagar</a>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
