import { notFound } from "next/navigation";
import { getSystem } from "@/lib/tenant";
import { realtySite } from "@/lib/imobiliaria-dados";
import { isRealty } from "@/lib/imobiliaria";
import ContactForm from "@/components/imobiliaria/ContactForm";

/** Captação: o proprietário deixa o imóvel para avaliação. */
export default async function Anunciar({ params }: PageProps<"/s/[slug]/anunciar">) {
  const s = await getSystem((await params).slug);
  if (!isRealty(s.niche_slug)) notFound();
  const site = await realtySite(s.id);
  if (!site.accept_owners) notFound();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2"><section className="card space-y-4"><h2 className="font-display text-3xl font-bold">Venda ou alugue com a {s.name}</h2><ol className="space-y-4">{[["Conte sobre o imóvel", "Leva um minuto."], ["Receba a avaliação", "Um corretor visita, tira as fotos e sugere o preço."], ["Acompanhe pelo celular", "Na sua área você vê acessos, visitas, contrato e repasses."]].map(([t, d], i) => <li key={t} className="flex gap-3"><span className="brand-grad flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-white">{i + 1}</span><span><b>{t}</b><span className="block text-sm text-slate-500">{d}</span></span></li>)}</ol></section>
      <section className="card"><ContactForm systemId={s.id} goal="vender" owner privacy={site.privacy_text} /></section></div>
  );
}
