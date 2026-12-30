import { brandVars } from "@/lib/cores";
import { notFound, redirect } from "next/navigation";
import { CONSUMER_NICHES } from "@/lib/plataforma";
import { systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import Logo from "@/components/Logo";
import { isFood } from "@/lib/restaurante";
import SignupForm from "./SignupForm";
import { exampleName, featuresFor, nicheFor, nicheForLead } from "@/lib/vendas";


/** Página de venda que o assinante manda pelo link (ex.: /v/barberpro). */
export default async function SalePage({ params }: PageProps<"/v/[slug]">) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from("offers").select("slug,name,tagline,logo_url,logo_svg,primary_color,price_cents,trial_days,active, niche_slug, niches(name,engine)").eq("slug", slug).maybeSingle();
  if (!p) {
    // Treino e nutrição: a página do próprio app é a página de venda
    const { data: app } = await supabase.from("systems").select("slug").eq("slug", slug).in("niche_slug", CONSUMER_NICHES).is("offer_id", null).maybeSingle();
    if (app) redirect(systemUrl(app.slug));
  }
  if (!p?.active) notFound();
  const paraQuem = nicheFor(p.niche_slug);
  const niche = p.niches as unknown as { name: string; engine: string } | null;
  return (
    <main className="marca-aqui flex flex-1 items-center justify-center p-4 sm:p-8" style={brandVars(p.primary_color)}>
      <div className="vitrine-hero grid w-full max-w-5xl items-center gap-10 rounded-[2rem] p-6 sm:p-12 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="flex items-center gap-3"><Logo url={p.logo_url} svg={p.logo_svg} name={p.name} size={40} /><b className="font-display text-xl">{p.name}</b></div>
          <h1 className="font-display text-gradient mt-6 text-4xl font-bold leading-tight sm:text-5xl">{p.tagline || `O sistema completo do seu negócio de ${niche?.name?.toLowerCase() ?? "atendimento"}.`}</h1>
          <p className="mt-4 text-slate-300">{p.trial_days ? `${p.trial_days} dias grátis. ` : ""}Depois, {brl(p.price_cents)} por mês. Cancele quando quiser.</p>
          {paraQuem.length > 0 && (
            <div className="mt-6"><p className="text-sm font-semibold text-slate-200">{nicheForLead(p.niche_slug)}</p>
              <ul className="mt-2 flex flex-wrap gap-2">{paraQuem.map((t) => <li key={t} className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300">{t}</li>)}</ul></div>
          )}
          <div className="mt-6 rounded-2xl border border-[var(--brand-d)] p-4"><p className="font-semibold text-slate-100">Coloque o seu nome e a sua logo e use como se fosse seu</p><p className="mt-1 text-sm text-slate-300">Seus clientes veem a sua marca no site, no link da bio do Instagram e no atalho do celular. Você também escolhe as cores.</p></div>
          <ul className="mt-6 space-y-3 text-slate-300">
            {featuresFor(p.niche_slug).map((t) => <li key={t} className="flex items-center gap-3"><span className="brand-grad flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs text-white">✓</span>{t}</li>)}
          </ul>
        </div>
        <SignupForm product={p.slug} trialDays={p.trial_days} food={isFood(p.niche_slug)} label={`Ex.: ${exampleName(p.niche_slug, niche?.name)}`} />
      </div>
    </main>
  );
}
