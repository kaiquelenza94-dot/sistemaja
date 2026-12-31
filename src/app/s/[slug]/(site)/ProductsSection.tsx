import { brl } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";

/** Produtos à venda, só para mostrar: o cliente leva no dia do atendimento. Custo e quantidade em estoque nunca saem daqui. */
export default async function ProductsSection({ systemId, name, whatsapp }: { systemId: string; name: string; whatsapp: string | null }) {
  const { data } = await createAdminClient().from("products").select("id, name, price_cents").eq("system_id", systemId).eq("active", true).gt("stock", 0).order("name").limit(24);
  if (!data?.length) return null;
  return (
    <section id="produtos" className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] brand-text">Produtos</p>
        <h2 className="font-display mt-1 text-3xl font-bold text-slate-900">Leve para casa</h2>
        <p className="mt-1 text-slate-500">À venda aqui. Compre no dia do seu horário.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.map((p) => {
          const wa = waLink(whatsapp, `Olá! Vi no site da ${name} o produto ${p.name}. Pode separar um para mim?`);
          return (
            <div key={p.id} className="card flex items-center gap-4 p-4">
              <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{p.name}</p>{p.price_cents > 0 && <p className="font-bold brand-text">{brl(p.price_cents)}</p>}</div>
              {wa && <a href={wa} target="_blank" rel="noopener" className="btn-outline shrink-0 px-3 py-1.5 text-sm">Pedir</a>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
