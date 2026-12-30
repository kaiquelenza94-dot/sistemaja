"use client";
import { useActionState, useState } from "react";
import { saveProduct, type ProdState } from "@/lib/actions/venda";
import { nicheFor, nicheForLead } from "@/lib/vendas";
import ColorFields from "@/components/ColorFields";
import { textOn } from "@/lib/cores";

type Niche = { slug: string; name: string; suggested_price_cents: number | null };
type P = { id: string; name: string; price_cents: number; trial_days: number; primary_color: string; menu_color?: string | null; bg_color?: string | null; tagline: string | null; logo_url: string | null };
const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Cria ou edita um sistema à venda: nome, preço ao cliente e dias de teste grátis. */
export default function ProductForm({ niches, product, suggested }: { niches?: Niche[]; product?: P; suggested?: number | null }) {
  const [state, act, pending] = useActionState<ProdState, FormData>(saveProduct, {});
  const [niche, setNiche] = useState(niches?.[0]?.slug ?? "");
  const [color, setColor] = useState(product?.primary_color ?? "#c9952e");
  const [preview, setPreview] = useState<string | null>(product?.logo_url ?? null);
  const sug = product ? suggested : niches?.find((n) => n.slug === niche)?.suggested_price_cents;
  return (
    <form action={act} className="space-y-3">
      {product && <input type="hidden" name="id" value={product.id} />}
      {!product && niches && (
        <div><label className="label">Nicho</label>
          <select name="niche" className="input" value={niche} onChange={(e) => setNiche(e.target.value)}>
            {niches.map((n) => <option key={n.slug} value={n.slug}>{n.name}</option>)}
          </select>
          {nicheFor(niche).length > 0 && <p className="mt-1 text-xs text-slate-400">{nicheForLead(niche)} {nicheFor(niche).join(", ").toLowerCase()}.</p>}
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
      </div>
      <details className="rounded-2xl border border-slate-200 p-3" open={!product}><summary className="cursor-pointer text-sm font-semibold">Cores do sistema</summary>
        <p className="mb-3 mt-1 text-xs text-slate-500">Cada cliente novo recebe o sistema nestas cores. Quem já comprou continua com as dele.</p>
        <ColorFields colors={{ primary_color: color, menu_color: product?.menu_color, bg_color: product?.bg_color }} name={product?.name ?? "Seu sistema"} onPrimary={setColor} /></details>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200" style={{ background: color }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="Logo" className="h-full w-full object-contain" /> : <span className="text-xs font-bold" style={{ color: textOn(color) }}>LOGO</span>}
        </div>
        <label className="btn-outline cursor-pointer">
          {preview ? "Trocar logo" : "Enviar logo"}
          <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }} />
        </label>
        <span className="text-xs text-slate-400">PNG, JPG ou WEBP até 2 MB</span>
      </div>
      {sug ? <p className="text-xs text-slate-400">Preço sugerido de mercado: R$ {money(sug)}/mês.</p> : null}
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-400">{state.ok}</p>}
      <button className="btn" disabled={pending}>{pending ? "Salvando..." : product ? "Salvar" : "Criar sistema"}</button>
    </form>
  );
}
