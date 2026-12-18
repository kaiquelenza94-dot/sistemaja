"use client";
import { useActionState, useState } from "react";
import { saveProduct, type ProdState } from "@/lib/actions/venda";

type Niche = { slug: string; name: string; suggested_price_cents: number | null };
type P = { id: string; name: string; price_cents: number; trial_days: number; primary_color: string; tagline: string | null };
const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Cria ou edita um sistema à venda: nome, preço ao cliente e dias de teste grátis. */
export default function ProductForm({ niches, product, suggested }: { niches?: Niche[]; product?: P; suggested?: number | null }) {
  const [state, act, pending] = useActionState<ProdState, FormData>(saveProduct, {});
  const [niche, setNiche] = useState(niches?.[0]?.slug ?? "");
  const sug = product ? suggested : niches?.find((n) => n.slug === niche)?.suggested_price_cents;
  return (
    <form action={act} className="space-y-3">
      {product && <input type="hidden" name="id" value={product.id} />}
      {!product && niches && (
        <div><label className="label">Nicho</label>
          <select name="niche" className="input" value={niche} onChange={(e) => setNiche(e.target.value)}>
            {niches.map((n) => <option key={n.slug} value={n.slug}>{n.name}</option>)}
          </select>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Nome do sistema</label><input name="name" required defaultValue={product?.name} className="input" placeholder="Ex.: BarberPro" /></div>
        {!product && <div><label className="label">Endereço do link</label><input name="slug" className="input" placeholder="barberpro" /></div>}
        <div><label className="label">Preço ao cliente (R$/mês)</label><input name="price" required defaultValue={product ? money(product.price_cents) : sug ? money(sug) : ""} className="input" inputMode="decimal" /></div>
        <div><label className="label">Teste grátis</label>
          <select name="trial_days" defaultValue={String(product?.trial_days ?? 15)} className="input">
            {[0, 7, 10, 15, 30].map((d) => <option key={d} value={d}>{d ? `${d} dias` : "Sem teste"}</option>)}
          </select>
        </div>
        <div><label className="label">Cor</label><input name="color" type="color" defaultValue={product?.primary_color ?? "#d4a24c"} className="input h-11 p-1" /></div>
      </div>
      {sug ? <p className="text-xs text-slate-400">Preço sugerido de mercado: R$ {money(sug)}/mês.</p> : null}
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-400">{state.ok}</p>}
      <button className="btn" disabled={pending}>{pending ? "Salvando..." : product ? "Salvar" : "Criar sistema"}</button>
    </form>
  );
}
