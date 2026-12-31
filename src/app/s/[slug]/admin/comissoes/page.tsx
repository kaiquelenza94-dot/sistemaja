import { lawGate } from "@/lib/advocacia-dados";
import { isRealty } from "@/lib/imobiliaria";
import RealtyCommissions from "@/components/imobiliaria/Commissions";
import { redirect } from "next/navigation";
import { clinicGate } from "@/lib/clinica-dados";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { loadTeacherPay } from "@/lib/estudio-dados";
import { period } from "@/lib/period";

export default async function Comissoes({ params, searchParams }: PageProps<"/s/[slug]/admin/comissoes">) {
  const s = await getSystem((await params).slug);
  await lawGate(s);
  if (isRealty(s.niche_slug)) return <RealtyCommissions slug={s.slug} sp={await searchParams} />;
  await clinicGate(s, ["financeiro"]);
  const sp = await searchParams;
  const { de, ate, startIso, endIso, today } = period(sp);
  if (isFood(s.niche_slug)) redirect(`${await tenantBase(s.slug)}/admin/equipe`);
  const supabase = await createClient();
  const [{ data: pros }, { data: appts }, { data: sales }] = await Promise.all([
    supabase.from("professionals").select("*").eq("system_id", s.id).order("name"),
    supabase.from("appointments").select("professional_id, status, paid_cents, rating, services(price_cents)").eq("system_id", s.id)
      .gte("starts_at", startIso).lt("starts_at", endIso).in("status", ["done", "no_show"]),
    supabase.from("cash_entries").select("professional_id, amount_cents").eq("system_id", s.id).eq("kind", "in")
      .not("product_id", "is", null).gte("occurred_on", de).lte("occurred_on", ate),
  ]);
  const studio = isStudio(s.niche_slug), clinic = isClinic(s.niche_slug);
  const pay = studio ? await loadTeacherPay(supabase, s.id, de, ate) : null;
  const rows = (pros ?? []).map((p) => {
    const mine = (appts ?? []).filter((a) => a.professional_id === p.id);
    const done = mine.filter((a) => a.status === "done");
    const billed = done.reduce((t, a) => t + (a.paid_cents ?? (a.services as unknown as { price_cents: number } | null)?.price_cents ?? 0), 0);
    const products = (sales ?? []).filter((x) => x.professional_id === p.id).reduce((t, x) => t + x.amount_cents, 0);
    const rated = done.filter((a) => a.rating);
    const tuition = pay?.tuition(p.id) ?? 0, classes = pay?.classes(p.id) ?? 0, classPay = classes * (p.class_pay_cents ?? 0);
    return {
      ...p, tuition, classes, classPay, done: done.length, noShow: mine.length - done.length, billed, products,
      commission: Math.round((billed + tuition) * Number(p.commission_pct) / 100) + classPay,
      avg: rated.length ? (rated.reduce((t, a) => t + (a.rating ?? 0), 0) / rated.length).toFixed(1) : clinic ? "Sem nota" : "—",
      ticket: done.length ? Math.round(billed / done.length) : 0,
    };
  }).filter((r) => (clinic ? r.done > 0 || Number(r.commission_pct) > 0 : r.active) || r.done > 0 || r.commission > 0);
  const total = rows.reduce((t, r) => t + r.commission, 0);

  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-end gap-2 py-3">
        <div><label className="label">De</label><input type="date" name="de" defaultValue={de} className="input" /></div>
        <div><label className="label">Até</label><input type="date" name="ate" defaultValue={ate} className="input" /></div>
        <button className="btn-outline">Filtrar</button>
        <a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a>
      </form>
      <div className="card"><p className="text-sm font-medium text-slate-500">{clinic ? "Total de repasses no período" : "Total de comissões no período"}</p><p className="mt-1 text-3xl font-bold">{brl(total)}</p>
        <p className="mt-1 text-xs text-slate-400">{studio ? "Porcentagem sobre as mensalidades pagas dos alunos de cada professor e os atendimentos individuais, mais o valor por aula dada. Ajuste em Professores e horários." : clinic ? "Calculado sobre o que cada profissional atendeu: valor pago no balcão ou preço da consulta. O repasse de convênio segue o contrato da clínica. Ajuste o % em Equipe." : "Calculado sobre os atendimentos fechados. Ajuste o % de cada profissional em Equipe e horários."}</p></div>
      {studio ? (
        <div className="card overflow-x-auto p-0">
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="bg-slate-50 text-left text-slate-500"><tr>{["Professor", "Mensalidades pagas", "Atend. individuais", "%", "Aulas dadas", "Por aula", "Total a pagar"].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-slate-100"><td className="p-3 font-medium">{r.name}</td><td className="p-3">{brl(r.tuition)}</td><td className="p-3">{brl(r.billed)}</td><td className="p-3">{Number(r.commission_pct)}%</td><td className="p-3">{r.classes}</td><td className="p-3">{brl(r.class_pay_cents ?? 0)}</td><td className="p-3 font-bold">{brl(r.commission)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr>
            <th className="p-3">Profissional</th><th className="p-3">Atendidos</th><th className="p-3">Faltas</th><th className="p-3">Faturado</th><th className="p-3">Ticket médio</th>{!clinic && <th className="p-3">Produtos vendidos</th>}<th className="p-3">Nota</th><th className="p-3">%</th><th className="p-3 text-right">{clinic ? "Repasse" : "Comissão"}</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-slate-500">Nenhum profissional cadastrado.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="p-3 font-medium">{r.name}</td><td className="p-3">{r.done}</td><td className="p-3">{r.noShow}</td>
                <td className="p-3">{brl(r.billed)}</td><td className="p-3">{brl(r.ticket)}</td>{!clinic && <td className="p-3">{brl(r.products)}</td>}
                <td className="p-3">{/^\D/.test(r.avg) ? r.avg : `★ ${r.avg}`}</td><td className="p-3">{Number(r.commission_pct)}%</td>
                <td className="p-3 text-right font-bold">{brl(r.commission)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </div>
  );
}
