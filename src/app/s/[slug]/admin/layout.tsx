import { isShop } from "@/lib/comercio";
import { jobLabel as shopJob } from "@/lib/comercio";
import { shopRole } from "@/lib/comercio-dados";
import { shopMenu } from "@/lib/comercio-menu";
import { isNutri } from "@/lib/nutricao";
import { isLaw, lawJobLabel } from "@/lib/advocacia";
import { CASES, lawRole } from "@/lib/advocacia-dados";
import { lawMenu } from "@/lib/advocacia-menu";
import { isRealty, realtyJobLabel } from "@/lib/imobiliaria";
import { SALES, realtyRole } from "@/lib/imobiliaria-dados";
import { realtyMenu } from "@/lib/imobiliaria-menu";
import { isPet } from "@/lib/petshop";
import { petSettings } from "@/lib/petshop-dados";
import { petMenu } from "@/lib/petshop-menu";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isClinic, jobLabel } from "@/lib/clinica";
import { signOut } from "@/lib/actions/auth";
import { clinicRole } from "@/lib/clinica-dados";
import { clinicMenu } from "@/lib/clinica-menu";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import { daysLeft } from "@/lib/metrics";
import OrderAlert from "@/components/food/OrderAlert";
import Logo from "@/components/Logo";
import InstallApp from "@/components/InstallApp";
import AdminShell from "@/components/AdminShell";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { hasHealthRecord } from "@/lib/estetica";
import { hasReminders } from "@/lib/lembretes";
import NextClient from "@/components/lembretes/NextClient";

export default async function AdminLayout({ children, params }: LayoutProps<"/s/[slug]/admin">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/admin`)}`);
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: s.id });
  if (!ok) redirect(base || "/");
  const { data: role } = await supabase.rpc("system_role", { sid: s.id });
  const clinic = isClinic(s.niche_slug), who = clinic ? await clinicRole(supabase, s.id, user.id) : null;
  const agent = isRealty(s.niche_slug) ? await realtyRole(supabase, s.id, user.id) : null;
  const law = isLaw(s.niche_slug) ? await lawRole(supabase, s.id, user.id) : null;
  const shop = isShop(s.niche_slug) ? await shopRole(s.id) : null;
  if (shop && !shop.owner && !shop.staff) redirect(base || "/");
  if (law && !law.owner && !law.staff) redirect(base || "/");
  if (role === "staff" && !clinic && !agent && !law && !shop) redirect(`${base}/pro`);
  if (agent && !agent.owner && !agent.staff) redirect(base || "/");
  if (who && !who.owner && !who.staff) redirect(base || "/");
  const d0 = new Date(`${todayBR()}T00:00:00-03:00`);
  const { count: todayCount } = await supabase.from("appointments").select("id", { count: "exact", head: true })
    .eq("system_id", s.id).eq("status", "confirmed").gte("starts_at", d0.toISOString()).lt("starts_at", new Date(d0.getTime() + 86400000).toISOString());
  const a = `${base}/admin`;
  const gym = isGym(s.niche_slug), studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), nutri = isNutri(s.niche_slug), pet = isPet(s.niche_slug);
  const { count: newOrders } = food ? await supabase.from("food_orders").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "new") : { count: 0 };
  const { data: due } = who?.can(["medico", "recepcao"]) ? await supabase.rpc("clinic_messages", { p_system: s.id }) : { data: null };
  const { data: realtyDue } = agent ? await supabase.rpc("realty_queue", { p_system: s.id }) : { data: null };
  const { data: lawDue } = law ? await supabase.rpc("law_queue", { p_system: s.id }) : { data: null };
  const { data: shopDue } = shop ? await supabase.rpc("shop_alerts", { sid: s.id }) : { data: null };
  const items = shop ? shopMenu(a, shop.can, shop.owner, shop.cfg.hidden_modules) : law ? lawMenu(a, law) : agent ? realtyMenu(a, agent) : who ? clinicMenu(a, who) : pet ? petMenu(a, await petSettings(supabase, s.id)) : food ? [
    { href: a, label: "Dashboard", icon: "dash", group: "Operação", exact: true },
    { href: `${a}/tutoriais`, label: "Tutoriais", icon: "play", group: "Operação" },
    { href: `${a}/pedidos`, label: "Pedidos", icon: "bag", group: "Operação" },
    { href: `${a}/pdv`, label: "PDV (vender)", icon: "receipt", group: "Operação" },
    { href: `${a}/mesas`, label: "Mesas e comandas", icon: "table", group: "Operação" },
    { href: `${a}/cozinha`, label: "Painel da cozinha", icon: "flame", group: "Operação" },
    { href: `${a}/entregas`, label: "Entregas", icon: "bike", group: "Operação" },
    { href: `${a}/clientes`, label: "Clientes", icon: "clientes", group: "Operação" },
    { href: `${a}/cardapio`, label: "Cardápio", icon: "menubook", group: "Cadastros" },
    { href: `${a}/estoque`, label: "Estoque e ingredientes", icon: "box", group: "Cadastros" },
    { href: `${a}/equipe`, label: "Garçons e equipe", icon: "equipe", group: "Cadastros" },
    { href: `${a}/canais`, label: "Vendas por canal", icon: "chart", group: "Vendas" },
    { href: `${a}/cupons`, label: "Cupons e fidelidade", icon: "gift", group: "Vendas" },
    { href: `${a}/divulgar`, label: "Divulgar", icon: "site", group: "Vendas" },
    { href: `${a}/campanhas`, label: "Campanhas", icon: "megaphone", group: "Vendas" },
    { href: `${a}/avisos`, label: "Avisos", icon: "bell", group: "Vendas" },
    { href: `${a}/caixa`, label: "Caixa", icon: "caixa", group: "Financeiro" },
    { href: `${a}/relatorios`, label: "Relatórios", icon: "chart", group: "Financeiro" },
    { href: `${a}/integracoes`, label: "Pagamentos e apps", icon: "card", group: "Sistema" },
    { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Sistema" },
  ] : gym ? [
    { href: a, label: "Dashboard", icon: "dash", group: "Operação", exact: true },
    { href: `${a}/tutoriais`, label: "Tutoriais", icon: "play", group: "Operação" },
    { href: `${a}/alunos`, label: "Clientes", icon: "clientes", group: "Operação" },
    { href: `${a}/notificacoes`, label: "Recados prontos", icon: "bell", group: "Operação" },
    { href: `${a}/planos`, label: "Planos à venda", icon: "planos", group: "Vendas" },
    { href: `${a}/divulgar`, label: "Divulgar", icon: "site", group: "Vendas" },
    { href: `${a}/campanhas`, label: "Campanhas", icon: "megaphone", group: "Vendas" },
    { href: `${a}/avisos`, label: "Avisos no app", icon: "layers", group: "Vendas" },
    { href: `${a}/mensalidades`, label: "Mensalidades", icon: "card", group: "Financeiro" },
    { href: `${a}/matriculas`, label: "Assinaturas", icon: "repeat", group: "Financeiro" },
    { href: `${a}/caixa`, label: "Caixa", icon: "caixa", group: "Financeiro" },
    { href: `${a}/relatorios`, label: "Relatórios", icon: "chart", group: "Financeiro" },
    { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Sistema" },
  ] : studio ? [
    { href: a, label: "Dashboard", icon: "dash", group: "Operação", exact: true },
    { href: `${a}/tutoriais`, label: "Tutoriais", icon: "play", group: "Operação" },
    { href: `${a}/aulas`, label: "Agenda de aulas", icon: "agenda", group: "Operação" },
    { href: `${a}/checkin`, label: "Check-in", icon: "qr", group: "Operação" },
    { href: `${a}/alunos`, label: "Alunos", icon: "clientes", group: "Operação" },
    { href: `${a}/treinos`, label: "Modelos de treino", icon: "dumbbell", group: "Operação" },
    { href: `${a}/avaliacoes`, label: "Avaliação física", icon: "ruler", group: "Operação" },
    { href: `${a}/notificacoes`, label: "Notificações", icon: "bell", group: "Operação" },
    { href: `${a}/agenda`, label: "Horários individuais", icon: "list", group: "Operação" },
    { href: `${a}/funil`, label: "Funil de vendas", icon: "funnel", group: "Vendas" },
    { href: `${a}/divulgar`, label: "Divulgar", icon: "site", group: "Vendas" },
    { href: `${a}/campanhas`, label: "Campanhas", icon: "megaphone", group: "Vendas" },
    { href: `${a}/avisos`, label: "Mural de avisos", icon: "layers", group: "Vendas" },
    { href: `${a}/mensalidades`, label: "Mensalidades", icon: "card", group: "Financeiro" },
    { href: `${a}/matriculas`, label: "Matrículas e renovação", icon: "repeat", group: "Financeiro" },
    { href: `${a}/caixa`, label: "Caixa", icon: "caixa", group: "Financeiro" },
    { href: `${a}/comissoes`, label: "Comissões", icon: "percent", group: "Financeiro" },
    { href: `${a}/relatorios`, label: "Relatórios", icon: "chart", group: "Financeiro" },
    { href: `${a}/planos`, label: "Planos", icon: "planos", group: "Cadastros" },
    { href: `${a}/grade`, label: "Grade de aulas", icon: "agenda", group: "Cadastros" },
    { href: `${a}/equipe`, label: "Professores e horários", icon: "equipe", group: "Cadastros" },
    { href: `${a}/servicos`, label: "Serviços avulsos", icon: "servicos", group: "Cadastros" },
    { href: `${a}/produtos`, label: "Produtos e estoque", icon: "box", group: "Cadastros" },
    { href: `${a}/acesso`, label: "Acesso e catraca", icon: "shield", group: "Sistema" },
    { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Sistema" },
  ] : [
    { href: a, label: "Dashboard", icon: "dash", group: "Operação", exact: true },
    { href: `${a}/tutoriais`, label: "Tutoriais", icon: "play", group: "Operação" },
    { href: `${a}/agenda`, label: "Agenda", icon: "agenda", group: "Operação" },
    ...(nutri ? [
      { href: `${a}/nutricao`, label: "Acompanhamento", icon: "heart", group: "Operação" },
      { href: `${a}/alimentos`, label: "Alimentos", icon: "menubook", group: "Operação" },
    ] : [{ href: `${a}/lembretes`, label: "Lembretes", icon: "chat", group: "Operação" }]),
    { href: `${a}/fila`, label: "Fila de espera", icon: "list", group: "Operação" },
    { href: `${a}/clientes`, label: "Clientes", icon: "clientes", group: "Operação" },
    { href: `${a}/retornos`, label: "Retornos", icon: "repeat", group: "Operação" },
    { href: `${a}/avisos`, label: "Avisos", icon: "bell", group: "Operação" },
    { href: `${a}/divulgar`, label: "Divulgar", icon: "site", group: "Marketing" },
    { href: `${a}/campanhas`, label: "Campanhas", icon: "megaphone", group: "Marketing" },
    { href: `${a}/caixa`, label: "Caixa", icon: "caixa", group: "Financeiro" },
    { href: `${a}/comissoes`, label: "Comissões", icon: "percent", group: "Financeiro" },
    { href: `${a}/relatorios`, label: "Relatórios", icon: "chart", group: "Financeiro" },
    { href: `${a}/notas-fiscais`, label: "Notas fiscais", icon: "receipt", group: "Financeiro" },
    { href: `${a}/servicos`, label: "Serviços", icon: "servicos", group: "Cadastros" },
    { href: `${a}/equipe`, label: "Equipe e horários", icon: "equipe", group: "Cadastros" },
    { href: `${a}/pacotes`, label: "Pacotes", icon: "gift", group: "Cadastros" },
    { href: `${a}/sessoes`, label: hasHealthRecord(s.niche_slug) ? "Sessões contratadas" : "Pacotes por cliente", icon: "layers", group: "Cadastros" },
    { href: `${a}/planos`, label: "Planos de clientes", icon: "planos", group: "Cadastros" },
    { href: `${a}/produtos`, label: "Produtos e estoque", icon: "box", group: "Cadastros" },
    { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Sistema" },
  ];
  const reminders = hasReminders(s.niche_slug);
  const { data: rem } = reminders ? await supabase.from("reminder_settings").select("enabled, state, message").eq("system_id", s.id).maybeSingle() : { data: null };
  // Negócio que assina este sistema de um assinante: menu e aviso da mensalidade
  const { data: plan } = s.offer_id && role === "admin" ? await supabase.from("client_billing").select("asaas_subscription_id, due_on").eq("system_id", s.id).maybeSingle() : { data: null };
  const trialLeft = s.offer_id && role === "admin" && !plan?.asaas_subscription_id ? daysLeft(s.client_expires_at) : null;
  const late = !!plan?.due_on && plan.due_on < todayBR();
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  const backHref = s.owner_id === user.id ? (!root || root.startsWith("localhost") ? "/painel" : `https://${root}/painel`) : undefined;
  return (
    <AdminShell
      light={(await cookies()).get("tema")?.value === "claro"}
      themeToggle
      install={<InstallApp />}
      titles={shop ? { [`${a}/loja/inicio`]: "Deixar a loja pronta", [`${a}/loja/avisos`]: "Avisos" } : law ? { [`${a}/pecas`]: "Peça" } : agent ? { [`${a}/pessoas`]: "Ficha do cliente" } : pet ? { [`${a}/hotel`]: "Hotel e creche", [`${a}/leva-e-traz`]: "Leva e traz" } : undefined}
      bottomNav={shop ? (shop.can("vender") ? [{ href: `${a}/loja/pdv`, label: "Vender", icon: "receipt" }, shop.can("produtos") ? { href: `${a}/loja/produtos`, label: "Produtos", icon: "box" } : { href: `${a}/loja/clientes`, label: "Clientes", icon: "clientes" }] : [{ href: `${a}/loja/estoque`, label: "Estoque", icon: "layers" }, { href: `${a}/loja/produtos`, label: "Produtos", icon: "box" }]) : pet ? [{ href: `${a}/agenda`, label: "Agenda", icon: "agenda" }, { href: `${a}/banho`, label: "Banho", icon: "drop" }] : law ? (law.can(CASES) ? [{ href: `${a}/prazos`, label: "Prazos", icon: "agenda" }, { href: `${a}/processos`, label: "Processos", icon: "layers" }] : law.job === "financeiro" ? [{ href: `${a}/honorarios`, label: "Honorários", icon: "card" }, { href: `${a}/financeiro`, label: "Financeiro", icon: "caixa" }] : [{ href: `${a}/audiencias`, label: "Agenda", icon: "agenda" }, { href: `${a}/clientes`, label: "Clientes", icon: "clientes" }]) : agent ? [agent.can(SALES) ? { href: `${a}/leads`, label: "Leads", icon: "gift" } : { href: `${a}/locacoes`, label: "Locações", icon: "repeat" }, { href: `${a}/imoveis`, label: "Imóveis", icon: "home" }] : who ? (who.can(["medico", "recepcao"]) ? [{ href: `${a}/agenda`, label: "Agenda", icon: "agenda" }, { href: `${a}/pacientes`, label: "Pacientes", icon: "clientes" }] : [{ href: `${a}/contas`, label: "Contas", icon: "card" }, { href: `${a}/pacientes`, label: "Pacientes", icon: "clientes" }]) : food ? [{ href: `${a}/pedidos`, label: "Pedidos", icon: "bag" }, { href: `${a}/mesas`, label: "Mesas", icon: "table" }] : gym ? [{ href: `${a}/alunos`, label: "Clientes", icon: "clientes" }, { href: `${a}/mensalidades`, label: "Receber", icon: "card" }] : studio ? [{ href: `${a}/aulas`, label: "Agenda", icon: "agenda" }, { href: `${a}/alunos`, label: "Alunos", icon: "clientes" }] : nutri ? [{ href: `${a}/nutricao`, label: "Acompanhar", icon: "heart" }, { href: `${a}/agenda`, label: "Agenda", icon: "agenda" }] : [{ href: `${a}/agenda`, label: "Agenda", icon: "agenda" }, { href: `${a}/clientes`, label: "Clientes", icon: "clientes" }]}
      systemName={s.name}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      items={s.offer_id && role === "admin" ? [...items, { href: `${base}/assinatura`, label: "Minha assinatura", icon: "card", group: "Sistema" }] : items}
      tip={{ title: shop ? "Site com os seus produtos" : law ? "Site e área do cliente" : agent ? "Seu site imobiliário" : clinic ? "Site e área do paciente" : food ? "Seu cardápio digital" : gym ? "O app dos seus clientes" : studio ? "Seu site e o app do aluno" : nutri ? "Site e diário do cliente" : pet ? "Site e área do tutor" : "Seu site de agendamento", text: `Veja como seus ${gym ? "clientes" : studio ? "alunos" : clinic ? "pacientes" : pet ? "tutores" : "clientes"} enxergam o sistema.`, href: base || "/", label: "Abrir site" }}
      search={shop ? (shop.can("produtos") ? { action: `${a}/loja/produtos`, placeholder: "Buscar produtos..." } : { action: `${a}/loja/clientes`, placeholder: "Buscar clientes..." }) : pet ? { action: `${a}/pets`, placeholder: "Buscar pets..." } : clinic ? { action: `${a}/pacientes`, placeholder: "Buscar pacientes..." } : studio ? { action: `${a}/alunos`, placeholder: gym ? "Buscar clientes..." : "Buscar alunos..." } : { action: `${a}/clientes`, placeholder: "Buscar clientes..." }}
      bell={shop ? { href: `${a}/loja/avisos`, count: (shopDue as unknown[] | null)?.length ?? 0 } : law ? { href: law.can(["socio", "advogado", "secretaria", "financeiro"]) ? `${a}/mensagens` : `${a}/tarefas`, count: (lawDue as unknown[] | null)?.length ?? 0 } : agent ? { href: `${a}/mensagens`, count: (realtyDue as unknown[] | null)?.length ?? 0 } : clinic ? { href: who?.can(["medico", "recepcao"]) ? `${a}/mensagens` : `${a}/contas`, count: (due as unknown[] | null)?.length ?? 0 } : food ? { href: `${a}/pedidos`, count: newOrders ?? 0 } : { href: studio ? `${a}/notificacoes` : `${a}/agenda`, count: todayCount ?? 0 }}
      userName={shop?.staff && shop.me ? shop.me.name : law?.staff && law.me ? law.me.name : who?.staff && who.me ? who.me.name : agent?.staff && agent.me ? agent.me.name : user.email?.split("@")[0] ?? "Admin"}
      userSub={backHref ? <a href={backHref} className="hover:underline">← Meus sistemas</a> : who?.staff || agent?.staff || law?.staff || shop?.staff ? <form action={signOut} className="inline"><input type="hidden" name="next" value={base || "/"} /><button className="hover:underline">{shop ? shopJob(shop.job!) : law ? lawJobLabel(law.job!) : agent ? realtyJobLabel(agent.job!) : jobLabel(who!.job!)} · Sair</button></form> : "Administrador"}
    >
      {user.user_metadata?.must_change_password && (
        <a href="/redefinir-senha" className="card mb-6 block border-amber-500/40 text-sm text-amber-300">Você está usando a senha provisória. Clique aqui para criar a sua senha.</a>
      )}
      {(late || (trialLeft !== null && trialLeft <= 5)) && (
        <a href={`${base}/assinatura`} className="card mb-6 block border-amber-500/40 text-sm text-amber-300">{late || trialLeft === null ? "Sua mensalidade está em atraso. Pague para o sistema não ser bloqueado." : `Seu acesso termina ${trialLeft < 1 ? "hoje" : `em ${trialLeft} ${trialLeft === 1 ? "dia" : "dias"}`}. Assine para continuar sem parar.`}</a>
      )}
      {rem?.enabled && rem.state === "down" && (
        <a href={`${a}/lembretes`} className="card mb-6 block border-amber-500/40 text-sm text-amber-300">O WhatsApp dos lembretes desconectou. Até você conectar de novo, o aviso do próximo cliente aparece aqui com a mensagem pronta. Toque para conectar.</a>
      )}
      {food && <OrderAlert systemId={s.id} root={a} />}
      {reminders && <NextClient systemId={s.id} business={s.name} message={rem?.message ?? null} href={`${a}/agenda`} onAgenda={!pet} />}
      {children}
    </AdminShell>
  );
}
