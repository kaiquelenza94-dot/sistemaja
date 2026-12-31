import { isLaw } from "@/lib/advocacia";
import { MONEY, lawGate } from "@/lib/advocacia-dados";
import { isRealty } from "@/lib/imobiliaria";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { isClinic } from "@/lib/clinica";
import { getSystem } from "@/lib/tenant";
import { isFood } from "@/lib/restaurante";
import CashScreen from "@/components/food/CashScreen";
import { createClient } from "@/lib/supabase/server";
import { brl, todayBR } from "@/lib/format";
import { period } from "@/lib/period";
import { saveCashEntry, deleteCashEntry, sellProduct } from "@/lib/actions/admin";
import { PAY_METHODS, payLabel } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";

export default async function Caixa({ params, searchParams }: PageProps<"/s/[slug]/admin/caixa">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, ["financeiro", "recepcao"]);
  await realtyGate(s, ["gerente", "financeiro"]);
  await lawGate(s, MONEY);
  const sp = await searchParams;
  if (isFood(s.niche_slug)) return <CashScreen slug={s.slug} area="admin" sp={sp} />;
  const { de, ate, today } = period(sp, todayBR());
  const supabase = await createClient();
  const [{ data: entries }, { data: products }, { data: pros }] = await Promise.all([
    supabase.from("cash_entries").select("*").eq("system_id", s.id).gte("occurred_on", de).lte("occurred_on", ate)
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(500),
    supabase.from("products").select("id,name,price_cents,stock").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
  ]);
  const clinic = isClinic(s.niche_slug), list = entries ?? [];
  const tin = list.filter((e) => e.kind === "in").reduce((t, e) => t + e.amount_cents, 0);
  const tout = list.filter((e) => e.kind === "out").reduce((t, e) => t + e.amount_cents, 0);
  const byMethod = new Map<string, number>();
  for (const e of list) if (e.kind === "in") byMethod.set(e.method, (byMethod.get(e.method) ?? 0) + e.amount_cents);

  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-end gap-2 py-3">
        <div><label className="label">De</label><input type="date" name="de" defaultValue={de} className="input" /></div>
        <div><label className="label">Até</label><input type="date" name="ate" defaultValue={ate} className="input" /></div>
        <button className="btn-outline">Filtrar</button>
        <a href="?" className="btn-outline">Hoje</a>
        <a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a>
      </form>

      <div className="grid gap-4 sm:grid-cols-3">
        {[["Entradas", brl(tin), "text-emerald-600"], ["Saídas", brl(tout), "text-red-500"], ["Saldo", brl(tin - tout), "text-slate-900"]].map(([l, v, c]) => (
          <div key={l} className="card"><p className="text-sm font-medium text-slate-500">{l}</p><p className={`mt-1 text-3xl font-bold ${c}`}>{v}</p></div>
        ))}
      </div>
      {byMethod.size > 0 && (
        <div className="card flex flex-wrap gap-4 text-sm">
          {[...byMethod.entries()].map(([m, v]) => <span key={m}><span className="text-slate-500">{payLabel(m)}:</span> <b>{brl(v)}</b></span>)}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={saveCashEntry} className="card space-y-3">
          <input type="hidden" name="system_id" value={s.id} />
          <h2 className="font-bold">Lançar entrada ou saída</h2>
          <div className="grid grid-cols-2 gap-2">
            <select name="kind" className="input"><option value="in">Entrada</option><option value="out">Saída (despesa)</option></select>
            <input name="amount" placeholder="Valor (ex.: 50,00)" className="input" required />
            <select name="method" className="input">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="date" name="occurred_on" defaultValue={today} className="input" />
          </div>
          <input name="description" placeholder={clinic ? "Descrição (sem dados de saúde do paciente)" : "Descrição (ex.: aluguel, produto, gorjeta)"} className="input" />
          <button className="btn">Lançar</button>
        </form>

        {isLaw(s.niche_slug) ? <div className="card space-y-2 text-sm text-slate-500"><h2 className="font-bold text-slate-900">De onde vem o caixa</h2><p>Honorários, despesas de processo e contas entram aqui sozinhos quando você dá baixa em Honorários ou no Financeiro.</p><p>Para corrigir um desses valores, desfaça a baixa na tela de origem. O valor recebido em nome do cliente só vira receita na parte do escritório.</p></div> : isRealty(s.niche_slug) ? <div className="card space-y-2 text-sm text-slate-500"><h2 className="font-bold text-slate-900">De onde vem o caixa</h2><p>Os aluguéis recebidos e os repasses entram aqui sozinhos quando você dá baixa em Locações e repasses. Os honorários e as comissões, quando você dá baixa em Comissões.</p><p>Para corrigir um desses valores, desfaça a baixa na tela de origem.</p></div> : clinic ? <div className="card space-y-2 text-sm text-slate-500"><h2 className="font-bold text-slate-900">De onde vem o caixa</h2><p>As consultas entram aqui sozinhas quando você recebe pela Agenda, e as contas quando você dá baixa em Contas a pagar e receber.</p><p>Para corrigir o valor de uma consulta, desfaça o recebimento na própria consulta.</p></div> : <form action={sellProduct} className="card space-y-3">
          <input type="hidden" name="system_id" value={s.id} />
          <h2 className="font-bold">Vender produto</h2>
          {(products ?? []).length === 0 ? <p className="text-sm text-slate-500">Cadastre produtos em Produtos e estoque para vender por aqui.</p> : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <select name="product_id" className="input col-span-2">{products!.map((p) => <option key={p.id} value={p.id}>{p.name} · {brl(p.price_cents)} · estoque {p.stock}</option>)}</select>
                <input name="qty" type="number" min={1} defaultValue={1} className="input" aria-label="Quantidade" />
                <select name="method" className="input">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <select name="professional_id" className="input col-span-2"><option value="">Vendido por (opcional)</option>{pros?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </div>
              <button className="btn">Registrar venda</button>
            </>
          )}
        </form>}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Forma</th><th className="p-3 text-right">Valor</th><th className="p-3" /></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Nenhum lançamento no período.</td></tr>}
            {list.map((e) => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="p-3 text-slate-500">{e.occurred_on.split("-").reverse().join("/")}</td>
                <td className="p-3">{e.description || (e.kind === "in" ? "Entrada" : "Saída")}</td>
                <td className="p-3">{payLabel(e.method)}</td>
                <td className={`p-3 text-right font-semibold ${e.kind === "in" ? "text-emerald-600" : "text-red-500"}`}>{e.kind === "in" ? "+" : "−"} {brl(e.amount_cents)}</td>
                <td className="p-3 text-right">
                  {(!clinic || !e.appointment_id) && <form action={deleteCashEntry}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={e.id} /><ConfirmButton message="Apagar este lançamento?">Apagar</ConfirmButton></form>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

