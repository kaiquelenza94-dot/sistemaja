import Logo from "@/components/Logo";
import type { Catalog as C } from "@/lib/comercio";
import { createClient } from "@/lib/supabase/server";
import type { System } from "@/lib/tenant";
import { waDigits } from "@/lib/whatsapp";
import Catalog from "./Catalog";

/** Vitrine pública da loja. */
export default async function ShopSite({ s }: { s: System }) {
  const c = (await (await createClient()).rpc("shop_catalog", { p_system: s.id })).data as C | null;
  return <div className="space-y-6"><section className="card flex flex-col items-center gap-3 py-8 text-center"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={80} /><h1 className="font-display text-3xl font-bold">{s.name}</h1><p className="max-w-md text-slate-500">{s.tagline || "Escolha os produtos e faça o pedido pelo WhatsApp."}</p></section>{c ? <Catalog data={c} name={s.name} wa={waDigits(s.whatsapp)} /> : <p className="card text-center text-sm text-slate-500">A vitrine desta loja está desligada no momento. Fale com a gente pelo WhatsApp ou venha até a loja.</p>}</div>;
}
