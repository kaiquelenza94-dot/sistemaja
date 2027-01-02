import { isShop } from "@/lib/comercio";
import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isClinic } from "@/lib/clinica";
import { isPet } from "@/lib/petshop";
import { petSettings } from "@/lib/petshop-dados";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { waLink } from "@/lib/whatsapp";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import Logo from "@/components/Logo";

/** Página de links (para a bio do Instagram e para mandar no WhatsApp). */
export default async function Links({ params }: PageProps<"/s/[slug]/links">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const [{ data: promos }, { count: plans }] = await Promise.all([
    supabase.from("campaigns").select("id, title, discount_pct, coupon").eq("system_id", s.id).eq("show_on_site", true).eq("active", true).limit(2),
    supabase.from("client_plans").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("active", true),
  ]);
  const wa = waLink(s.whatsapp, `Olá! Vim pelo link da ${s.name}.`);
  const studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), clinic = isClinic(s.niche_slug), realty = isRealty(s.niche_slug), law = isLaw(s.niche_slug), nutri = isNutri(s.niche_slug), pet = isPet(s.niche_slug), hotel = pet && (await petSettings(supabase, s.id)).hotel_enabled, shop = isShop(s.niche_slug), cta = shop ? base || "/" : law ? `${base}/contato` : realty ? `${base}/imoveis` : food ? base || "/" : isGym(s.niche_slug) ? `${base}/cadastro` : studio ? `${base}/experimental` : `${base}/agendar`;
  const links: [string, string, boolean][] = [
    ...(nutri ? [[`${base}/diario`, "🥗 Meu diário alimentar", false] as [string, string, boolean]] : []),
    [cta, shop ? "🛍️ Ver produtos e pedir" : law ? "⚖️ Falar com o escritório" : realty ? "🏠 Ver imóveis" : food ? "🍽️ Ver cardápio e pedir" : isGym(s.niche_slug) ? "🏋️ Montar meu treino" : studio ? "💪 Aula experimental" : pet ? "🛁 Agendar banho e tosa" : clinic || nutri ? "📅 Marcar consulta" : "📅 Agendar horário", false],
    // No cardápio o botão principal já abre o site.
    ...(food || shop ? [] : [[base || "/", "🌐 Conhecer nosso site", false] as [string, string, boolean]]),
    ...(hotel ? [[`${base}/hotel`, "🏨 Hotel e creche", false] as [string, string, boolean]] : []),
    ...(realty ? [[`${base}/anunciar`, "🔑 Anunciar meu imóvel", false] as [string, string, boolean]] : []),
    ...(studio && !isGym(s.niche_slug) ? [[`${base}/aulas`, "📅 Grade de aulas", false] as [string, string, boolean]] : []),
    ...(plans ? [[`${base}/#planos`, studio ? "⭐ Planos" : "⭐ Planos e pacotes", false] as [string, string, boolean]] : []),
    ...(wa ? [[wa, "💬 Falar no WhatsApp", true] as [string, string, boolean]] : []),
    ...(s.instagram ? [[`https://instagram.com/${s.instagram}`, "📸 Instagram", true] as [string, string, boolean]] : []),
    ...(s.address ? [[`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`, "📍 Como chegar", true] as [string, string, boolean]] : []),
    ...(shop ? [] : [[`${base}/entrar`, food ? "🎁 Meus pedidos e selos" : isGym(s.niche_slug) ? "👤 Já tenho conta" : studio ? "👤 App do aluno" : pet ? "🐾 Meus pets" : clinic ? "👤 Área do paciente" : realty || law ? "👤 Área do cliente" : "👤 Minha área", false] as [string, string, boolean]]),
  ];
  return (
    <div className="mx-auto w-full max-w-md space-y-4 py-6 text-center">
      <div className="flex justify-center"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={88} /></div>
      <h1 className="font-display text-3xl font-bold">{s.name}</h1>
      {s.tagline && <p className="text-slate-500">{s.tagline}</p>}
      {promos?.map((p) => (
        <a key={p.id} href={cta} className="card block border-2 py-3 text-sm" style={{ borderColor: "var(--brand)" }}>
          🎁 <b>{p.title}</b>{p.discount_pct ? ` · ${p.discount_pct}% off` : ""}{p.coupon ? ` · cupom ${p.coupon}` : ""}
        </a>
      ))}
      <div className="space-y-3 pt-2">
        {links.map(([href, label, ext], i) => (
          <a key={href} href={href} target={ext ? "_blank" : undefined} className={`${i === 0 ? "btn" : "btn-outline"} w-full justify-center py-3 text-base`}>{label}</a>
        ))}
      </div>
    </div>
  );
}
