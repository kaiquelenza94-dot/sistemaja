import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import AdminShell from "@/components/AdminShell";

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/painel");
  const { data: profile } = await supabase.from("profiles").select("full_name,is_platform_owner").eq("id", user.id).single();
  const items = [
    { href: "/painel", label: "Meus sistemas", icon: "dash", group: "Menu", exact: true },
    { href: "/painel/novo", label: "Criar sistema", icon: "plus", group: "Menu" },
    { href: "/painel/assinatura", label: "Assinatura", icon: "card", group: "Conta" },
    ...(profile?.is_platform_owner ? [{ href: "/admin", label: "Painel do dono", icon: "shield", group: "Plataforma" }] : []),
  ];
  return (
    <AdminShell
      dark
      systemName="SistemaJá"
      subtitle="Área do assinante"
      logo={<div className="brand-grad flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold text-white">SJ</div>}
      items={items}
      tip={{ title: "Venda por mensalidade", text: "Crie um sistema novo e revenda para seus clientes.", href: "/painel/novo", label: "Criar sistema", icon: "plus" }}
      userName={(profile?.full_name || user.email || "Assinante").split(" ")[0]}
      userSub={<form action={signOut} className="inline"><input type="hidden" name="next" value="/" /><button className="hover:underline">Sair</button></form>}
    >
      {children}
    </AdminShell>
  );
}
