import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { isStudio } from "@/lib/estudio";
import Logo from "@/components/Logo";
import AdminShell from "@/components/AdminShell";

/** App do profissional: agenda dele, fechamento e comissão. Instalável na tela do celular. */
export default async function ProLayout({ children, params }: LayoutProps<"/s/[slug]/pro">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/pro`)}`);
  const { data: pro } = await supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!pro) {
    return (
      <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={64} />
        <h1 className="text-xl font-bold text-slate-900">App do profissional</h1>
        <p className="max-w-sm text-slate-500">Sua conta ainda não está ligada a um profissional da {s.name}. Peça para o dono liberar seu acesso em Equipe e horários.</p>
      </main>
    );
  }
  const p = `${base}/pro`;
  const studio = isStudio(s.niche_slug);
  return (
    <AdminShell
      systemName={s.name}
      subtitle={studio ? "App do professor" : "App do profissional"}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      bottomNav={studio ? [{ href: `${p}/aulas`, label: "Aulas", icon: "agenda" }, { href: `${p}/alunos`, label: "Alunos", icon: "clientes" }] : undefined}
      items={studio ? [
        { href: `${p}/aulas`, label: "Minhas aulas", icon: "agenda", group: "Meu dia" },
        { href: `${p}/alunos`, label: "Meus alunos", icon: "clientes", group: "Meu dia" },
        { href: p, label: "Horários individuais", icon: "list", group: "Meu dia", exact: true },
        { href: `${p}/ganhos`, label: "Meus ganhos", icon: "caixa", group: "Meu dia" },
      ] : [
        { href: p, label: "Minha agenda", icon: "agenda", group: "Meu dia", exact: true },
        { href: `${p}/ganhos`, label: "Meus ganhos", icon: "caixa", group: "Meu dia" },
      ]}
      tip={{ title: "Instale no celular", text: "No navegador, toque em Compartilhar → Adicionar à Tela de Início.", href: p, label: "Abrir agenda", icon: "agenda" }}
      userName={pro.name}
      userSub={<form action={signOut} className="inline"><input type="hidden" name="next" value={base || "/"} /><button className="hover:underline">Sair</button></form>}
    >
      {children}
    </AdminShell>
  );
}
