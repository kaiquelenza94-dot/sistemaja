import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { isLight } from "@/lib/tema";
import AdminShell from "@/components/AdminShell";

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/painel");
  const { data: profile } = await supabase.from("profiles").select("full_name,is_platform_owner").eq("id", user.id).single();
  const items = [
    { href: "/painel", label: "Dashboard", icon: "dash", group: "Meu negócio", exact: true },
    { href: "/painel/tutoriais", label: "Tutoriais", icon: "play", group: "Meu negócio" },
    { href: "/painel/clientes", label: "Clientes por nicho", icon: "clientes", group: "Meu negócio" },
    { href: "/painel/sistemas", label: "Meus sistemas e links", icon: "site", group: "Meu negócio" },
    { href: "/painel/recebimentos", label: "Receber dos clientes", icon: "caixa", group: "Meu negócio" },
    { href: "/painel/site", label: "Meu site de vendas", icon: "site", group: "Meu negócio" },
    { href: "/painel/novo", label: "Unidade própria", icon: "plus", group: "Meu negócio" },
    { href: "/painel/analises", label: "Métricas e performance", icon: "chart", group: "Análises" },
    { href: "/painel/relatorios", label: "Relatórios", icon: "list", group: "Análises" },
    { href: "/painel/plano", label: "Plano e limites", icon: "planos", group: "Conta" },
    { href: "/painel/assinatura", label: "Assinatura", icon: "card", group: "Conta" },
    { href: "/painel/suporte", label: "Suporte e dicas", icon: "bell", group: "Conta" },
    ...(profile?.is_platform_owner ? [{ href: "/admin", label: "Painel do dono", icon: "shield", group: "Plataforma" }] : []),
  ];
  return (
    <AdminShell
      light={await isLight()}
      systemName="SistemaJá"
      subtitle="Área do assinante"
      logo={null}
      items={items}
      tip={{ title: "Venda por mensalidade", text: "Mande o link de venda: o cliente se cadastra, paga e recebe o acesso.", href: "/painel/sistemas", label: "Pegar link", icon: "site" }}
      userName={(profile?.full_name || user.email || "Assinante").split(" ")[0]}
      userSub={<form action={signOut} className="inline"><input type="hidden" name="next" value="/" /><button className="hover:underline">Sair</button></form>}
    >
      {children}
    </AdminShell>
  );
}
