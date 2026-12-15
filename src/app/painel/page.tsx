import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import { systemUrl } from "@/lib/tenant";
import { deleteSystem, startTrial } from "@/lib/actions/painel";
import ConfirmButton from "@/components/ConfirmButton";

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
  const [{ data: systems }, { data: sub }, { data: limit }] = await Promise.all([
    supabase.from("systems").select("*, niches(name,icon)").eq("owner_id", user!.id).order("created_at"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name,max_systems)").eq("user_id", user!.id).maybeSingle(),
    supabase.rpc("my_system_limit"),
  ]);
  const count = systems?.length ?? 0;
  const canCreate = count < (limit ?? 0);
  const trialExpired = sub?.status === "trial" && new Date(sub.trial_ends_at) < new Date();

  return (
    <div className="space-y-6">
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

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Meus sistemas</h1>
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
                  <p className="text-sm text-slate-500">{s.niches?.icon} {s.niches?.name}</p>
                </div>
              </div>
              <p className="mt-3 truncate text-sm"><a href={systemUrl(s.slug)} target="_blank" className="brand-text underline">{systemUrl(s.slug).replace(/^https?:\/\//, "")}</a></p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`/s/${s.slug}/admin`} className="btn">Painel do sistema</a>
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
