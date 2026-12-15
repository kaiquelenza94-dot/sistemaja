import Link from "next/link";
import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";

export default async function AdminLayout({ children, params }: LayoutProps<"/s/[slug]/admin">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/admin`)}`);
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: s.id });
  if (!ok) redirect(base || "/");
  const tabs = [["", "Agenda"], ["/servicos", "Serviços"], ["/equipe", "Equipe e horários"], ["/planos", "Planos"], ["/clientes", "Clientes"], ["/configuracoes", "Configurações"]];
  return (
    <div className="mx-auto max-w-5xl px-5 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Painel do administrador</h1>
        {s.owner_id === user.id && <a href={process.env.NEXT_PUBLIC_ROOT_DOMAIN?.startsWith("localhost") ? "/painel" : `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN}/painel`} className="text-sm text-slate-500 underline">← Meus sistemas</a>}
      </div>
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 text-sm shadow-sm">
        {tabs.map(([p, t]) => <Link key={p} href={`${base}/admin${p}`} className="shrink-0 rounded-lg px-3 py-2 hover:bg-slate-100">{t}</Link>)}
      </nav>
      {children}
    </div>
  );
}
