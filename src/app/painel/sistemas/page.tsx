import { loadSubscriber, saleUrl, isPaying, clientStatus } from "@/lib/assinante";
import { toggleProduct } from "@/lib/actions/venda";
import { brl } from "@/lib/format";
import CopyButton from "@/components/CopyButton";
import ProductForm from "./ProductForm";

/** Sistemas que o assinante vende, cada um com seu link de venda, preço e teste grátis. */
export default async function SistemasPage() {
  const { supabase, products, clients, limits } = await loadSubscriber();
  const { data: niches } = await supabase.from("niches").select("slug,name,suggested_price_cents").eq("active", true).order("sort");
  const canCreate = limits.used_systems < limits.max_systems;
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">Você usa {limits.used_systems} de {limits.max_systems} sistemas do seu plano. Cada sistema tem um link: quem se cadastra por ele paga (ou começa o teste) e recebe usuário e senha na hora.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {products.map((p) => {
          const l = clients.filter((c) => c.product_id === p.id && clientStatus(c) !== "canceled");
          return (
            <div key={p.id} className="card space-y-4" style={{ ["--brand" as string]: p.primary_color }}>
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
              <details><summary className="cursor-pointer text-sm font-semibold brand-text">Editar preço e teste grátis</summary>
                <div className="mt-3"><ProductForm product={p} suggested={p.niches?.suggested_price_cents} /></div></details>
            </div>
          );
        })}
      </div>
      <div className="card">
        <h3 className="mb-3 font-bold">Criar sistema</h3>
        {canCreate ? <ProductForm niches={niches ?? []} /> : <p className="text-sm text-slate-500">Seu plano chegou no limite de sistemas. <a href="/painel/plano" className="brand-text underline">Veja os planos</a>.</p>}
      </div>
    </div>
  );
}
