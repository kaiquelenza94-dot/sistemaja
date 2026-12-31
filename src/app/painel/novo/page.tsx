import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { startTrial } from "@/lib/actions/painel";
import NovoSistemaWizard from "./Wizard";

export default async function NovoPage({ searchParams }: PageProps<"/painel/novo">) {
  const { nicho } = await searchParams;
  const { supabase, user } = await getUser();
  const [{ data: niches }, { data: limit }, { count }, { data: sub }] = await Promise.all([
    supabase.from("niches").select("slug,name,icon,description,defaults").eq("active", true).order("sort"),
    supabase.rpc("my_system_limit"),
    supabase.from("systems").select("id", { count: "exact", head: true }).eq("owner_id", user!.id),
    supabase.from("platform_subscriptions").select("id").eq("user_id", user!.id).maybeSingle(),
  ]);
  const chosen = niches?.find((n) => n.slug === nicho);
  if (!sub && (count ?? 0) >= (limit ?? 0)) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <h1 className="text-xl font-bold">Comece com 7 dias grátis</h1>
        <p className="mt-2 text-slate-600">{chosen ? `Monte agora o seu sistema de ${chosen.name}` : "Crie seu primeiro sistema agora"} e assine só depois de testar. Não pedimos cartão.</p>
        <form action={startTrial} className="mt-4">
          {chosen && <input type="hidden" name="nicho" value={chosen.slug} />}
          <button className="btn">Começar teste grátis</button>
        </form>
      </div>
    );
  }
  if ((count ?? 0) >= (limit ?? 0)) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <h1 className="text-xl font-bold">Você chegou ao limite do seu plano</h1>
        <p className="mt-2 text-slate-600">Faça upgrade para criar mais sistemas.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link href="/painel" className="btn-outline">Voltar</Link>
          <Link href="/painel/assinatura" className="btn">Ver planos</Link>
        </div>
      </div>
    );
  }
  const list = (niches ?? []).map((n) => ({
    slug: n.slug, name: n.name, icon: n.icon, description: n.description ?? "",
    color: (n.defaults as { color?: string }).color ?? "#7c3aed",
    tagline: (n.defaults as { tagline?: string }).tagline ?? "",
  }));
  return <NovoSistemaWizard niches={list} initial={chosen?.slug} root={process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000"} wildcard={process.env.NEXT_PUBLIC_WILDCARD_SUBDOMAINS === "true"} />;
}
