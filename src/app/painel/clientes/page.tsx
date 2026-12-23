import Link from "next/link";
import { loadSubscriber, clientStatus, isPaying, CLIENT_STATUS } from "@/lib/assinante";
import { nicheKey } from "@/lib/estetica";
import { brl } from "@/lib/format";
import ClientsTable from "@/components/painel/ClientsTable";

/** Clientes por nicho: escolhe o nicho (ou um sistema) e vê todos os clientes dele. */
export default async function ClientesPage({ searchParams }: PageProps<"/painel/clientes">) {
  const sp = await searchParams;
  const { products, clients } = await loadSubscriber();
  const nicho = typeof sp.nicho === "string" ? nicheKey(sp.nicho) : "";
  const sistema = typeof sp.sistema === "string" ? sp.sistema : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const q = typeof sp.q === "string" ? sp.q.toLowerCase() : "";

  const niches = [...new Map(products.map((p) => [nicheKey(p.niche_slug), p.niches?.name ?? p.niche_slug])).entries()];
  const inScope = clients.filter((c) => {
    const p = products.find((x) => x.id === c.offer_id);
    return (!nicho || (p && nicheKey(p.niche_slug)) === nicho) && (!sistema || c.offer_id === sistema);
  });
  const shown = inScope.filter((c) => (!status || clientStatus(c) === status) && (!q || c.name.toLowerCase().includes(q)));
  const link = (p: Record<string, string>) => {
    const u = new URLSearchParams({ ...(nicho && { nicho }), ...(sistema && { sistema }), ...(status && { status }), ...p });
    [...u.entries()].forEach(([k, v]) => { if (!v) u.delete(k); });
    return `/painel/clientes${u.size ? `?${u}` : ""}`;
  };
  const chip = (on: boolean) => `rounded-full border px-4 py-2 text-sm ${on ? "brand-soft border-[var(--brand-d,var(--brand))] font-semibold" : "border-slate-200"}`;

  return (
    <div className="space-y-6">
      {sp.erro === "cancelar" && <div className="card border-red-200 bg-red-50 text-sm text-red-700">Não consegui encerrar a cobrança desse cliente no Asaas, então ele não foi cancelado. Tente de novo em instantes.</div>}
      <div className="card space-y-3">
        <p className="text-sm font-medium text-slate-600">Escolha o nicho</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/painel/clientes" className={chip(!nicho && !sistema)}>Todos · {clients.length}</Link>
          {niches.map(([slug, name]) => (
            <Link key={slug} href={`/painel/clientes?nicho=${slug}`} className={chip(nicho === slug)}>
              {name} · {clients.filter((c) => products.some((p) => p.id === c.offer_id && nicheKey(p.niche_slug) === slug)).length}
            </Link>
          ))}
        </div>
        {products.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {products.filter((p) => !nicho || nicheKey(p.niche_slug) === nicho).map((p) => (
              <Link key={p.id} href={`/painel/clientes?sistema=${p.id}`} className={chip(sistema === p.id)}>{p.name}</Link>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {[["", "Todos"], ["active", "Ativos"], ["trial", "Em teste"], ["expired", "Expirados"], ["overdue", "Atrasados"], ["canceled", "Cancelados"]].map(([k, l]) => (
            <Link key={k} href={link({ status: k })} className={chip(status === k)}>{l}</Link>
          ))}
          <form action="/painel/clientes" className="ml-auto flex gap-2">
            {nicho && <input type="hidden" name="nicho" value={nicho} />}{sistema && <input type="hidden" name="sistema" value={sistema} />}
            <input name="q" defaultValue={q} placeholder="Buscar pelo nome" className="input w-56" />
          </form>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[["Clientes", inScope.filter((c) => clientStatus(c) !== "canceled").length], ["Pagando", inScope.filter(isPaying).length], ["Em teste", inScope.filter((c) => clientStatus(c) === "trial").length], ["Receita / mês", brl(inScope.filter(isPaying).reduce((t, c) => t + (c.client_price_cents ?? 0), 0))]].map(([l, v]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="text-2xl font-bold text-slate-900">{v}</p></div>
        ))}
      </div>
      <ClientsTable title={`${shown.length} ${shown.length === 1 ? "cliente" : "clientes"}${status ? ` · ${CLIENT_STATUS[status]?.[0]}` : ""}`} clients={shown} products={products}
        action={<Link href="/painel/clientes/novo" className="btn px-3 py-1.5 text-xs">+ Cadastrar cliente</Link>} />
    </div>
  );
}
