import Link from "next/link";
import type { System } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { realtySite } from "@/lib/imobiliaria-dados";
import type { PublicProperty } from "@/lib/imobiliaria";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import Chat from "@/components/imobiliaria/Chat";
import PropertyCard, { SearchBar } from "@/components/imobiliaria/PropertyCard";

/** Página inicial do site imobiliário. */
export default async function Home({ s, base, sp }: { s: System; base: string; sp: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient(), [site, { data }] = await Promise.all([realtySite(s.id), supabase.rpc("realty_search", { p_system: s.id, f: {}, p_limit: 6 })]), r = data as { total: number; items: PublicProperty[] }, creci = site.creci && (/creci/i.test(site.creci) ? site.creci : `CRECI ${site.creci}`);
  return (
    <div className="space-y-10"><Flash sp={sp} />
      <section className="vitrine-hero relative overflow-hidden rounded-3xl border border-slate-200">{site.cover_url && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={site.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-[#070d1f] via-[#070d1f]/75 to-[#070d1f]/40" /></>}<div className="relative space-y-6 p-6 sm:p-10"><div className={site.cover_url ? "na-foto text-white" : ""}><h2 className="font-display max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">{site.site_title || s.tagline || "O imóvel certo para o seu momento."}</h2><p className="mt-3 text-sm opacity-80">{[site.total ? `${site.total} ${site.total === 1 ? "imóvel disponível" : "imóveis disponíveis"}` : "", creci].filter(Boolean).join(" · ")}</p></div><div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5"><SearchBar base={base} cities={site.cities} areas={site.areas} /></div></div></section>
      <section className="space-y-4"><div className="flex items-end justify-between gap-3"><h2 className="font-display text-2xl font-bold">Imóveis em destaque</h2><Link href={`${base}/imoveis`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>{r.items.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{r.items.map((p) => <PropertyCard key={p.code} p={p} base={base} />)}</div> : <p className="card text-center text-sm text-slate-500">Os primeiros imóveis entram em breve. Chame no WhatsApp e conte o que você procura.</p>}</section>
      {site.accept_owners && <section className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-3xl p-7 text-white"><div className="max-w-xl"><h2 className="text-2xl font-bold">Quer vender ou alugar o seu imóvel?</h2><p className="mt-1 text-white/85">Conte sobre ele e um corretor te chama para fazer a avaliação.</p></div><Link href={`${base}/anunciar`} className="rounded-full bg-white px-6 py-3 font-semibold brand-text">Anunciar meu imóvel</Link></section>}
      {site.team.length > 0 && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Nossos corretores</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{site.team.map((b) => <div key={b.name} className="card flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {b.photo_url ? <img src={b.photo_url} alt={b.name} className="h-16 w-16 rounded-full object-cover" /> : <span className="brand-soft brand-text flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-bold">{b.name[0]}</span>}<div className="min-w-0 flex-1"><b>{b.name}</b><p className="text-xs text-slate-500">{b.creci ? `CRECI ${b.creci}` : "Corretor"}</p>{b.bio && <p className="mt-1 text-sm text-slate-500">{b.bio}</p>}</div>{b.phone && <WhatsAppButton compact label={`Falar com ${b.name}`} href={waLink(b.phone, `Olá, ${b.name.split(" ")[0]}! Vim pelo site da ${s.name}.`)} />}</div>)}</div></section>}
      {site.about && <section className="card"><h2 className="font-display text-2xl font-bold">Sobre nós</h2><p className="mt-2 whitespace-pre-line text-slate-600">{site.about}</p></section>}
      {site.show_chat && <Chat systemId={s.id} agency={s.name} base={base} areas={site.areas} />}
    </div>
  );
}
