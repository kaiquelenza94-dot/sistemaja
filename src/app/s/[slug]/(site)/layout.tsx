import { guestCanBook } from "@/lib/agenda-regras";
import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isClinic } from "@/lib/clinica";
import { isPet } from "@/lib/petshop";
import { petSettings } from "@/lib/petshop-dados";
import { petSiteMenu } from "@/lib/petshop-menu";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import Logo from "@/components/Logo";
import InstallApp from "@/components/InstallApp";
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
        <a href={`${base}/assinatura`} className="text-xs text-slate-400 hover:underline">Sou o responsável por este negócio</a>
      </main>
    );
  }
  const wa = s.whatsapp?.replace(/\D/g, "");
  let name = "Visitante";
  if (user) {
    const { data: p } = await sb.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    name = (p?.full_name || user.email || "Cliente").split(" ")[0].split("@")[0];
  }
  const studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), clinic = isClinic(s.niche_slug), realty = isRealty(s.niche_slug), law = isLaw(s.niche_slug), nutri = isNutri(s.niche_slug);
  const gym = isGym(s.niche_slug), pet = isPet(s.niche_slug);
  const items = pet ? petSiteMenu(base, !!user, await petSettings(sb, s.id)) : nutri && user
    ? [
        { href: `${base}/painel`, label: "Meu painel", icon: "dash", group: "Menu" },
        { href: `${base}/diario`, label: "Meu diário", icon: "menubook", group: "Menu" },
        { href: `${base}/sugestoes`, label: "Sugestões", icon: "flame", group: "Menu" },
        { href: `${base}/meus-pratos`, label: "Meus pratos", icon: "table", group: "Menu" },
        { href: `${base}/plano-alimentar`, label: "Plano alimentar", icon: "list", group: "Menu" },
        { href: `${base}/receitas`, label: "Receitas", icon: "flame", group: "Cozinha" },
        { href: `${base}/semana`, label: "Minha semana", icon: "agenda", group: "Cozinha" },
        { href: `${base}/compras`, label: "Lista de compras", icon: "bag", group: "Cozinha" },
        { href: `${base}/trocas`, label: "Trocar alimento", icon: "repeat", group: "Cozinha" },
        { href: `${base}/codigo`, label: "Código de barras", icon: "search", group: "Cozinha" },
        { href: `${base}/historico`, label: "Evolução e peso", icon: "chart", group: "Meu corpo" },
        { href: `${base}/medidas`, label: "Medidas e fotos", icon: "ruler", group: "Meu corpo" },
        { href: `${base}/rotina`, label: "Treino, sono e hábitos", icon: "dumbbell", group: "Meu corpo" },
        { href: `${base}/relatorios`, label: "Relatórios", icon: "receipt", group: "Meu corpo" },
        { href: `${base}/metas`, label: "Meu perfil e metas", icon: "user", group: "Menu" },
        { href: `${base}/meus-alimentos`, label: "Meus alimentos", icon: "box", group: "Menu" },
        { href: `${base}/agendar`, label: "Marcar consulta", icon: "agenda", group: "Minha conta" },
        { href: `${base}/meus-agendamentos`, label: "Minhas consultas", icon: "list", group: "Minha conta" },
        { href: `${base}/lembretes`, label: "Lembretes", icon: "bell", group: "Minha conta" },
        { href: `${base}/planos-app`, label: "Planos do app", icon: "layers", group: "Minha conta" },
        { href: `${base}/meu-plano`, label: "Minha assinatura", icon: "planos", group: "Minha conta" },
        { href: `${base}/pagamentos`, label: "Pagamentos", icon: "card", group: "Minha conta" },
        { href: `${base}/fidelidade`, label: "Fidelidade", icon: "gift", group: "Minha conta" },
        { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
        { href: `${base}/perfil`, label: "Nome, telefone e e-mail", icon: "user", group: "Minha conta" },
      ]
    : law
    ? [
        { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
        { href: `${base}/contato`, label: "Falar com o escritório", icon: "chat", group: "Menu" },
        ...(user ? [
          { href: `${base}/minha-area`, label: "Meus processos", icon: "layers", group: "Minha conta" },
          { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
          { href: `${base}/perfil`, label: "Meus dados", icon: "user", group: "Minha conta" },
        ] : [{ href: `${base}/entrar`, label: "Área do cliente", icon: "login", group: "Menu" }]),
      ]
    : realty
    ? [
        { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
        { href: `${base}/imoveis`, label: "Imóveis", icon: "search", group: "Menu" },
        { href: `${base}/anunciar`, label: "Anunciar meu imóvel", icon: "megaphone", group: "Menu" },
        ...(user ? [
          { href: `${base}/minha-area`, label: "Minha área", icon: "layers", group: "Minha conta" },
          { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
          { href: `${base}/perfil`, label: "Meu perfil", icon: "user", group: "Minha conta" },
        ] : [{ href: `${base}/entrar`, label: "Área do cliente", icon: "login", group: "Menu" }]),
      ]
    : clinic
    ? [
        { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
        { href: `${base}/agendar`, label: "Marcar consulta", icon: "agenda", group: "Menu" },
        ...(user ? [
          { href: `${base}/consultas`, label: "Minhas consultas", icon: "list", group: "Menu" },
          { href: `${base}/saude`, label: "Receitas e exames", icon: "heart", group: "Minha saúde" },
          { href: `${base}/ficha`, label: "Ficha de saúde", icon: "stetho", group: "Minha saúde" },
          { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
          { href: `${base}/perfil`, label: "Meus dados", icon: "user", group: "Minha conta" },
        ] : [{ href: `${base}/entrar`, label: "Área do paciente", icon: "login", group: "Menu" }]),
      ]
    : food
    ? [
        { href: base || "/", label: "Cardápio", icon: "menubook", group: "Menu", exact: true },
        { href: `${base}/meus-pedidos`, label: "Meus pedidos", icon: "bag", group: "Menu" },
        { href: `${base}/fidelidade`, label: "Fidelidade", icon: "gift", group: "Menu" },
        ...(user ? [{ href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" }, { href: `${base}/perfil`, label: "Meu perfil", icon: "user", group: "Minha conta" }] : [{ href: `${base}/entrar`, label: "Entrar", icon: "login", group: "Menu" }]),
      ]
    : gym
    ? user
      ? [
          { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
          { href: `${base}/treinos`, label: "Minha semana", icon: "dumbbell", group: "Menu" },
          { href: `${base}/como-fazer`, label: "Como fazer", icon: "play", group: "Menu" },
          { href: `${base}/cargas`, label: "Cargas e recordes", icon: "chart", group: "Menu" },
          { href: `${base}/evolucao`, label: "Peso e medidas", icon: "ruler", group: "Menu" },
          { href: `${base}/mensalidades`, label: "Minha assinatura", icon: "card", group: "Minha conta" },
          { href: `${base}/avisos`, label: "Avisos", icon: "bell", group: "Minha conta" },
          { href: `${base}/perfil`, label: "Meu perfil", icon: "user", group: "Minha conta" },
        ]
      : [
          { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
          { href: `${base}/cadastro`, label: "Montar meu treino", icon: "plus", group: "Menu" },
          { href: `${base}/como-fazer`, label: "Como fazer", icon: "play", group: "Menu" },
          { href: `${base}/entrar`, label: "Entrar", icon: "login", group: "Menu" },
        ]
    : studio
    ? user
      ? [
          { href: base || "/", label: "Início", icon: "home", group: "Menu", exact: true },
          { href: `${base}/treinos`, label: "Meu treino", icon: "dumbbell", group: "Menu" },
          { href: `${base}/aulas`, label: "Aulas", icon: "agenda", group: "Menu" },
          { href: `${base}/carteirinha`, label: "Check-in", icon: "qr", group: "Menu" },
          { href: `${base}/evolucao`, label: "Minha evolução", icon: "ruler", group: "Menu" },
          { href: `${base}/cargas`, label: "Cargas e recordes", icon: "chart", group: "Menu" },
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
      titles={{ ...(pet ? { [`${base}/acompanhar`]: "Acompanhar", [`${base}/hotel`]: "Hotel e creche", [`${base}/meus-pets`]: "Meus pets" } : {}), [`${base}/adicionar`]: "Adicionar", [`${base}/treinar`]: "Treino", [`${base}/montar`]: "Montar minha semana", [`${base}/mesa`]: "Peça pela mesa", [`${base}/pedido`]: "Acompanhar pedido", [`${base}/links`]: "Links", [`${base}/confirmar`]: "Sua consulta", [`${base}/visita`]: "Sua visita", [`${base}/compromisso`]: "Seu compromisso" }}
      install={<InstallApp />}
      systemName={s.name}
      subtitle={s.tagline ?? (pet ? "Cuidado com hora marcada" : nutri ? "Diário alimentar" : law ? "Advocacia" : realty ? "Compra, venda e aluguel" : clinic ? "Saúde com hora marcada" : food ? "Cardápio digital" : gym ? "Seu treino da semana" : studio ? "App do aluno" : "Agendamento online")}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      items={items}
      bottomNav={pet ? user ? [{ href: `${base}/agendar`, label: "Agendar", icon: "agenda" }, { href: `${base}/meus-pets`, label: "Meus pets", icon: "heart" }] : undefined : nutri && user ? [{ href: `${base}/painel`, label: "Início", icon: "home" }, { href: `${base}/diario`, label: "Diário", icon: "menubook" }, { href: `${base}/adicionar`, label: "Adicionar", icon: "plus", center: true }, { href: `${base}/historico`, label: "Evolução", icon: "chart" }, { href: `${base}/metas`, label: "Perfil", icon: "user" }] : law ? [{ href: `${base}/contato`, label: "Contato", icon: "chat" }, user ? { href: `${base}/minha-area`, label: "Processos", icon: "layers" } : { href: `${base}/entrar`, label: "Entrar", icon: "login" }] : realty ? [{ href: `${base}/imoveis`, label: "Imóveis", icon: "search" }, user ? { href: `${base}/minha-area`, label: "Minha área", icon: "layers" } : { href: `${base}/anunciar`, label: "Anunciar", icon: "megaphone" }] : clinic && user ? [{ href: `${base}/consultas`, label: "Consultas", icon: "agenda" }, { href: `${base}/saude`, label: "Saúde", icon: "heart" }] : food ? [{ href: `${base}/meus-pedidos`, label: "Pedidos", icon: "bag" }, { href: `${base}/fidelidade`, label: "Selos", icon: "gift" }] : studio && user ? [{ href: `${base}/treinos`, label: "Treino", icon: "dumbbell" }, gym ? { href: `${base}/cargas`, label: "Evolução", icon: "chart" } : { href: `${base}/carteirinha`, label: "Check-in", icon: "qr" }] : undefined}
      tip={wa
        ? { title: "Ficou com dúvida?", text: "Fale com a gente pelo WhatsApp.", href: `https://wa.me/55${wa}`, label: "Chamar no WhatsApp", icon: "site", external: true }
        : food ? { title: "Fome?", text: "Escolha e receba em casa.", href: base || "/", label: "Ver cardápio", icon: "menubook" }
        : gym ? { title: "Bora treinar?", text: "Seu treino da semana com cada exercício explicado.", href: user ? `${base}/treinos` : `${base}/cadastro`, label: user ? "Abrir minha semana" : "Montar meu treino", icon: "dumbbell" }
        : studio ? { title: "Conheça o estúdio", text: "Marque uma aula experimental.", href: `${base}/experimental`, label: "Quero experimentar", icon: "gift" }
        : law ? { title: "Precisa de orientação?", text: "Conte o assunto em poucas palavras.", href: `${base}/contato`, label: "Falar com o escritório", icon: "chat" }
        : realty ? { title: "Tem um imóvel?", text: "Venda ou alugue com a gente.", href: `${base}/anunciar`, label: "Anunciar", icon: "megaphone" }
        : { title: "Pronto para marcar?", text: clinic ? "Escolha o profissional e o melhor horário." : "Escolha o serviço e o melhor horário.", href: `${base}/agendar`, label: "Agendar agora", icon: "agenda" }}
      userName={name}
      userSub={user
        ? <form action={signOut} className="inline"><input type="hidden" name="next" value={base || "/"} /><button className="hover:underline">Sair</button></form>
        : food ? "Entre e junte selos" : studio ? "Entre na sua conta" : clinic || realty || law ? "Entre na sua área" : nutri ? "Entre no seu diário" : guestCanBook(s.niche_slug) ? "A conta é opcional" : "Entre para agendar"}
    >
      {children}
      {s.address && <p className="mt-10 text-center text-xs text-slate-400">{s.name} · {s.address}</p>}
    </AdminShell>
  );
}
