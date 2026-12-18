import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import { systemUrl } from "@/lib/tenant";
import { deleteSystem, startTrial, toggleSystemActive } from "@/lib/actions/painel";
import ConfirmButton from "@/components/ConfirmButton";
import { brl, todayBR } from "@/lib/format";

const STATUS: Record<string, [string, string]> = {
  trial: ["Teste grátis", "bg-blue-100 text-blue-700"],
  active: ["Ativa", "bg-green-100 text-green-700"],
  pending: ["Aguardando pagamento", "bg-amber-100 text-amber-700"],
  overdue: ["Pagamento atrasado", "bg-red-100 text-red-700"],
  canceled: ["Cancelada", "bg-slate-100 text-slate-600"],
};

export default async function PainelPage({ searchParams }: PageProps<"/painel">) {
  const sp = await searchParams;
  const { supabase, user } = await getUser();
  const [{ data: systems }, { data: sub }, { data: limit }, { data: profile }] = await Promise.all([
    supabase.from("systems").select("*, niches(name,icon)").eq("owner_id", user!.id).order("created_at"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name,max_systems)").eq("user_id", user!.id).maybeSingle(),
    supabase.rpc("my_system_limit"),
    supabase.from("profiles").select("full_name").eq("id", user!.id).maybeSingle(),
  ]);
  const count = systems?.length ?? 0;
  // Visão consolidada de todas as unidades (cada sistema = uma unidade)
  const ids = (systems ?? []).map((x) => x.id);
  const today = todayBR();
  const d0 = new Date(`${today}T00:00:00-03:00`);
  const [{ data: cashM }, { data: apptsT }, { data: membersC }] = ids.length ? await Promise.all([
    supabase.from("cash_entries").select("system_id, kind, amount_cents").in("system_id", ids).gte("occurred_on", `${today.slice(0, 7)}-01`),
    supabase.from("appointments").select("system_id").in("system_id", ids).neq("status", "canceled").gte("starts_at", d0.toISOString()).lt("starts_at", new Date(d0.getTime() + 86400000).toISOString()),
    supabase.from("system_members").select("system_id").in("system_id", ids).eq("role", "client"),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const units = (systems ?? []).map((x) => {
    const c = (cashM ?? []).filter((e) => e.system_id === x.id);
    const tin = c.filter((e) => e.kind === "in").reduce((t, e) => t + e.amount_cents, 0);
    const tout = c.filter((e) => e.kind === "out").reduce((t, e) => t + e.amount_cents, 0);
    return { id: x.id, name: x.name, slug: x.slug, tin, profit: tin - tout,
      today: (apptsT ?? []).filter((a) => a.system_id === x.id).length, clients: (membersC ?? []).filter((m) => m.system_id === x.id).length };
  });
  const canCreate = count < (limit ?? 0);
  const trialExpired = sub?.status === "trial" && new Date(sub.trial_ends_at) < new Date();

  const siteOnline = sub ? !sub.blocked && (sub.status === "active" || (sub.status === "trial" && !trialExpired)) : false;
  const first = (profile?.full_name || user!.email || "").split(" ")[0].split("@")[0];
  return (
    <div className="space-y-6">
      <div className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900">Olá, {first}! 👋</h2>
        <p className="mt-2 max-w-md text-slate-600">Crie sistemas para vários nichos e revenda por mensalidade. Cada um já vem com painel de gestão e site para os clientes.</p>
        {canCreate && <Link href="/painel/novo" className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--brand-d,var(--brand))] px-5 py-2.5 text-sm font-semibold brand-text">Criar novo sistema →</Link>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Sistemas criados", String(count), `de ${sub?.platform_plans?.max_systems ?? 0} no seu plano`], ["Plano", sub?.platform_plans?.name ?? "Sem plano", sub ? (trialExpired ? "Teste encerrado" : STATUS[sub.status]?.[0] ?? "") : "Comece o teste grátis"], ["Teste grátis até", sub?.trial_ends_at ? new Date(sub.trial_ends_at).toLocaleDateString("pt-BR") : "—", "7 dias para experimentar"]].map(([l, v, h]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></div>
        ))}
      </div>
      {sp.criado && (
        <div className="card border-green-200 bg-green-50 text-green-800">
          🎉 Seu sistema foi criado! Abra o painel dele para ajustar serviços, horários e preços, e depois divulgue o link.
        </div>
      )}

      {!sub && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">Comece com 7 dias grátis</h2>
            <p className="text-sm text-slate-600">Crie seu primeiro sistema agora e assine só depois de testar.</p>
          </div>
          <form action={startTrial}><button className="btn">Começar teste grátis</button></form>
        </div>
      )}
      {sub && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            Plano <b>{sub.platform_plans?.name}</b>{" "}
            <span className={`badge ${STATUS[trialExpired ? "overdue" : sub.status]?.[1]}`}>{trialExpired ? "Teste encerrado" : STATUS[sub.status]?.[0]}</span>
            {sub.status === "trial" && !trialExpired && <span className="ml-2 text-slate-500">até {new Date(sub.trial_ends_at).toLocaleDateString("pt-BR")}</span>}
            <span className="ml-2 text-slate-500">· {count} de {sub.platform_plans?.max_systems} sistemas</span>
          </div>
          {sub.status !== "active" && <Link href="/painel/assinatura" className="btn">Assinar agora</Link>}
        </div>
      )}

      {units.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold">Visão geral das unidades</h2>
            <span className="text-xs text-slate-400">Mês atual · cada sistema conta como uma unidade</span>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Unidade</th><th className="p-3 text-right">Agenda hoje</th><th className="p-3 text-right">Clientes</th><th className="p-3 text-right">Faturamento</th><th className="p-3 text-right">Lucro</th></tr></thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="p-3 font-medium"><a href={`/s/${u.slug}/admin/relatorios`} className="hover:underline">{u.name}</a></td>
                  <td className="p-3 text-right">{u.today}</td><td className="p-3 text-right">{u.clients}</td>
                  <td className="p-3 text-right">{brl(u.tin)}</td><td className="p-3 text-right font-semibold">{brl(u.profit)}</td>
                </tr>
              ))}
              {units.length > 1 && (
                <tr className="border-t border-slate-200 font-bold">
                  <td className="p-3">Total</td>
                  <td className="p-3 text-right">{units.reduce((t, u) => t + u.today, 0)}</td><td className="p-3 text-right">{units.reduce((t, u) => t + u.clients, 0)}</td>
                  <td className="p-3 text-right">{brl(units.reduce((t, u) => t + u.tin, 0))}</td><td className="p-3 text-right">{brl(units.reduce((t, u) => t + u.profit, 0))}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Seus sistemas</h2>
        {canCreate ? <Link href="/painel/novo" className="btn">+ Criar sistema</Link>
          : sub && <Link href="/painel/assinatura" className="btn-outline">Fazer upgrade para criar mais</Link>}
      </div>

      {count === 0 ? (
        <div className="card text-center text-slate-600">Você ainda não criou nenhum sistema.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {systems!.map((s) => (
            <div key={s.id} className="card" style={{ ["--brand" as string]: s.primary_color }}>
              <div className="flex items-center gap-3">
                <Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={48} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold">{s.name}</h3>
                  <p className="text-sm text-slate-500">{s.niches?.icon} {s.niches?.name} · {s.active ? (siteOnline ? "No ar" : "Fora do ar (assinatura)") : "Pausado"}</p>
                </div>
              </div>
              <p className="mt-3 truncate text-sm"><a href={systemUrl(s.slug)} target="_blank" className="brand-text underline">{systemUrl(s.slug).replace(/^https?:\/\//, "")}</a></p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`/s/${s.slug}/admin`} className="btn">Painel do sistema</a>
                <form action={toggleSystemActive}>
                  <input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} />
                  <button className="btn-outline">{s.active ? "Pausar site" : "Reativar site"}</button>
                </form>
                <a href={`/s/${s.slug}`} target="_blank" className="btn-outline">Ver como cliente</a>
                <form action={deleteSystem} className="ml-auto">
                  <input type="hidden" name="id" value={s.id} />
                  <ConfirmButton message={`Apagar "${s.name}" e todos os dados dele? Não dá para desfazer.`}>Apagar</ConfirmButton>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
