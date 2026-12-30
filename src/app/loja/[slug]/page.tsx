import { brandVars } from "@/lib/cores";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { featuresFor, nicheFor } from "@/lib/vendas";
import { waLink } from "@/lib/whatsapp";
import Logo from "@/components/Logo";
import { CONSUMER_NICHES, NICHE_SHOW } from "@/lib/plataforma";
import { systemUrl } from "@/lib/tenant";

async function load(slug: string) {
  const supabase = await createClient();
  const { data: site } = await supabase.from("subscriber_sites").select("*").eq("slug", slug).maybeSingle();
  if (!site) return null;
  const { data: offers } = await supabase.from("offers").select("id, slug, name, tagline, logo_url, logo_svg, primary_color, price_cents, trial_days, niche_slug, niches(name, icon)")
    .eq("owner_id", site.user_id).eq("active", true).order("created_at");
  // Apps de treino e nutrição do assinante: quem compra é a pessoa que vai usar, então o link leva direto ao app
  const { data: apps } = await supabase.from("systems").select("id, slug, name, tagline, logo_url, logo_svg, primary_color, niche_slug, niches(name, icon), client_plans(price_cents, active)")
    .eq("owner_id", site.user_id).eq("active", true).is("offer_id", null).in("niche_slug", CONSUMER_NICHES).order("created_at");
  return { site, offers: offers ?? [], apps: apps ?? [] };
}

export async function generateMetadata({ params }: PageProps<"/loja/[slug]">): Promise<Metadata> {
  const d = await load((await params).slug);
  return d ? { title: d.site.name, description: d.site.tagline ?? `Sistemas prontos para o seu negócio · ${d.site.name}` } : {};
}

/** Site do assinante: vitrine de todos os sistemas que ele vende. */
export default async function Loja({ params }: PageProps<"/loja/[slug]">) {
  const d = await load((await params).slug);
  if (!d || !d.site.published) notFound();
  const { site, offers, apps } = d;
  const wa = waLink(site.whatsapp, `Olá! Vi o site da ${site.name} e quero saber mais sobre os sistemas.`);
  return (
    <main className="marca-aqui mx-auto w-full max-w-6xl flex-1 space-y-16 p-4 sm:p-8" style={brandVars(site.primary_color)}>
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Logo url={site.logo_url} name={site.name} size={40} /><b className="font-display text-xl">{site.name}</b></div>
        <nav className="flex items-center gap-2">
          <a href="#sistemas" className="btn-outline hidden px-3 py-1.5 text-sm sm:inline-flex">Sistemas</a>
          {wa && <a href={wa} target="_blank" className="btn px-3 py-1.5 text-sm">Falar no WhatsApp</a>}
        </nav>
      </header>

      <section className="vitrine-hero rounded-[2rem] px-6 py-14 sm:px-12">
        <p className="brand-text text-sm font-semibold uppercase tracking-widest">Sistemas de gestão com a sua cara</p>
        <h1 className="font-display text-gradient mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">{site.tagline || "O sistema certo para o seu negócio crescer."}</h1>
        <p className="mt-5 max-w-2xl text-slate-300">Sistema completo com site próprio para os seus clientes, caixa, equipe e relatórios. Coloque o seu nome, a sua logo e as suas cores e use como se fosse seu. Você assina, recebe o acesso na hora e começa a usar no mesmo dia.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#sistemas" className="btn">Ver os sistemas</a>
          {wa && <a href={wa} target="_blank" className="btn-outline">Tirar dúvidas</a>}
        </div>
      </section>

      <section id="sistemas" className="space-y-6">
        <div><p className="brand-text text-sm font-semibold uppercase tracking-widest">Escolha o seu</p><h2 className="font-display text-3xl font-bold">Um sistema para cada tipo de negócio</h2></div>
        {offers.length + apps.length === 0 ? <p className="card text-slate-500">Em breve, novos sistemas por aqui.</p> : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {offers.map((o) => {
              const n = o.niches as unknown as { name: string; icon: string } | null;
              return (
                <div key={o.id} className="marca-aqui card flex flex-col gap-4" style={brandVars(o.primary_color)}>
                  <div className="flex items-center gap-3"><Logo url={o.logo_url} svg={o.logo_svg} name={o.name} size={44} />
                    <div><b className="text-lg">{o.name}</b><p className="text-sm text-slate-500">{n?.icon} {n?.name}</p></div></div>
                  {o.tagline && <p className="text-sm text-slate-300">{o.tagline}</p>}
                  {nicheFor(o.niche_slug).length > 0 && <p className="text-sm text-slate-500">Para {nicheFor(o.niche_slug).join(", ").toLowerCase()}.</p>}
                  <ul className="flex-1 space-y-2 text-sm text-slate-300">
                    {featuresFor(o.niche_slug).slice(0, 5).map((t) => <li key={t} className="flex gap-2"><span className="brand-text">✓</span>{t}</li>)}
                  </ul>
                  <div><p className="text-2xl font-bold">{brl(o.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
                    {o.trial_days ? <p className="text-xs text-slate-500">{o.trial_days} dias grátis para testar</p> : null}</div>
                  <a href={`/v/${o.slug}`} className="btn justify-center">{o.trial_days ? "Começar teste grátis" : "Assinar agora"}</a>
                </div>
              );
            })}
            {apps.map((o) => {
              const n = o.niches as unknown as { name: string; icon: string } | null;
              const prices = (o.client_plans as unknown as { price_cents: number; active: boolean }[]).filter((c) => c.active).map((c) => c.price_cents);
              return (
                <div key={o.id} className="marca-aqui card flex flex-col gap-4" style={brandVars(o.primary_color)}>
                  <div className="flex items-center gap-3"><Logo url={o.logo_url} svg={o.logo_svg} name={o.name} size={44} />
                    <div><b className="text-lg">{o.name}</b><p className="text-sm text-slate-500">{n?.icon} {n?.name}</p></div></div>
                  {o.tagline && <p className="text-sm text-slate-300">{o.tagline}</p>}
                  <p className="text-sm text-slate-500">Um app para você usar no seu dia a dia.</p>
                  <ul className="flex-1 space-y-2 text-sm text-slate-300">
                    {NICHE_SHOW[o.niche_slug]?.points.map((t) => <li key={t} className="flex gap-2"><span className="brand-text">✓</span>{t}</li>)}
                  </ul>
                  {prices.length > 0 && <p className="text-sm text-slate-500">A partir de <b className="block text-2xl text-white">{brl(Math.min(...prices))}<span className="text-sm font-normal text-slate-500">/mês</span></b></p>}
                  <a href={systemUrl(o.slug)} className="btn justify-center">Conhecer o app</a>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {[["1. Escolha o sistema", "Do seu ramo, com tudo que o dia a dia pede."], ["2. Cadastre-se em 1 minuto", "Nome do negócio, e-mail e WhatsApp."], ["3. Receba o acesso na hora", "Usuário e senha no e-mail, e o seu site já no ar."]].map(([t, x]) => (
          <div key={t} className="card"><b>{t}</b><p className="mt-1 text-sm text-slate-500">{x}</p></div>
        ))}
      </section>

      {site.about && (
        <section className="card space-y-2"><h2 className="font-display text-2xl font-bold">Sobre a {site.name}</h2><p className="whitespace-pre-line text-slate-300">{site.about}</p></section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-6 text-sm text-slate-500">
        <span>© {new Date().getFullYear()} {site.name}</span>
        <span className="flex gap-4">
          {site.instagram && <a href={`https://instagram.com/${site.instagram}`} target="_blank" className="hover:underline">@{site.instagram}</a>}
          {site.email && <a href={`mailto:${site.email}`} className="hover:underline">{site.email}</a>}
          {wa && <a href={wa} target="_blank" className="hover:underline">WhatsApp</a>}
        </span>
      </footer>
    </main>
  );
}
