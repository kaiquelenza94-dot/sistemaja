import { foodAccess, loadMenu, type Area } from "@/lib/restaurante-dados";
import Pos from "./Pos";

export default async function PosScreen({ slug, area }: { slug: string; area: Area }) {
  const { s, base, supabase, cfg, money, root } = await foodAccess(slug, area, ["caixa"]);
  const [menu, { data: zones }, { data: reg }] = await Promise.all([
    loadMenu(supabase, s.id, cfg, true), supabase.from("food_zones").select("id, name, fee_cents").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("food_registers").select("id").eq("system_id", s.id).is("closed_at", null).maybeSingle(),
  ]);
  return (
    <div className="space-y-4">
      {!reg && <a href={`${root}/caixa`} className="card block border-amber-400 py-3 text-sm font-medium">O caixa está fechado. Você pode vender, mas abra o turno para conferir o dinheiro no fim do dia. <span className="brand-text font-semibold">Abrir caixa</span></a>}
      <Pos menu={menu} systemId={s.id} mode="pdv" back={`${root}/pdv`} zones={zones ?? []} freeOver={cfg.free_over_cents} canDiscount={money} printBase={`${base}/imprimir`} />
    </div>
  );
}
