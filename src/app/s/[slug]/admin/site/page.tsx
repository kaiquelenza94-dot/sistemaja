import LawSite from "@/components/advocacia/Site";
import { isLaw } from "@/lib/advocacia";
import Link from "next/link";
import { loadProperties, realtyAccess, realtySettings } from "@/lib/imobiliaria-dados";
import { saveSite } from "@/lib/actions/imobiliaria";
import { getSystem, systemUrl } from "@/lib/tenant";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Check } from "@/components/imobiliaria/bits";
import { OnePhoto } from "@/components/imobiliaria/PhotoUpload";

/** Personalização do site imobiliário: capa, textos e o que aparece. */
export default async function MeuSite({ params, searchParams }: PageProps<"/s/[slug]/admin/site">) {
  if (isLaw((await getSystem((await params).slug)).niche_slug)) return <LawSite {...(await params)} sp={await searchParams} />;
  const { s, a, base, supabase } = await realtyAccess((await params).slug, []), [st, props] = await Promise.all([realtySettings(supabase, s.id), loadProperties(supabase, s.id)]), url = systemUrl(s.slug), on = props.filter((p) => p.published && p.status === "disponivel");
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <Kpis items={[["Imóveis no ar", String(on.length), "disponíveis e publicados"], ["Em destaque", String(on.filter((p) => p.featured).length), "aparecem primeiro"], ["Sem foto", String(on.filter((p) => !p.photos.length).length), "imóvel sem foto quase não recebe contato"], ["Acessos", String(props.reduce((t, p) => t + p.views, 0)), "nas páginas dos imóveis"]]} />
      <div className="card flex flex-wrap items-center gap-3"><div className="min-w-52 flex-1"><h2 className="font-bold">Seu site</h2><p className="truncate text-sm text-slate-500">{url}</p></div><CopyButton text={url} label="Copiar link" /><a href={base || "/"} target="_blank" className="btn">Abrir site</a></div>
      <form action={saveSite} className="card grid gap-4 sm:grid-cols-2"><Hidden v={{ system_id: s.id, back: `${a}/site` }} /><h2 className="font-bold sm:col-span-2">Página inicial</h2><div className="sm:col-span-2"><span className="label">Foto de capa</span><OnePhoto systemId={s.id} name="cover_url" value={st.cover_url} /></div>
        <Field label="Título grande"><input name="site_title" maxLength={90} defaultValue={st.site_title ?? ""} placeholder={s.tagline ?? "O imóvel certo para o seu momento."} className="input" /></Field><Field label="CRECI da imobiliária"><input name="creci" defaultValue={st.creci ?? ""} placeholder="CRECI 00000-J SP" className="input" /></Field><Field label="Sobre a imobiliária" className="sm:col-span-2"><textarea name="about" rows={4} maxLength={2000} defaultValue={st.about ?? ""} className="input" /></Field>
        <div className="space-y-2"><Check name="show_team" label="Mostrar os corretores" on={st.show_team} /><Check name="show_chat" label="Atendente automático no site" on={st.show_chat} /><Check name="accept_owners" label="Página para o proprietário anunciar" on={st.accept_owners} /><Check name="show_simulator" label="Simulador de financiamento" on={st.show_simulator} /></div><Field label="Juros da simulação (% ao ano)"><input name="finance_rate_pct" defaultValue={String(st.finance_rate_pct)} className="input" /><span className="mt-1 block text-xs text-slate-500">Consulte a taxa atual do banco. O site avisa que é só uma estimativa.</span></Field>
        <Field label="Aviso de privacidade (LGPD)" className="sm:col-span-2"><textarea name="privacy_text" rows={3} defaultValue={st.privacy_text} className="input" /></Field><div className="sm:col-span-2"><button className="btn">Salvar site</button></div></form>
      <p className="card text-sm text-slate-500">Nome, logo e cor ficam em <Link href={`${a}/configuracoes`} className="font-semibold brand-text">Configurações</Link>. Para mudar o que cada imóvel mostra, abra o imóvel em <Link href={`${a}/imoveis`} className="font-semibold brand-text">Imóveis</Link>.</p>
    </div>
  );
}
