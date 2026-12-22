import { foodAccess, type Area, type SP } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { brl, dateTime, time, todayBR } from "@/lib/format";
import { period } from "@/lib/period";
import { payLabel } from "@/lib/whatsapp";
import { FOOD_PAY } from "@/lib/restaurante";
import { addExpense, cashMove, closeRegister, openRegister } from "@/lib/actions/restaurante";
import { deleteCashEntry } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Hidden, Stat } from "./bits";

type Entry = { id: string; kind: string; amount_cents: number; method: string; description: string | null; occurred_on: string; created_at: string };
type Reg = { id: string; opened_at: string; closed_at: string | null; opening_cents: number; expected_cents: number | null; counted_cents: number | null; notes: string | null };

/** Caixa: abrir, sangria, reforço, despesas, fechar e conferir. As vendas entram sozinhas. */
export default async function CashScreen({ slug, area, sp }: { slug: string; area: Area; sp: SP }) {
  const { s, supabase, root, owner } = await foodAccess(slug, area, ["caixa"]);
  const { de, ate, today } = period(sp, todayBR()), back = `${root}/caixa`;
  const [entries, { data: regs }] = await Promise.all([
    allRows<Entry>((a, b) => supabase.from("cash_entries").select("id, kind, amount_cents, method, description, occurred_on, created_at").eq("system_id", s.id).gte("occurred_on", de).lte("occurred_on", ate).order("created_at", { ascending: false }).order("id").range(a, b)),
    supabase.from("food_registers").select("id, opened_at, closed_at, opening_cents, expected_cents, counted_cents, notes").eq("system_id", s.id).order("opened_at", { ascending: false }).limit(15),
  ]);
  const cur = ((regs ?? []) as Reg[]).find((r) => !r.closed_at), f = { system_id: s.id, back };
  const [{ data: cash }, { data: moves }] = cur ? await Promise.all([supabase.rpc("food_register_cash", { p_register: cur.id }), supabase.from("food_register_moves").select("id, kind, amount_cents, note, created_at").eq("register_id", cur.id).order("created_at")]) : [{ data: null }, { data: [] }];
  const sum = (k: string) => entries.filter((e) => e.kind === k).reduce((t, e) => t + e.amount_cents, 0), by = new Map<string, number>();
  for (const e of entries) if (e.kind === "in") by.set(e.method, (by.get(e.method) ?? 0) + e.amount_cents);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      {!cur ? <form action={openRegister} className="hero-grad flex flex-wrap items-end gap-3 rounded-3xl border border-slate-200 p-6"><Hidden f={f} /><div className="mr-auto"><h2 className="text-2xl font-bold">Caixa fechado</h2><p className="text-sm text-slate-600">Conte o dinheiro da gaveta e abra o turno.</p></div><div><label className="label" htmlFor="op">Dinheiro na gaveta (troco)</label><input id="op" name="opening" placeholder="100,00" inputMode="decimal" className="input" /></div><button className="btn">Abrir caixa</button></form> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="hero-grad rounded-3xl border border-slate-200 p-6"><p className="text-sm text-slate-600">Caixa aberto desde {dateTime(cur.opened_at)}</p><p className="mt-2 text-4xl font-bold">{brl((cash as number) ?? 0)}</p><p className="text-sm text-slate-600">deve ter em dinheiro na gaveta</p><p className="mt-3 text-xs text-slate-500">Abertura: {brl(cur.opening_cents)}</p>{(moves ?? []).map((m) => <p key={m.id} className="text-xs text-slate-500">{m.kind === "sangria" ? "Sangria" : "Reforço"} {time(m.created_at)}: {m.kind === "sangria" ? "−" : "+"} {brl(m.amount_cents)}{m.note ? ` · ${m.note}` : ""}</p>)}</div>
          <form action={cashMove} className="card space-y-2"><Hidden f={f} /><h2 className="font-bold">Sangria ou reforço</h2><select name="kind" aria-label="Tipo" className="input"><option value="sangria">Sangria (tirar dinheiro da gaveta)</option><option value="reforco">Reforço (colocar troco)</option></select><input name="amount" required placeholder="Valor" aria-label="Valor" inputMode="decimal" className="input" /><input name="note" placeholder="Observação" aria-label="Observação" className="input" /><button className="btn-outline w-full">Registrar</button></form>
          <form action={closeRegister} className="card space-y-2"><Hidden f={f} /><h2 className="font-bold">Fechar o caixa</h2><label className="label" htmlFor="ct">Dinheiro contado na gaveta</label><input id="ct" name="counted" required placeholder="0,00" inputMode="decimal" className="input" /><input name="notes" placeholder="Observação" aria-label="Observação do fechamento" className="input" /><ConfirmButton message="Fechar o caixa agora?" className="btn w-full">Fechar caixa</ConfirmButton></form>
        </div>)}
      <form className="card flex flex-wrap items-end gap-2 py-3"><div><label className="label" htmlFor="de">De</label><input id="de" type="date" name="de" defaultValue={de} className="input" /></div><div><label className="label" htmlFor="ate">Até</label><input id="ate" type="date" name="ate" defaultValue={ate} className="input" /></div><button className="btn-outline">Filtrar</button><a href="?" className="btn-outline">Hoje</a><a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a></form>
      <div className="grid gap-4 sm:grid-cols-3"><Stat l="Entradas" v={brl(sum("in"))} tone="text-emerald-600" /><Stat l="Saídas" v={brl(sum("out"))} tone="text-red-500" /><Stat l="Saldo" v={brl(sum("in") - sum("out"))} /></div>
      {by.size > 0 && <div className="card flex flex-wrap gap-4 py-3 text-sm">{[...by].map(([m, v]) => <span key={m}><span className="text-slate-500">{payLabel(m)}:</span> <b>{brl(v)}</b></span>)}</div>}
      <form action={addExpense} className="card grid gap-2 sm:grid-cols-[1fr_1fr_1fr_2fr_auto]"><Hidden f={f} /><h2 className="font-bold sm:col-span-5">Lançar despesa ou outra entrada</h2><select name="kind" aria-label="Tipo de lançamento" className="input"><option value="out">Saída (despesa)</option><option value="in">Entrada</option></select><input name="amount" required placeholder="Valor" aria-label="Valor do lançamento" inputMode="decimal" className="input" /><select name="method" aria-label="Forma" className="input">{[...FOOD_PAY, ["outro", "Outro"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input name="description" placeholder="Ex.: gás, aluguel, embalagem" aria-label="Descrição" className="input" /><button className="btn">Lançar</button></form>
      <div className="card overflow-x-auto p-0"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Hora</th><th className="p-3">Descrição</th><th className="p-3">Forma</th><th className="p-3 text-right">Valor</th>{owner && <th />}</tr></thead><tbody>
        {!entries.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Nenhum lançamento no período.</td></tr>}
        {entries.slice(0, 500).map((e) => { const auto = /^(Pedido|Comanda|Estorno) /.test(e.description ?? ""); return <tr key={e.id} className="border-t border-slate-100"><td className="p-3 text-slate-500">{de === ate ? time(e.created_at) : `${e.occurred_on.slice(8, 10)}/${e.occurred_on.slice(5, 7)} ${time(e.created_at)}`}</td><td className="p-3">{e.description || (e.kind === "in" ? "Entrada" : "Saída")}</td><td className="p-3">{payLabel(e.method)}</td><td className={`p-3 text-right font-semibold ${e.kind === "in" ? "text-emerald-600" : "text-red-500"}`}>{e.kind === "in" ? "+" : "−"} {brl(e.amount_cents)}</td>{owner && <td className="p-3 text-right">{!auto && <form action={deleteCashEntry}><Hidden f={{ system_id: s.id, id: e.id }} /><ConfirmButton message="Apagar este lançamento?">Apagar</ConfirmButton></form>}</td>}</tr>; })}</tbody></table></div>
      {(regs ?? []).some((r) => r.closed_at) && <div className="card overflow-x-auto"><h2 className="mb-3 font-bold">Últimos fechamentos</h2><table className="w-full text-sm"><thead className="text-left text-slate-500"><tr><th className="pb-2">Turno</th><th className="pb-2 text-right">Esperado</th><th className="pb-2 text-right">Contado</th><th className="pb-2 text-right">Diferença</th></tr></thead><tbody>{((regs ?? []) as Reg[]).filter((r) => r.closed_at).map((r) => { const d = (r.counted_cents ?? 0) - (r.expected_cents ?? 0); return <tr key={r.id} className="border-t border-slate-100"><td className="py-2">{dateTime(r.opened_at)} até {time(r.closed_at!)}{r.notes && <span className="block text-xs text-slate-500">{r.notes}</span>}</td><td className="py-2 text-right">{brl(r.expected_cents ?? 0)}</td><td className="py-2 text-right">{brl(r.counted_cents ?? 0)}</td><td className={`py-2 text-right font-semibold ${d === 0 ? "text-emerald-600" : "text-red-500"}`}>{d === 0 ? "Confere" : `${d > 0 ? "+" : "−"} ${brl(Math.abs(d))}`}</td></tr>; })}</tbody></table></div>}
    </div>
  );
}
