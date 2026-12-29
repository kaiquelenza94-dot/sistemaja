import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isPet } from "@/lib/petshop";
import { petSettings } from "@/lib/petshop-dados";
import { redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { isStudio } from "@/lib/estudio";
import { isFood, jobLabel } from "@/lib/restaurante";
import OrderAlert from "@/components/food/OrderAlert";
import Logo from "@/components/Logo";
import InstallApp from "@/components/InstallApp";
import AdminShell from "@/components/AdminShell";
import { hasReminders } from "@/lib/lembretes";
import NextClient from "@/components/lembretes/NextClient";

/** Cada função da equipe do restaurante vê só as telas que usa. */
function foodMenu(p: string, job: string) {
  const all = {
    mesas: { href: `${p}/mesas`, label: "Mesas e comandas", short: "Mesas", icon: "table" }, pedidos: { href: `${p}/pedidos`, label: "Pedidos", short: "Pedidos", icon: "bag" }, pdv: { href: `${p}/pdv`, label: "PDV (vender)", short: "Vender", icon: "receipt" },
    cozinha: { href: `${p}/cozinha`, label: "Painel da cozinha", short: "Cozinha", icon: "flame" }, entregas: { href: `${p}/entregas`, label: "Entregas", short: "Entregas", icon: "bike" }, caixa: { href: `${p}/caixa`, label: "Caixa", short: "Caixa", icon: "caixa" },
    ganhos: { href: `${p}/ganhos`, label: job === "entregador" ? "Minhas entregas e taxas" : "Minhas vendas", short: "Ganhos", icon: "chart" },
  };
  const keys: (keyof typeof all)[] = job === "cozinha" ? ["cozinha"] : job === "caixa" ? ["pdv", "pedidos", "mesas", "entregas", "cozinha", "caixa"] : job === "entregador" ? ["entregas", "ganhos"] : ["mesas", "pedidos", "ganhos"];
  return keys.map((k) => ({ ...all[k], group: "Meu dia" }));
}

/** App do profissional: agenda dele, fechamento e comissão. Instalável na tela do celular. */
export default async function ProLayout({ children, params }: LayoutProps<"/s/[slug]/pro">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  if (isClinic(s.niche_slug) || isRealty(s.niche_slug) || isLaw(s.niche_slug)) redirect(`${base}/admin`);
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
  const studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), pet = isPet(s.niche_slug), taxi = pet && (await petSettings(supabase, s.id)).taxi_enabled;
  const { data: st } = food ? await supabase.from("food_staff").select("job").eq("professional_id", pro.id).maybeSingle() : { data: null };
  const reminders = hasReminders(s.niche_slug);
  const { data: rem } = reminders ? await supabase.from("reminder_settings").select("message").eq("system_id", s.id).maybeSingle() : { data: null };
  const jobItems = food ? foodMenu(p, st?.job ?? "garcom") : [];
  return (
    <AdminShell
      systemName={s.name}
      subtitle={food ? `App: ${jobLabel(st?.job ?? "garcom")}` : studio ? "App do professor" : "App do profissional"}
      install={<InstallApp />}
      logo={<Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={36} />}
      bottomNav={food && jobItems.length > 1 ? jobItems.slice(0, 2).map((i) => ({ href: i.href, label: i.short, icon: i.icon })) : studio ? [{ href: `${p}/aulas`, label: "Aulas", icon: "agenda" }, { href: `${p}/alunos`, label: "Alunos", icon: "clientes" }] : pet ? [{ href: `${p}/banho`, label: "Banho", icon: "drop" }, { href: p, label: "Agenda", icon: "agenda" }] : isNutri(s.niche_slug) ? [{ href: `${p}/nutricao`, label: "Acompanhar", icon: "heart" }, { href: p, label: "Agenda", icon: "agenda" }] : undefined}
      items={food ? jobItems : studio ? [
        { href: `${p}/aulas`, label: "Minhas aulas", icon: "agenda", group: "Meu dia" },
        { href: `${p}/alunos`, label: "Meus alunos", icon: "clientes", group: "Meu dia" },
        { href: p, label: "Horários individuais", icon: "list", group: "Meu dia", exact: true },
        { href: `${p}/ganhos`, label: "Meus ganhos", icon: "caixa", group: "Meu dia" },
      ] : [
        { href: p, label: "Minha agenda", icon: "agenda", group: "Meu dia", exact: true },
        ...(pet ? [{ href: `${p}/banho`, label: "Quadro do banho", icon: "drop", group: "Meu dia" }, ...(taxi ? [{ href: `${p}/leva-e-traz`, label: "Leva e traz", icon: "bike", group: "Meu dia" }] : [])] : []),
        ...(isNutri(s.niche_slug) ? [{ href: `${p}/nutricao`, label: "Acompanhamento", icon: "heart", group: "Meu dia" }, { href: `${p}/alimentos`, label: "Alimentos", icon: "menubook", group: "Meu dia" }, { href: `${p}/receitas`, label: "Receitas", icon: "flame", group: "Meu dia" }] : []),
        { href: `${p}/ganhos`, label: "Meus ganhos", icon: "caixa", group: "Meu dia" },
      ]}
      userName={pro.name}
      userSub={<form action={signOut} className="inline"><input type="hidden" name="next" value={base || "/"} /><button className="hover:underline">Sair</button></form>}
    >
      {food && ["garcom", "caixa"].includes(st?.job ?? "garcom") && <OrderAlert systemId={s.id} root={p} />}
      {reminders && <NextClient systemId={s.id} professionalId={pro.id} business={s.name} message={rem?.message ?? null} href={p} />}
      {children}
    </AdminShell>
  );
}
