import { loadSubscriber, saleUrl } from "@/lib/assinante";
import { lojaUrl } from "@/lib/loja";
import { slugify } from "@/lib/format";
import CopyButton from "@/components/CopyButton";
import SiteForm from "./SiteForm";

/** Site do assinante: uma vitrine com todos os sistemas que ele vende. */
export default async function MeuSite() {
  const { supabase, user, products } = await loadSubscriber();
  const { data: site } = await supabase.from("subscriber_sites").select("*").eq("user_id", user!.id).maybeSingle();
  const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", user!.id).maybeSingle();
  const url = site ? lojaUrl(site.slug) : null;
  const active = products.filter((p) => p.active);
  return (
    <div className="space-y-6">
      <div className="card space-y-2">
        <h2 className="font-bold">Seu site de vendas</h2>
        <p className="text-sm text-slate-500">Uma página com a sua marca que mostra todos os sistemas que você vende ({active.length} no ar). Cada sistema leva para a página de venda dele, onde o cliente se cadastra e recebe o acesso. Use no Instagram, no Google e nos anúncios.</p>
        {url && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm">
            <span className="flex-1 truncate text-slate-600">{url.replace(/^https?:\/\//, "")}</span>
            <CopyButton text={url} label="Copiar link" className="btn px-3 py-1.5 text-xs" />
            <a href={`/loja/${site!.slug}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Ver site</a>
          </div>
        )}
      </div>
      <SiteForm site={site} suggestion={slugify(prof?.full_name || user!.email?.split("@")[0] || "minha-empresa")} />
      <div className="card space-y-2">
        <h2 className="font-bold">Páginas de venda de cada sistema</h2>
        {active.length === 0 && <p className="text-sm text-slate-500">Crie um sistema em “Meus sistemas e links” para ele aparecer no site.</p>}
        {active.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-sm">
            <span className="flex-1">{p.name} <span className="text-slate-400">· {p.niches?.name}</span></span>
            <CopyButton text={saleUrl(p.slug)} label="Copiar link" className="btn-outline px-3 py-1 text-xs" />
          </div>
        ))}
      </div>
    </div>
  );
}
