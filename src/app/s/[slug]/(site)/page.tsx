import { isShop } from "@/lib/comercio";
import ShopSite from "@/components/comercio/Site";
import ProductsSection from "./ProductsSection";
import { canSaveClients } from "@/lib/agenda-regras";
import { waDigits } from "@/lib/whatsapp";
import LawHome from "@/components/advocacia/Home";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyHome from "@/components/imobiliaria/Home";
import { isNutri } from "@/lib/nutricao";
import { redirect } from "next/navigation";
import NutriPitch from "@/components/nutricao/Pitch";
import { isPet } from "@/lib/petshop";
import { PetHome, PetServices } from "@/components/petshop/Site";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import ClinicHome from "@/components/clinica/Home";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { brl, dateTime } from "@/lib/format";
import { loadMember, SUB_LABEL, SUB_TONE } from "@/lib/portal";
import { HistoryRow, LoyaltyCard, UpcomingRow } from "@/components/MemberBits";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import FoodHome from "@/components/food/FoodHome";
import { currentStudent } from "@/lib/aluno";
import Flash from "@/components/estudio/Flash";
import NoStudent from "@/components/estudio/NoStudent";
import GymLanding from "@/components/musculacao/GymLanding";
import GymHome from "@/components/musculacao/GymHome";
import StudentHome from "@/components/estudio/StudentHome";
import Schedule from "@/components/estudio/Schedule";
import TrialForm from "@/components/estudio/TrialForm";
import Vitrine, { ServicesSection, PlansSection } from "./Vitrine";
import PromoStrip from "./PromoStrip";

export default async function TenantHome({ params, searchParams }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { user } = await getUser();
  const supabase = await createClient();
  if (isFood(s.niche_slug)) { const { repetir } = await searchParams; return <FoodHome supabase={supabase} s={s} base={base} user={user} repeat={typeof repetir === "string" ? repetir : undefined} />; }
  if (isShop(s.niche_slug)) return <ShopSite s={s} />;
  if (isLaw(s.niche_slug)) return <LawHome s={s} base={base} sp={await searchParams} />;
  if (isRealty(s.niche_slug)) return <RealtyHome s={s} base={base} sp={await searchParams} />;
  if (isClinic(s.niche_slug)) return <ClinicHome slug={slug} sp={await searchParams} />;
  const nutri = isNutri(s.niche_slug);
  if (nutri && user) redirect(`${base}/painel`);
  const [{ data: services }, { data: plans }] = await Promise.all([
    supabase.from("services").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("client_plans").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
  ]);
  const studio = isStudio(s.niche_slug);
  if (studio && user) {
    const { me } = await currentStudent(slug, "/");
    return me ? <div className="space-y-5"><PromoStrip systemId={s.id} base={base} to="/mensalidades" /><Flash sp={await searchParams} />{isGym(s.niche_slug) ? <GymHome supabase={supabase} system={s} base={base} me={me} /> : <StudentHome supabase={supabase} system={s} base={base} me={me} />}</div> : <NoStudent gym={isGym(s.niche_slug)} />;
  }
  if (isGym(s.niche_slug)) {
    const { data: rule } = await supabase.rpc("training_rule", { p_system: s.id });
    return <div className="space-y-6"><PromoStrip systemId={s.id} base={base} to="/cadastro" /><GymLanding s={s} base={base} plans={(plans ?? []).filter((p) => p.kind !== "pacote")} trial={rule === false} /></div>;
  }
  if (!user) {
    const [{ data: pros }, { data: hours }, { data: reviews }, { data: stats }] = await Promise.all([
      supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
      supabase.from("working_hours").select("weekday,opens,closes").eq("system_id", s.id),
      supabase.rpc("public_reviews", { sid: s.id }),
      supabase.rpc("public_stats", { sid: s.id }),
    ]);
    return (
      <div className="space-y-6">
      <PromoStrip systemId={s.id} base={base} to={studio ? "/experimental" : undefined} />
      {nutri && <NutriPitch base={base} />}
      <Vitrine s={s} base={base} services={services ?? []} plans={plans ?? []} pros={pros ?? []} hours={hours ?? []}
        reviews={reviews ?? []} stats={(stats as unknown as Parameters<typeof Vitrine>[0]["stats"][])?.[0] ?? null} now={new Date()}
        products={canSaveClients(s.niche_slug) ? <ProductsSection systemId={s.id} name={s.name} whatsapp={s.whatsapp} /> : undefined}
        pet={isPet(s.niche_slug) ? <PetServices systemId={s.id} base={base} /> : undefined}
        studio={studio ? { schedule: <Schedule supabase={supabase} systemId={s.id} back={base || "/"} />, trial: <TrialForm systemId={s.id} /> } : undefined} />
      </div>
    );
  }
  const wa = waDigits(s.whatsapp);
  const m = user ? await loadMember(slug, "") : null;
  if (m && isPet(s.niche_slug)) return <div className="space-y-6"><PromoStrip systemId={s.id} base={base} /><PetHome slug={slug} sp={await searchParams} loyalty={m.loyalty} notices={m.notices} /><PlansSection plans={plans ?? []} base={base} /></div>;
  const first = (m?.profile?.full_name || user?.email || "").split(" ")[0].split("@")[0];
  const next = m?.upcoming[0];
  const planUse = m?.activeSub?.client_plans;

  return (
    <div className="space-y-8">
      <PromoStrip systemId={s.id} base={base} />
      {m ? (
        <>
          <section className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Olá, {first}! <span className="emo">👋</span></h2>
            <p className="mt-2 max-w-md text-slate-600">
              {next ? `Seu próximo horário: ${next.services?.name}, ${dateTime(next.starts_at)}.` : "Você não tem horários marcados. Que tal agendar o próximo?"}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={`${base}/agendar`} className="btn">Agendar horário</Link>
              {wa && <a href={`https://wa.me/${wa}`} target="_blank" className="btn-outline">Falar no WhatsApp</a>}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="card">
              <h3 className="mb-3 font-bold text-slate-900">Próximo agendamento</h3>
              {next ? <UpcomingRow a={next} base={base} /> : <p className="text-sm text-slate-500">Nada marcado por enquanto.</p>}
            </div>
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Meu plano</h3>
                {m.activeSub && <span className={`badge ${SUB_TONE[m.activeSub.status]}`}>{SUB_LABEL[m.activeSub.status]}</span>}
              </div>
              {planUse ? (
                <>
                  <p className="text-lg font-bold text-slate-900">{planUse.name}</p>
                  <p className="text-sm text-slate-500">{brl(planUse.price_cents)}/mês</p>
                  {planUse.included_visits ? (
                    <div className="mt-3">
                      <p className="text-xs text-slate-500">{m.usedThisMonth} de {planUse.included_visits} atendimentos neste mês</p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${Math.min(100, (m.usedThisMonth / planUse.included_visits) * 100)}%` }} /></div>
                    </div>
                  ) : <p className="mt-3 text-xs text-slate-500">Atendimentos ilimitados neste plano.</p>}
                </>
              ) : (
                <p className="text-sm text-slate-500">Você ainda não tem plano. <Link href={`${base}/meu-plano`} className="brand-text underline">Ver planos</Link></p>
              )}
            </div>
            <LoyaltyCard {...m.loyalty} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-bold text-slate-900">Avisos</h3><Link href={`${base}/avisos`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>
              {m.notices.length === 0 ? <p className="py-4 text-sm text-slate-500">Sem novidades por enquanto.</p> : (
                <ul className="divide-y divide-slate-100">{m.notices.slice(0, 3).map((n) => <li key={n.id} className="py-2.5"><p className="font-semibold text-slate-900">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></li>)}</ul>
              )}
            </div>
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-bold text-slate-900">Últimos atendimentos</h3><Link href={`${base}/meus-agendamentos`} className="text-sm font-semibold brand-text">Ver histórico →</Link></div>
              {m.history.length === 0 ? <p className="py-4 text-sm text-slate-500">Seu histórico aparece aqui.</p> : (
                <div className="divide-y divide-slate-100">{m.history.slice(0, 2).map((a) => <HistoryRow key={a.id} a={a} base={base} />)}</div>
              )}
            </div>
          </section>
        </>
      ) : null}

      <ServicesSection services={services ?? []} base={base} />
      {canSaveClients(s.niche_slug) && <ProductsSection systemId={s.id} name={s.name} whatsapp={s.whatsapp} />}
      <PlansSection plans={plans ?? []} base={base} />
    </div>
  );
}
