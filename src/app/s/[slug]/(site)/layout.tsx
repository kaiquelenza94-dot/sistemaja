import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import AdminShell from "@/components/AdminShell";

/** Site dos clientes de quem assina: mesmo layout com menu lateral, tema azul-marinho. */
export default async function SiteLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { user } = await getUser();
  const wa = s.whatsapp?.replace(/\D/g, "");
  const items = [
    { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
    { href: `${base}/agendar`, label: "Agendar horário", icon: "agenda", group: "Menu" },
    user
      ? { href: `${base}/minha-conta`, label: "Minha conta", icon: "user", group: "Menu" }
      : { href: `${base}/entrar`, label: "Entrar", icon: "login", group: "Menu" },
  ];
  return (
    <AdminShell
      dark
      systemName={s.name}
      subtitle={s.tagline ?? "Agendamento online"}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      items={items}
      tip={wa
        ? { title: "Ficou com dúvida?", text: "Fale com a gente pelo WhatsApp.", href: `https://wa.me/55${wa}`, label: "Chamar no WhatsApp", icon: "site", external: true }
        : { title: "Pronto para marcar?", text: "Escolha o serviço e o melhor horário.", href: `${base}/agendar`, label: "Agendar agora", icon: "agenda" }}
      userName={user ? (user.email?.split("@")[0] ?? "Cliente") : "Visitante"}
      userSub={user ? "Cliente" : "Entre para agendar"}
    >
      {children}
      {s.address && <p className="mt-10 text-center text-xs text-slate-400">{s.name} · {s.address}</p>}
    </AdminShell>
  );
}
