import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import NovoSistemaWizard from "./Wizard";

export default async function NovoPage() {
  const { supabase, user } = await getUser();
  const [{ data: niches }, { data: limit }, { count }] = await Promise.all([
    supabase.from("niches").select("slug,name,icon,description,defaults").eq("active", true).order("sort"),
    supabase.rpc("my_system_limit"),
    supabase.from("systems").select("id", { count: "exact", head: true }).eq("owner_id", user!.id),
  ]);
  if ((count ?? 0) >= (limit ?? 0)) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <h1 className="text-xl font-bold">Você chegou ao limite do seu plano</h1>
        <p className="mt-2 text-slate-600">Comece o teste grátis ou faça upgrade para criar mais sistemas.</p>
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
  return <NovoSistemaWizard niches={list} root={process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000"} wildcard={process.env.NEXT_PUBLIC_WILDCARD_SUBDOMAINS === "true"} />;
}
