import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Receipt from "@/components/comercio/Receipt";
import { isShop, type Receipt as R } from "@/lib/comercio";
import { createClient } from "@/lib/supabase/server";
import { getSystem } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Comprovante", robots: { index: false, follow: false } };
/** Comprovante que o cliente abre pelo link do WhatsApp, sem conta. */
export default async function Comprovante({ params }: PageProps<"/s/[slug]/comprovante/[token]">) {
  const { slug, token } = await params, s = await getSystem(slug);
  if (!isShop(s.niche_slug) || !/^[0-9a-f-]{36}$/.test(token)) notFound();
  const r = (await (await createClient()).rpc("shop_receipt", { p_token: token })).data as R | null;
  if (!r || r.system_id !== s.id) notFound();
  const wa = waLink(s.whatsapp ?? r.phone, `Olá! Tenho uma dúvida sobre a venda ${r.number}.`);
  return <div className="mx-auto max-w-sm space-y-4"><div className="card"><Receipt r={r} name={s.name} /></div>{wa && <a href={wa} target="_blank" rel="noopener" className="btn-outline w-full justify-center">Falar com a loja</a>}</div>;
}
