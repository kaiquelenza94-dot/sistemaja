import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";

/** Painel do dono da plataforma (você). */
export default async function OwnerAdmin() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/admin");
  const { data: me } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).single();
  if (!me?.is_platform_owner) redirect("/painel");

  const [{ data: subs }, { data: systems }] = await Promise.all([
    supabase.from("platform_subscriptions").select("*, platform_plans(name,price_cents), profiles(full_name,phone)").order("created_at", { ascending: false }),
    supabase.from("systems").select("id,name,slug,owner_id,niche_slug,created_at").order("created_at", { ascending: false }),
  ]);
  const active = (subs ?? []).filter((s) => s.status === "active");
  const mrr = active.reduce((t, s) => t + (s.platform_plans?.price_cents ?? 0), 0);
  const trials = (subs ?? []).filter((s) => s.status === "trial" && new Date(s.trial_ends_at) > new Date()).length;
  const countBy = new Map<string, number>();
  systems?.forEach((s) => countBy.set(s.owner_id, (countBy.get(s.owner_id) ?? 0) + 1));

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Painel do dono · SistemaJá</h1>
        <Link href="/painel" className="text-sm underline">Meus sistemas</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card"><p className="text-sm text-slate-500">Receita mensal</p><p className="text-2xl font-bold">{brl(mrr)}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Assinantes ativos</p><p className="text-2xl font-bold">{active.length}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Em teste grátis</p><p className="text-2xl font-bold">{trials}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Sistemas criados</p><p className="text-2xl font-bold">{systems?.length ?? 0}</p></div>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Assinante</th><th className="p-3">Plano</th><th className="p-3">Status</th><th className="p-3">Sistemas</th><th className="p-3">Desde</th></tr></thead>
          <tbody>
            {subs?.map((s) => (
              <tr key={s.id} className="border-t border-slate-100">
                <td className="p-3">{s.profiles?.full_name || "—"}<br /><span className="text-slate-500">{s.profiles?.phone}</span></td>
                <td className="p-3">{s.platform_plans?.name} ({brl(s.platform_plans?.price_cents ?? 0)})</td>
                <td className="p-3">{s.status}</td>
                <td className="p-3">{countBy.get(s.user_id) ?? 0}</td>
                <td className="p-3 text-slate-500">{new Date(s.created_at).toLocaleDateString("pt-BR")}</td>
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
    </main>
  );
}
