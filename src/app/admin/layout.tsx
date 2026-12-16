import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";

/** Área do dono da plataforma (você). */
export default async function OwnerLayout({ children }: LayoutProps<"/admin">) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/admin");
  const { data: me } = await supabase.from("profiles").select("full_name,is_platform_owner").eq("id", user.id).single();
  if (!me?.is_platform_owner) redirect("/painel");
  const items = [
    { href: "/admin", label: "Visão geral", icon: "dash", group: "Plataforma", exact: true },
    { href: "/painel", label: "Meus sistemas", icon: "site", group: "Minha conta" },
  ];
  return (
    <AdminShell
      dark
      systemName="SistemaJá"
      subtitle="Painel do dono"
      logo={<div className="brand-grad flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold text-white">SJ</div>}
      items={items}
      userName={(me.full_name || user.email || "Dono").split(" ")[0]}
      userSub="Dono da plataforma"
    >
      {children}
    </AdminShell>
  );
}
