import { isShop } from "@/lib/comercio";
import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isPet } from "@/lib/petshop";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";

export default async function TenantLogin({ params, searchParams }: PageProps<"/s/[slug]/entrar">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : isFood(s.niche_slug) ? base || "/" : `${base}/app`;
  const { user } = await getUser();
  if (user) redirect(next);
  return (
    <main className="flex justify-center p-6">
      <AuthForm next={next} title={s.name} subtitle={isShop(s.niche_slug) ? "Acesso da equipe da loja." : isPet(s.niche_slug) ? "Entre ou crie sua conta de tutor para cuidar do seu pet." : isFood(s.niche_slug) ? "Entre ou crie sua conta para juntar selos e repetir pedidos." : isGym(s.niche_slug) ? "Crie sua conta e o app monta o seu treino da semana." : isStudio(s.niche_slug) ? "Entre ou crie sua conta de aluno." : isRealty(s.niche_slug) || isLaw(s.niche_slug) ? "Entre ou crie sua conta de cliente." : isClinic(s.niche_slug) ? "Entre ou crie sua conta de paciente." : isNutri(s.niche_slug) ? "Entre ou crie sua conta para começar o seu diário." : "Entre ou crie sua conta para agendar."} startOnSignup={sp.cadastro === "1"} forgotHref={`${base}/esqueci-senha`} />
    </main>
  );
}
