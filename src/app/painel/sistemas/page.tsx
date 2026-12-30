import { brandVars } from "@/lib/cores";
import { loadSubscriber, saleUrl, isPaying, clientStatus } from "@/lib/assinante";
import { toggleProduct } from "@/lib/actions/venda";
import { brl } from "@/lib/format";
import CopyButton from "@/components/CopyButton";
import ProductForm from "./ProductForm";
import { CONSUMER_NICHES, isConsumerApp } from "@/lib/plataforma";
import { systemUrl } from "@/lib/tenant";

/** Sistemas que o assinante vende, cada um com seu link de venda, preço e teste grátis. */
export default async function SistemasPage() {
  const { supabase, user, products, clients, limits } = await loadSubscriber();
  const { data: niches } = await supabase.from("niches").select("slug,name,suggested_price_cents").eq("active", true).order("sort");
  const { data: apps } = await supabase.from("systems").select("id,slug,name,primary_color,niches(name)").eq("owner_id", user.id).is("offer_id", null).in("niche_slug", CONSUMER_NICHES).order("created_at");
  const canCreate = limits.used_systems < limits.max_systems;
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">Você usa {limits.used_systems} de {limits.max_systems} sistemas do seu plano. Cada sistema tem um link: quem se cadastra por ele paga (ou começa o teste) e recebe usuário e senha na hora.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {products.map((p) => {
          const l = clients.filter((c) => c.offer_id === p.id && clientStatus(c) !== "canceled");
          return (
            <div key={p.id} className="marca-aqui card space-y-4" style={brandVars(p.primary_color)}>
              <div className="flex items-start justify-between gap-3">
                <div><span className="badge brand-soft brand-text">{p.niches?.name}</span><h3 className="mt-2 text-xl font-bold">{p.name}</h3>
                  <p className="text-sm text-slate-500">{l.length} clientes · {brl(l.filter(isPaying).reduce((t, c) => t + (c.client_price_cents ?? 0), 0))}/mês</p></div>
                <form action={toggleProduct}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={p.active ? "0" : "1"} />
                  <button className="btn-outline px-3 py-1.5 text-xs">{p.active ? "Pausar vendas" : "Reabrir vendas"}</button></form>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm">
                <span className="flex-1 truncate text-slate-600">{saleUrl(p.slug).replace(/^https?:\/\//, "")}</span>
                <CopyButton text={saleUrl(p.slug)} label="Copiar link" className="btn px-3 py-1.5 text-xs" />
                <a href={`/v/${p.slug}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Ver página</a>
              </div>
              <details><summary className="cursor-pointer text-sm font-semibold brand-text">Editar preço, cores e teste grátis</summary>
                <div className="mt-3"><ProductForm product={p} suggested={p.niches?.suggested_price_cents} /></div></details>
            </div>
          );
        })}
        {(apps ?? []).map((a) => (
          <div key={a.id} className="marca-aqui card space-y-4" style={brandVars(a.primary_color)}>
            <div><span className="badge brand-soft brand-text">{(a.niches as unknown as { name: string } | null)?.name}</span><h3 className="mt-2 text-xl font-bold">{a.name}</h3>
              <p className="text-sm text-slate-500">App para o cliente final. O link abaixo é a página de venda: quem se cadastra já entra usando.</p></div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm">
              <span className="flex-1 truncate text-slate-600">{systemUrl(a.slug).replace(/^https?:\/\//, "")}</span>
              <CopyButton text={systemUrl(a.slug)} label="Copiar link" className="btn px-3 py-1.5 text-xs" />
              <a href={`${systemUrl(a.slug)}/admin`} className="btn-outline px-3 py-1.5 text-xs">Clientes e preços</a>
            </div>
          </div>
        ))}
      </div>
      {canCreate && (
        <div className="card">
          <h3 className="font-bold">Apps para o cliente final</h3>
          <p className="mt-1 text-sm text-slate-500">Você cria um app com a sua marca e vende para quantas pessoas quiser. Cada uma usa para si.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(niches ?? []).filter((n) => isConsumerApp(n.slug)).map((n) => <a key={n.slug} href={`/painel/novo?nicho=${n.slug}`} className="btn-outline">Criar app: {n.name}</a>)}
          </div>
        </div>
      )}
      <div className="card">
        <h3 className="mb-3 font-bold">Criar sistema para empresas</h3>
        {canCreate ? <ProductForm niches={(niches ?? []).filter((n) => !isConsumerApp(n.slug))} /> : <p className="text-sm text-slate-500">Seu plano chegou no limite de sistemas. <a href="/painel/plano" className="brand-text underline">Veja os planos</a>.</p>}
      </div>
    </div>
  );
}
