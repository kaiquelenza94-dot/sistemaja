import { getUser } from "@/lib/supabase/server";
import { brl, daysAgoIso, TZ } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { setSubscriberBlocked, setSubscriberPlan } from "@/lib/actions/dono";
import { AreaChart } from "@/components/charts";

/** Painel do dono da plataforma (você). */
const STATUS: Record<string, string> = { trial: "Teste grátis", active: "Ativo", pending: "Aguardando pagamento", overdue: "Atrasado", canceled: "Cancelado" };

export default async function OwnerAdmin() {
  const { supabase } = await getUser();

  const [{ data: plansList }, { data: subs }, { data: systems }] = await Promise.all([
    supabase.from("platform_plans").select("id,name,price_cents").order("sort"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name,price_cents), profiles(full_name,phone)").order("created_at", { ascending: false }),
    supabase.from("systems").select("id,name,slug,owner_id,niche_slug,created_at").order("created_at", { ascending: false }),
  ]);
  const active = (subs ?? []).filter((s) => s.status === "active");
  const mrr = active.reduce((t, s) => t + (s.platform_plans?.price_cents ?? 0), 0);
  const trials = (subs ?? []).filter((s) => s.status === "trial" && new Date(s.trial_ends_at) > new Date()).length;
  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
  const since = new Date(daysAgoIso(29));
  const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(since.getTime() + i * 86400000)));
  const perDay = new Map(days.map((d) => [d, 0]));
  (subs ?? []).forEach((s) => { const k = dayKey(new Date(s.created_at)); if (perDay.has(k)) perDay.set(k, (perDay.get(k) ?? 0) + 1); });
  const signups = days.map((d) => perDay.get(d) ?? 0);
  const countBy = new Map<string, number>();
  systems?.forEach((s) => countBy.set(s.owner_id, (countBy.get(s.owner_id) ?? 0) + 1));

  return (
    <div className="space-y-6">
      <div className="hero-grad rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold">Sua plataforma hoje</h2>
        <p className="mt-2 max-w-lg text-slate-400">{active.length} assinantes ativos, {trials} em teste e {systems?.length ?? 0} sistemas criados. Receita recorrente de {brl(mrr)} por mês.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card"><p className="text-sm text-slate-500">Receita mensal</p><p className="text-2xl font-bold">{brl(mrr)}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Assinantes ativos</p><p className="text-2xl font-bold">{active.length}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Em teste grátis</p><p className="text-2xl font-bold">{trials}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Sistemas criados</p><p className="text-2xl font-bold">{systems?.length ?? 0}</p></div>
      </div>
      <div className="card">
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Novos assinantes (30 dias)</h2><span className="brand-soft rounded-full px-3 py-1 text-xs font-semibold brand-text">{signups.reduce((a, b) => a + b, 0)}</span></div>
        <AreaChart values={signups} labels={[0, 7, 14, 21, 29].map((i) => days[i].slice(8) + "/" + days[i].slice(5, 7))} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Assinante</th><th className="p-3">Plano</th><th className="p-3">Status</th><th className="p-3">Sistemas</th><th className="p-3">Desde</th><th className="p-3">Controle</th></tr></thead>
          <tbody>
            {subs?.map((s) => (
              <tr key={s.id} className="border-t border-slate-100">
                <td className="p-3">{s.profiles?.full_name || "—"}<br /><span className="text-slate-500">{s.profiles?.phone}</span></td>
                <td className="p-3">
                  <form action={setSubscriberPlan} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={s.id} />
                    <select name="plan_id" defaultValue={s.plan_id} className="input w-auto py-1.5 text-xs">
                      {plansList?.map((p) => <option key={p.id} value={p.id}>{p.name} ({brl(p.price_cents)})</option>)}
                    </select>
                    <button className="btn-outline px-2 py-1.5 text-xs">Trocar</button>
                  </form>
                </td>
                <td className="p-3">{s.blocked ? <span className="badge bg-red-100 text-red-700">Bloqueado</span> : STATUS[s.status] ?? s.status}</td>
                <td className="p-3">{countBy.get(s.user_id) ?? 0}</td>
                <td className="p-3 text-slate-500">{new Date(s.created_at).toLocaleDateString("pt-BR")}</td>
                <td className="p-3">
                  <form action={setSubscriberBlocked}>
                    <input type="hidden" name="id" value={s.id} /><input type="hidden" name="blocked" value={s.blocked ? "0" : "1"} />
                    <button className={s.blocked ? "btn px-3 py-1.5 text-xs" : "btn-outline px-3 py-1.5 text-xs"}>{s.blocked ? "Liberar" : "Bloquear"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2 className="mb-2 font-bold">Últimos sistemas</h2>
        <ul className="space-y-1 text-sm">
          {systems?.slice(0, 30).map((s) => <li key={s.id}><a href={systemUrl(s.slug)} target="_blank" className="underline">{s.name}</a> <span className="text-slate-500">· {s.niche_slug}</span></li>)}
        </ul>
      </div>
    </div>
  );
}
