import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveProduct, deleteProduct } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import { canSaveClients } from "@/lib/agenda-regras";
import { isStudio } from "@/lib/estudio";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

function Cap({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className={`block min-w-0 ${t === "Nome" ? "col-span-2 md:col-span-1" : ""}`}><span className="text-xs text-slate-500 md:hidden">{t}</span>{children}</label>;
}

export default async function Produtos({ params }: PageProps<"/s/[slug]/admin/produtos">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const supabase = await createClient();
  const { data: products } = await supabase.from("products").select("*").eq("system_id", s.id).order("name");
  const low = (products ?? []).filter((p) => p.active && p.stock <= p.min_stock);
  const shows = canSaveClients(s.niche_slug);
  return (
    <div className="space-y-6">
      {low.length > 0 && (
        <div className="card border-amber-300 text-sm">
          <b className="text-amber-600">Estoque baixo:</b> {low.map((p) => `${p.name} (${p.stock})`).join(", ")}
        </div>
      )}
      <div className="card space-y-3">
        <h2 className="font-bold">Produtos e estoque</h2>
        <p className="text-sm text-slate-500">{isStudio(s.niche_slug) ? "Água, whey, camiseta, luva…" : "Pomadas, shampoos, bebidas…"} Venda pelo Caixa e o estoque baixa sozinho.{shows && " Produto ativo e com estoque também aparece no seu site, com o preço."}</p>
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 text-xs font-medium text-slate-500 md:grid">
          <span>Nome</span><span>Preço</span><span>Custo</span><span>Estoque</span><span>Mínimo</span><span>Status</span><span /><span />
        </div>
        {products?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 md:border-0 md:pt-0">
            <form action={saveProduct} className="grid basis-full grid-cols-2 items-end gap-2 md:flex-1 md:basis-0 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto]">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <Cap t="Nome"><input name="name" defaultValue={p.name} className="input" required /></Cap>
              <Cap t="Preço (R$)"><input name="price" defaultValue={money(p.price_cents)} className="input" aria-label="Preço" /></Cap>
              <Cap t="Custo (R$)"><input name="cost" defaultValue={money(p.cost_cents)} className="input" aria-label="Custo" /></Cap>
              <Cap t="Quantas tem"><input name="stock" type="number" defaultValue={p.stock} className={`input ${p.stock <= p.min_stock ? "border-amber-400" : ""}`} aria-label="Estoque" /></Cap>
              <Cap t="Avisar quando tiver"><input name="min_stock" type="number" min={0} defaultValue={p.min_stock} className="input" aria-label="Estoque mínimo" /></Cap>
              <Cap t="Status"><select name="active" defaultValue={p.active ? "on" : "off"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></Cap>
              <button className="btn-outline">Salvar</button>
            </form>
            <form action={deleteProduct}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} /><ConfirmButton message={`Remover ${p.name}?`}>Remover</ConfirmButton></form>
          </div>
        ))}
        <form action={saveProduct} className="grid grid-cols-2 items-end gap-2 border-t border-slate-100 pt-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
          <input type="hidden" name="system_id" value={s.id} />
          <Cap t="Nome"><input name="name" placeholder="Novo produto" className="input" required /></Cap>
          <Cap t="Preço (R$)"><input name="price" placeholder="Preço" className="input" /></Cap>
          <Cap t="Custo (R$)"><input name="cost" placeholder="Custo" className="input" /></Cap>
          <Cap t="Quantas tem"><input name="stock" type="number" placeholder="Estoque" className="input" /></Cap>
          <Cap t="Avisar quando tiver"><input name="min_stock" type="number" min={0} placeholder="Mínimo" className="input" /></Cap>
          <button className="btn">Adicionar</button>
        </form>
      </div>
    </div>
  );
}
