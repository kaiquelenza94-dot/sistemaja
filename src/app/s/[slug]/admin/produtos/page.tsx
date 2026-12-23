import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveProduct, deleteProduct } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import { isStudio } from "@/lib/estudio";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Produtos({ params }: PageProps<"/s/[slug]/admin/produtos">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const supabase = await createClient();
  const { data: products } = await supabase.from("products").select("*").eq("system_id", s.id).order("name");
  const low = (products ?? []).filter((p) => p.active && p.stock <= p.min_stock);
  return (
    <div className="space-y-6">
      {low.length > 0 && (
        <div className="card border-amber-300 text-sm">
          <b className="text-amber-600">Estoque baixo:</b> {low.map((p) => `${p.name} (${p.stock})`).join(", ")}
        </div>
      )}
      <div className="card space-y-3">
        <h2 className="font-bold">Produtos e estoque</h2>
        <p className="text-sm text-slate-500">{isStudio(s.niche_slug) ? "Água, whey, camiseta, luva…" : "Pomadas, shampoos, bebidas…"} Venda pelo Caixa e o estoque baixa sozinho.</p>
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 text-xs font-medium text-slate-500 md:grid">
          <span>Nome</span><span>Preço</span><span>Custo</span><span>Estoque</span><span>Mínimo</span><span>Status</span><span /><span />
        </div>
        {products?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2">
            <form action={saveProduct} className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto]">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <input name="name" defaultValue={p.name} className="input" required />
              <input name="price" defaultValue={money(p.price_cents)} className="input" aria-label="Preço" />
              <input name="cost" defaultValue={money(p.cost_cents)} className="input" aria-label="Custo" />
              <input name="stock" type="number" defaultValue={p.stock} className={`input ${p.stock <= p.min_stock ? "border-amber-400" : ""}`} aria-label="Estoque" />
              <input name="min_stock" type="number" min={0} defaultValue={p.min_stock} className="input" aria-label="Estoque mínimo" />
              <select name="active" defaultValue={p.active ? "on" : "off"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select>
              <button className="btn-outline">Salvar</button>
            </form>
            <form action={deleteProduct}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} /><ConfirmButton message={`Remover ${p.name}?`}>Remover</ConfirmButton></form>
          </div>
        ))}
        <form action={saveProduct} className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
          <input type="hidden" name="system_id" value={s.id} />
          <input name="name" placeholder="Novo produto" className="input" required />
          <input name="price" placeholder="Preço" className="input" />
          <input name="cost" placeholder="Custo" className="input" />
          <input name="stock" type="number" placeholder="Estoque" className="input" />
          <input name="min_stock" type="number" min={0} placeholder="Mínimo" className="input" />
          <button className="btn">Adicionar</button>
        </form>
      </div>
    </div>
  );
}
