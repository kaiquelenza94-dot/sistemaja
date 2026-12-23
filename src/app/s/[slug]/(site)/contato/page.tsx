import { notFound } from "next/navigation";
import { getSystem } from "@/lib/tenant";
import { lawSite } from "@/lib/advocacia-dados";
import { isLaw } from "@/lib/advocacia";
import { todayBR } from "@/lib/format";
import ContactForm from "@/components/advocacia/ContactForm";

/** Primeiro contato com o escritório: cai no CRM como contato novo. */
export default async function Contato({ params }: PageProps<"/s/[slug]/contato">) {
  const s = await getSystem((await params).slug);
  if (!isLaw(s.niche_slug)) notFound();
  const site = await lawSite(s.id);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2"><section className="card space-y-4"><h2 className="font-display text-3xl font-bold">Fale com {s.name}</h2><p className="text-slate-600">Conte o assunto em poucas palavras. A equipe retorna para entender o caso e combinar o atendimento.</p><ul className="space-y-3 text-sm text-slate-600"><li><b className="block text-slate-900">O que ajuda ter em mãos</b>Documento com foto, datas importantes e qualquer papel que você recebeu da Justiça ou da outra parte.</li><li><b className="block text-slate-900">Recebeu uma intimação?</b>Escreva a data em que ela chegou. Prazo na Justiça é curto.</li><li><b className="block text-slate-900">Sigilo</b>A conversa com advogado é protegida por lei. Mesmo assim, deixe os detalhes para o atendimento.</li></ul></section>
      <section className="card"><ContactForm systemId={s.id} areas={site.areas} privacy={site.privacy_text} minDate={todayBR()} /></section></div>
  );
}
