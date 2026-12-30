import { brandVars } from "@/lib/cores";
import { nicheKey } from "@/lib/estetica";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import { systemUrl } from "@/lib/tenant";
import { deleteSystem, startTrial, toggleSystemActive } from "@/lib/actions/painel";
import ConfirmButton from "@/components/ConfirmButton";
import { brl, todayBR } from "@/lib/format";
import { allRows } from "@/lib/estudio-dados";
import { isConsumerApp } from "@/lib/plataforma";
import { loadSubscriber, clientStatus, isPaying, saleUrl, clientRecs } from "@/lib/assinante";
import CopyButton from "@/components/CopyButton";
import { StatusCards } from "@/components/Analytics";
import ClientsTable from "@/components/painel/ClientsTable";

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
  const { products, clients, limits } = await loadSubscriber();
  const { data: tips } = await supabase.from("platform_tips").select("title,body").eq("published", true).order("created_at", { ascending: false }).limit(1);
  const [{ data: systems }, { data: sub }, { data: limit }, { data: profile }] = await Promise.all([
    supabase.from("systems").select("*, niches(name,icon)").eq("owner_id", user!.id).is("offer_id", null).order("created_at"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name,max_systems)").eq("user_id", user!.id).maybeSingle(),
    supabase.rpc("my_system_limit"),
    supabase.from("profiles").select("full_name, is_platform_owner").eq("id", user!.id).maybeSingle(),
  ]);
  const count = systems?.length ?? 0;
  // Apps de treino e nutrição: quem assina é a pessoa que usa, então as assinaturas são vendas do próprio assinante
  const apps = (systems ?? []).filter((x) => isConsumerApp(x.niche_slug));
  const appIds = apps.map((x) => x.id);
  const [enrolled, subscribed] = appIds.length ? await Promise.all([
    allRows<{ system_id: string; price_cents: number; created_at: string }>((a, b) => supabase.from("enrollments").select("system_id, price_cents, created_at").in("system_id", appIds).eq("status", "active").order("id").range(a, b)),
    allRows<{ system_id: string; created_at: string; client_plans: { price_cents: number } | null }>((a, b) => supabase.from("client_subscriptions").select("system_id, created_at, client_plans(price_cents)").in("system_id", appIds).in("status", ["active", "overdue"]).order("id").range(a, b)),
  ]) : [[], []];
  const appSales = [...enrolled, ...subscribed.map((x) => ({ system_id: x.system_id, created_at: x.created_at, price_cents: x.client_plans?.price_cents ?? 0 }))];
  const canCreate = count < (limit ?? 0);
  const trialExpired = sub?.status === "trial" && new Date(sub.trial_ends_at) < new Date();

  // O limite do plano só vem maior que zero com a assinatura em dia (mesma regra que libera os sites)
  const siteOnline = limits.max_systems > 0;
  const active = clients.filter((c) => clientStatus(c) !== "canceled");
  const month = todayBR().slice(0, 7);
  const newThisMonth = (l: { created_at: string }[]) => l.filter((c) => new Date(c.created_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).startsWith(month)).length;
  const byProduct = products.map((p) => {
    const l = active.filter((c) => c.offer_id === p.id);
    return { p, count: l.length, paying: l.filter(isPaying).length, novos: newThisMonth(l), trial: l.filter((c) => clientStatus(c) === "trial").length, revenue: l.filter(isPaying).reduce((t, c) => t + (c.client_price_cents ?? 0), 0) };
  });
  const rows = [
    ...byProduct.map((x) => ({ id: x.p.id, name: x.p.name, niche: x.p.niches?.name ?? x.p.niche_slug, href: `/painel/clientes?sistema=${x.p.id}`, link: saleUrl(x.p.slug), count: x.count, paying: x.paying, novos: x.novos, trial: x.trial, revenue: x.revenue })),
    ...apps.map((a) => {
      const l = appSales.filter((x) => x.system_id === a.id);
      return { id: a.id, name: a.name, niche: a.niches?.name ?? a.niche_slug, href: `/s/${a.slug}/admin`, link: systemUrl(a.slug), count: l.length, paying: l.length, novos: newThisMonth(l), trial: 0, revenue: l.reduce((t, x) => t + x.price_cents, 0) };
    }),
  ];
  const sum = (k: "count" | "paying" | "novos" | "trial" | "revenue") => rows.reduce((t, x) => t + x[k], 0);
  const nicheMap = new Map<string, { niche: string; name: string; count: number }>();
  byProduct.forEach((x) => {
    const k = nicheKey(x.p.niche_slug);
    const e = nicheMap.get(k) ?? { niche: k, name: x.p.niches?.name ?? x.p.niche_slug, count: 0 };
    e.count += x.count; nicheMap.set(k, e);
  });
  const byNiche = [...nicheMap.values()].sort((a, b) => b.count - a.count);
  const maxNiche = Math.max(1, ...byNiche.map((n) => n.count));
  const first = (profile?.full_name || user!.email || "").split(" ")[0].split("@")[0];
  return (
    <div className="space-y-6">
      <div className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900">Olá, {first}!</h2>
        <p className="mt-2 max-w-xl text-slate-600">
          {rows.length
            ? `${rows.length === 1 ? "Seu sistema atende" : `Seus ${rows.length} sistemas atendem`} ${sum("count")} ${sum("count") === 1 ? "cliente" : "clientes"} e ${rows.length === 1 ? "gera" : "geram"} ${brl(sum("revenue"))} por mês em assinaturas.`
            : "Crie um sistema para um nicho, defina o preço e mande o link de venda. Quem assinar já recebe usuário e senha."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/painel/sistemas" className="btn">{products.length ? "Pegar link de venda" : "Criar meu primeiro sistema"}</Link>
          {products.length > 0 && <Link href="/painel/clientes" className="btn-outline">Ver clientes por nicho</Link>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Sistemas criados", `${limits.used_systems}`, `de ${limits.max_systems} no seu plano`, limits.max_systems ? limits.used_systems / limits.max_systems : 0],
          ["Clientes no total", `${limits.used_clients}`, `de ${limits.max_clients} no seu plano`, limits.max_clients ? limits.used_clients / limits.max_clients : 0],
          ["Receita recorrente / mês", brl(sum("revenue")), `${sum("paying")} ${sum("paying") === 1 ? "assinatura ativa" : "assinaturas ativas"}`, null],
          ["Em teste grátis", String(sum("trial")), "viram pagantes ao fim do teste", null],
        ].map(([l, v, h, p]) => (
          <div key={l as string} className="card">
            <p className="text-sm text-slate-500">{l}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{v}</p>
            <p className="text-xs text-slate-400">{h}</p>
            {p !== null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-bg h-full rounded-full" style={{ width: `${Math.min(100, (p as number) * 100)}%` }} /></div>}
          </div>
        ))}
      </div>
      {products.length > 0 && <StatusCards list={clientRecs(products, clients)} totalLabel="Total de clientes" />}
      {rows.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <h3 className="p-5 pb-3 font-bold">Assinaturas e receita por sistema</h3>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Sistema</th><th className="p-3">Nicho</th><th className="p-3 text-right">Clientes</th><th className="p-3 text-right">Assinaturas ativas</th><th className="p-3 text-right">Em teste</th><th className="p-3 text-right">Entraram no mês</th><th className="p-3 text-right">Receita/mês</th><th className="p-3">Link</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id} className="border-t border-slate-100">
                  <td className="p-3 font-semibold"><a href={x.href} className="hover:underline">{x.name}</a></td>
                  <td className="p-3">{x.niche}</td>
                  <td className="p-3 text-right">{x.count}</td><td className="p-3 text-right">{x.paying}</td><td className="p-3 text-right">{x.trial}</td><td className="p-3 text-right">{x.novos}</td>
                  <td className="p-3 text-right font-semibold">{brl(x.revenue)}</td>
                  <td className="p-3"><CopyButton text={x.link} label="Copiar" /></td>
                </tr>
              ))}
              <tr className="border-t border-slate-200 font-bold"><td className="p-3">Total</td><td /><td className="p-3 text-right">{sum("count")}</td><td className="p-3 text-right">{sum("paying")}</td><td className="p-3 text-right">{sum("trial")}</td><td className="p-3 text-right">{sum("novos")}</td><td className="p-3 text-right">{brl(sum("revenue"))}</td><td /></tr>
            </tbody>
          </table>
        </div>
      )}
      {byNiche.length > 0 && (
        <div className="card">
          <h3 className="mb-3 font-bold">Clientes por nicho</h3>
          {byNiche.map((n) => (
            <Link key={n.niche} href={`/painel/clientes?nicho=${n.niche}`} className="mb-3 grid grid-cols-[110px_1fr_40px] items-center gap-3 text-sm hover:opacity-80">
              <span className="truncate">{n.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="brand-bg block h-full rounded-full" style={{ width: `${(n.count / maxNiche) * 100}%` }} /></span>
              <b className="text-right">{n.count}</b>
            </Link>
          ))}
        </div>
      )}
      {products.length > 0 && (
        <ClientsTable
          title="Quem comprou seus sistemas"
          clients={[...clients].sort((a, b) => (a.client_expires_at ?? "9") .localeCompare(b.client_expires_at ?? "9")).slice(0, 10)}
          products={products}
          action={<div className="flex gap-2"><Link href="/painel/clientes" className="btn-outline px-3 py-1.5 text-xs">Ver todos</Link><Link href="/painel/clientes/novo" className="btn px-3 py-1.5 text-xs">+ Cadastrar</Link></div>}
        />
      )}
      {tips?.[0] && <div className="card brand-soft text-sm"><b>Dica do SistemaJá:</b> {tips[0].title}. <span className="text-slate-500">{tips[0].body}</span></div>}
      {sp.erro === "excluir" && <div className="card border-red-200 bg-red-50 text-sm text-red-700">Esse sistema não pode ser apagado. Se for uma clínica com prontuários, a guarda deles é obrigatória: pause o site em vez de apagar.</div>}
      {sp.criado && (
        <div className="card border-green-200 bg-green-50 text-green-800">
          🎉 Seu sistema foi criado! Abra o painel dele para ajustar serviços, horários e preços, e depois divulgue o link.
        </div>
      )}

      {profile?.is_platform_owner && (
        <div className="card text-sm">Plano <b>{sub?.platform_plans?.name ?? "completo"}</b> <span className="badge bg-green-100 text-green-700">Conta do dono</span><span className="ml-2 text-slate-500">sem cobrança e sem vencimento</span></div>
      )}
      {!sub && !profile?.is_platform_owner && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">Comece com 7 dias grátis</h2>
            <p className="text-sm text-slate-600">Crie seu primeiro sistema agora e assine só depois de testar.</p>
          </div>
          <form action={startTrial}><button className="btn">Começar teste grátis</button></form>
        </div>
      )}
      {sub && !profile?.is_platform_owner && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            Plano <b>{sub.platform_plans?.name}</b>{" "}
            <span className={`badge ${STATUS[trialExpired ? "overdue" : sub.status]?.[1]}`}>{trialExpired ? "Teste encerrado" : STATUS[sub.status]?.[0]}</span>
            {sub.status === "trial" && !trialExpired && <span className="ml-2 text-slate-500">até {new Date(sub.trial_ends_at).toLocaleDateString("pt-BR")}</span>}
            <span className="ml-2 text-slate-500">· {count} de {sub.platform_plans?.max_systems} sistemas</span>
          </div>
          {sub.status !== "active" && <Link href="/painel/assinatura" className="btn">{sub.asaas_subscription_id ? "Ver cobrança" : "Assinar agora"}</Link>}
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Unidades próprias</h2>
        {canCreate ? <Link href="/painel/novo" className="btn">+ Criar sistema</Link>
          : sub && <Link href="/painel/assinatura" className="btn-outline">Fazer upgrade para criar mais</Link>}
      </div>

      {count === 0 ? (
        <div className="card text-center text-slate-600">Nenhuma unidade própria. Para vender, use <Link href="/painel/sistemas" className="brand-text underline">Meus sistemas</Link>.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {systems!.map((s) => (
            <div key={s.id} className="marca-aqui card" style={brandVars(s.primary_color)}>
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
