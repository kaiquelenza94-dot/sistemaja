import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import AdminShell from "@/components/AdminShell";

export default async function AdminLayout({ children, params }: LayoutProps<"/s/[slug]/admin">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/admin`)}`);
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: s.id });
  if (!ok) redirect(base || "/");
  const a = `${base}/admin`;
  const items = [
    { href: a, label: "Agenda", icon: "agenda", group: "Operação" },
    { href: `${a}/clientes`, label: "Clientes", icon: "clientes", group: "Operação" },
    { href: `${a}/servicos`, label: "Serviços", icon: "servicos", group: "Cadastros" },
    { href: `${a}/equipe`, label: "Equipe e horários", icon: "equipe", group: "Cadastros" },
    { href: `${a}/planos`, label: "Planos de clientes", icon: "planos", group: "Cadastros" },
    { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Sistema" },
  ];
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  const backHref = s.owner_id === user.id ? (!root || root.startsWith("localhost") ? "/painel" : `https://${root}/painel`) : undefined;
  return (
    <AdminShell
      base={base}
      systemName={s.name}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      items={items}
      backHref={backHref}
      userLabel={user.email?.split("@")[0] ?? "Admin"}
    >
      {children}
    </AdminShell>
  );
}
