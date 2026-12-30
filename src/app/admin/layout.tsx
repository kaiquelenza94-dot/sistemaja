import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isLight } from "@/lib/tema";
import AdminShell from "@/components/AdminShell";

/** Área do dono da plataforma (você). */
export default async function OwnerLayout({ children }: LayoutProps<"/admin">) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/admin");
  const { data: me } = await supabase.from("profiles").select("full_name,is_platform_owner").eq("id", user.id).single();
  if (!me?.is_platform_owner) redirect("/painel");
  const items = [
    { href: "/admin", label: "Dashboard", icon: "dash", group: "Plataforma", exact: true },
    { href: "/admin/assinantes/novo", label: "Cadastrar assinante", icon: "plus", group: "Plataforma" },
    { href: "/admin/sistemas", label: "Sistemas criados", icon: "site", group: "Plataforma" },
    { href: "/admin/pagamentos", label: "Pagamentos e taxas", icon: "card", group: "Plataforma" },
    { href: "/admin/analises", label: "Métricas e performance", icon: "chart", group: "Análises" },
    { href: "/admin/relatorios", label: "Relatórios", icon: "list", group: "Análises" },
    { href: "/admin/planos", label: "Planos, taxa e suporte", icon: "planos", group: "Ajustes" },
    { href: "/admin/dicas", label: "Gerenciar dicas", icon: "gift", group: "Ajustes" },
    { href: "/painel", label: "Meus sistemas", icon: "site", group: "Minha conta" },
  ];
  return (
    <AdminShell
      light={await isLight()}
      systemName="SistemaJá"
      subtitle="Painel do dono"
      logo={null}
      items={items}
      userName={(me.full_name || user.email || "Dono").split(" ")[0]}
      userSub="Dono da plataforma"
    >
      {children}
    </AdminShell>
  );
}
