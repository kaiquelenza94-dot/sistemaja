import { brl } from "@/lib/format";
import { period } from "@/lib/period";
import { currentPro } from "@/lib/pro";

export default async function Ganhos({ params, searchParams }: PageProps<"/s/[slug]/pro/ganhos">) {
  const { slug } = await params;
  const { de, ate, startIso, endIso, today } = period(await searchParams);
  const { s, supabase, pro } = await currentPro(slug);
  if (!pro) return null;
  const { data: appts } = await supabase.from("appointments").select("status, paid_cents, rating, services(price_cents)")
    .eq("system_id", s.id).eq("professional_id", pro.id).gte("starts_at", startIso).lt("starts_at", endIso).in("status", ["done", "no_show"]);
  const done = (appts ?? []).filter((a) => a.status === "done");
  const billed = done.reduce((t, a) => t + (a.paid_cents ?? (a.services as unknown as { price_cents: number } | null)?.price_cents ?? 0), 0);
  const rated = done.filter((a) => a.rating);
  const cards: [string, string][] = [
    ["Atendimentos", String(done.length)], ["Faturado", brl(billed)],
    [`Comissão (${Number(pro.commission_pct)}%)`, brl(Math.round(billed * Number(pro.commission_pct) / 100))],
    ["Nota média", rated.length ? `★ ${(rated.reduce((t, a) => t + (a.rating ?? 0), 0) / rated.length).toFixed(1)}` : "—"],
  ];
  return (
    <div className="space-y-5">
      <form className="card flex flex-wrap items-end gap-2 py-3">
        <div><label className="label">De</label><input type="date" name="de" defaultValue={de} className="input" /></div>
        <div><label className="label">Até</label><input type="date" name="ate" defaultValue={ate} className="input" /></div>
        <button className="btn-outline">Filtrar</button>
        <a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a>
      </form>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map(([l, v]) => <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-3xl font-bold">{v}</p></div>)}
      </div>
      <p className="text-xs text-slate-400">Faltas no período: {(appts ?? []).length - done.length}</p>
    </div>
  );
}
