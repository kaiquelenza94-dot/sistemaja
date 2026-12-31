import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { deleteService } from "@/lib/actions/admin";
import { savePetService } from "@/lib/actions/petshop";
import { petAdmin, petCatalog, type SP } from "@/lib/petshop-dados";
import { KINDS, SIZE_HINT, SIZES } from "@/lib/petshop";
import { Field, Hidden, money, Options } from "./bits";

/** Serviços com preço e tempo por porte e acréscimo de pelo longo. */
export default async function Services({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), { services, prices, infos } = await petCatalog(supabase, s.id, true), back = `${a}/servicos`;
  const form = (v?: (typeof services)[number]) => {
    const info = infos.find((i) => i.service_id === v?.id);
    return (
      <form action={savePetService} className="space-y-4"><Hidden v={{ system_id: s.id, back, ...(v ? { id: v.id } : {}) }} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Nome" className="lg:col-span-2"><input name="name" defaultValue={v?.name} required maxLength={80} placeholder="Ex.: Banho e tosa na máquina" className="input" /></Field>
          <Field label="Tipo"><select name="kind" defaultValue={info?.kind ?? "banho"} className="input"><Options list={KINDS} /></select></Field>
          <Field label="Voltar em (dias)"><input name="return_days" type="number" min={1} max={365} defaultValue={v?.return_days ?? ""} placeholder="Ex.: 15" className="input" /></Field>
          <Field label="Situação"><select name="active" defaultValue={v?.active === false ? "off" : "on"} className="input"><Options list={[["on", "Ativo"], ["off", "Oculto"]]} /></select></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{SIZES.map(([k, l]) => { const p = prices.find((x) => x.service_id === v?.id && x.size === k); return (
          <fieldset key={k} className="rounded-xl border border-slate-200 p-3"><legend className="px-1 text-sm font-semibold">{l} <span className="font-normal text-slate-400">{SIZE_HINT[k]}</span></legend><div className="grid grid-cols-2 gap-2"><Field label="Preço (R$)"><input name={`price_${k}`} inputMode="decimal" required defaultValue={v ? money(p?.price_cents ?? v.price_cents) : ""} className="input" /></Field><Field label="Minutos"><input name={`min_${k}`} type="number" min={5} max={600} step={5} required defaultValue={p?.duration_min ?? v?.duration_min ?? 60} className="input" /></Field></div></fieldset>); })}</div>
        <div className="flex flex-wrap items-end justify-between gap-3"><Field label="A mais no pelo longo (R$)"><input name="long_coat" inputMode="decimal" defaultValue={money(info?.long_coat_cents ?? 0)} className="input w-40" /></Field><button className="btn">{v ? "Salvar" : "Criar serviço"}</button></div>
      </form>
    );
  };
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <details className="card" open={!services.length || !!sp.erro}><summary className="cursor-pointer font-bold">+ Novo serviço</summary><div className="mt-4">{form()}</div></details>
      <p className="text-sm text-slate-500">O tipo define as etapas no quadro do banho. &quot;Voltar em&quot; faz o pet aparecer em Avisos prontos quando passar do prazo.</p>
      {services.map((v) => { const l = prices.filter((x) => x.service_id === v.id).map((x) => x.price_cents), lo = l.length ? Math.min(...l) : v.price_cents, hi = l.length ? Math.max(...l) : v.price_cents; return (
        <details key={v.id} className="card"><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2"><span className="font-bold">{v.name}{!v.active && <span className="badge ml-2 bg-slate-100 text-slate-500">oculto</span>}</span><span className="text-sm text-slate-500">R$ {money(lo)}{hi > lo ? ` a R$ ${money(hi)}` : ""}</span></summary>
          <div className="mt-4 space-y-3">{form(v)}<form action={deleteService} className="border-t border-slate-100 pt-3 text-right"><Hidden v={{ system_id: s.id, id: v.id }} /><ConfirmButton message={`Apagar "${v.name}"?`}>Apagar serviço</ConfirmButton></form></div></details>); })}
    </div>
  );
}
