import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { isStudio } from "@/lib/estudio";
import Logo from "@/components/Logo";
import AdminShell from "@/components/AdminShell";

/** Área dos clientes de quem assina: menu lateral completo, tema azul-marinho. */
export default async function SiteLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { user } = await getUser();
  const sb = await createClient();
  const { data: operational } = await sb.rpc("system_operational", { sid: s.id });
  if (!operational) {
    return (
      <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={64} />
        <h1 className="text-xl font-bold text-slate-900">{s.name}</h1>
        <p className="max-w-sm text-slate-500">Este site está temporariamente indisponível. Tente novamente mais tarde.</p>
      </main>
    );
  }
  const wa = s.whatsapp?.replace(/\D/g, "");
  let name = "Visitante";
  if (user) {
    const { data: p } = await sb.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    name = (p?.full_name || user.email || "Cliente").split(" ")[0].split("@")[0];
  }
  const studio = isStudio(s.niche_slug);
  const items = studio
    ? user
      ? [
          { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
          { href: `${base}/treinos`, label: "Meu treino", icon: "dumbbell", group: "Menu" },
          { href: `${base}/aulas`, label: "Aulas", icon: "agenda", group: "Menu" },
          { href: `${base}/carteirinha`, label: "Check-in", icon: "qr", group: "Menu" },
          { href: `${base}/evolucao`, label: "Minha evolução", icon: "chart", group: "Menu" },
          { href: `${base}/mensalidades`, label: "Mensalidades", icon: "card", group: "Minha conta" },
          { href: `${base}/agendar`, label: "Horário individual", icon: "plus", group: "Minha conta" },
          { href: `${base}/meus-agendamentos`, label: "Meus agendamentos", icon: "list", group: "Minha conta" },
          { href: `${base}/avisos`, label: "Mural de avisos", icon: "bell", group: "Minha conta" },
          { href: `${base}/perfil`, label: "Meu perfil", icon: "user", group: "Minha conta" },
        ]
      : [
          { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
          { href: `${base}/experimental`, label: "Aula experimental", icon: "gift", group: "Menu" },
          { href: `${base}/aulas`, label: "Grade de aulas", icon: "agenda", group: "Menu" },
          { href: `${base}/entrar`, label: "Entrar", icon: "login", group: "Menu" },
        ]
    : user
    ? [
        { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
        { href: `${base}/agendar`, label: "Agendar horário", icon: "agenda", group: "Menu" },
        { href: `${base}/meus-agendamentos`, label: "Meus agendamentos", icon: "list", group: "Menu" },
        { href: `${base}/meu-plano`, label: "Meu plano", icon: "planos", group: "Minha conta" },
        { href: `${base}/pagamentos`, label: "Pagamentos", icon: "card", group: "Minha conta" },
        { href: `${base}/fidelidade`, label: "Fidelidade", icon: "gift", group: "Minha conta" },
        { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
        { href: `${base}/perfil`, label: "Meu perfil", icon: "user", group: "Minha conta" },
      ]
    : [
        { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
        { href: `${base}/agendar`, label: "Agendar horário", icon: "agenda", group: "Menu" },
        { href: `${base}/entrar`, label: "Entrar", icon: "login", group: "Menu" },
      ];
  return (
    <AdminShell
      dark
      systemName={s.name}
      subtitle={s.tagline ?? (studio ? "App do aluno" : "Agendamento online")}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      items={items}
      bottomNav={studio && user ? [{ href: `${base}/treinos`, label: "Treino", icon: "dumbbell" }, { href: `${base}/carteirinha`, label: "Check-in", icon: "qr" }] : undefined}
      tip={wa
        ? { title: "Ficou com dúvida?", text: "Fale com a gente pelo WhatsApp.", href: `https://wa.me/55${wa}`, label: "Chamar no WhatsApp", icon: "site", external: true }
        : studio ? { title: "Conheça o estúdio", text: "Marque uma aula experimental.", href: `${base}/experimental`, label: "Quero experimentar", icon: "gift" }
        : { title: "Pronto para marcar?", text: "Escolha o serviço e o melhor horário.", href: `${base}/agendar`, label: "Agendar agora", icon: "agenda" }}
      userName={name}
      userSub={user
        ? <form action={signOut} className="inline"><input type="hidden" name="next" value={base || "/"} /><button className="hover:underline">Sair</button></form>
        : studio ? "Entre na sua conta" : "Entre para agendar"}
    >
      {children}
      {s.address && <p className="mt-10 text-center text-xs text-slate-400">{s.name} · {s.address}</p>}
    </AdminShell>
  );
}
