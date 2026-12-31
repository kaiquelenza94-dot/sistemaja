import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

/** Promoções que o estabelecimento marcou como "mostrar no site". */
export default async function PromoStrip({ systemId, base, to = "/agendar" }: { systemId: string; base: string; to?: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("id, title, discount_pct, coupon, ends_on")
    .eq("system_id", systemId).eq("show_on_site", true).eq("active", true).order("created_at", { ascending: false }).limit(2);
  if (!data?.length) return null;
  return (
    <div className="space-y-2">
      {data.map((c) => (
        <Link key={c.id} href={`${base}${to}`} style={{ borderColor: "var(--brand)" }} className="card flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span>🎁 <b>{c.title}</b>{c.discount_pct ? ` · ${c.discount_pct}% de desconto` : ""}{c.coupon ? ` com o cupom ${c.coupon}` : ""}{c.ends_on ? ` · até ${c.ends_on.slice(8, 10)}/${c.ends_on.slice(5, 7)}` : ""}</span>
          <span className="brand-text font-semibold">{to === "/agendar" ? "Agendar" : "Quero aproveitar"} →</span>
        </Link>
      ))}
    </div>
  );
}
