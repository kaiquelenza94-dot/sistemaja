import { getUser } from "@/lib/supabase/server";
import { savePlan, saveSettings, saveSupport } from "@/lib/actions/venda";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Planos, limites, degraus de clientes extras, teste grátis, taxa por cliente, tolerância e suporte. */
export default async function PlanosAdmin() {
  const { supabase } = await getUser();
  const [{ data: plans }, { data: cfg }] = await Promise.all([
    supabase.from("platform_plans").select("*").order("sort"),
    supabase.from("platform_settings").select("*").maybeSingle(),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {plans?.map((p) => (
          <form key={p.id} action={savePlan} className="card space-y-3">
            <input type="hidden" name="id" value={p.id} />
            <h3 className="font-bold">{p.name}</h3>
            <div><label className="label">Preço por mês (R$)</label><input name="price" defaultValue={money(p.price_cents)} className="input" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Sistemas</label><input name="max_systems" type="number" defaultValue={p.max_systems} className="input" /></div>
              <div><label className="label">Clientes</label><input name="max_clients" type="number" defaultValue={p.max_clients} className="input" /></div>
            </div>
            <button className="btn w-full">Salvar plano</button>
          </form>
        ))}
      </div>
      <form action={saveSettings} className="card grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <h3 className="font-bold">Clientes extras (degraus)</h3>
          <div><label className="label">Preço de cada degrau (R$)</label><input name="extra_step" defaultValue={money(cfg?.extra_step_cents ?? 4990)} className="input" /></div>
          <div><label className="label">Degraus oferecidos</label><input name="extra_steps" defaultValue={(cfg?.extra_steps ?? [100, 200, 300]).join(", ")} className="input" /></div>
          <p className="text-xs text-slate-400">Cada degrau de 100 clientes custa o valor acima.</p>
        </div>
        <div className="space-y-3">
          <h3 className="font-bold">Teste grátis e pagamento</h3>
          <div><label className="label">Dias de teste para novos assinantes</label><select name="trial_days" defaultValue={String(cfg?.trial_days ?? 7)} className="input">{[0, 7, 10, 15, 30].map((d) => <option key={d}>{d}</option>)}</select></div>
          <div><label className="label">Sua taxa por cliente que paga ao assinante (R$)</label><input name="client_fee" defaultValue={money(cfg?.client_fee_cents ?? 499)} className="input" /></div>
          <div><label className="label">Dias de tolerância depois do vencimento</label><input name="grace_days" type="number" min={0} max={30} defaultValue={cfg?.grace_days ?? 3} className="input" /></div>
          <p className="text-xs text-slate-400">O boleto leva até 3 dias para cair. Passada a tolerância, o acesso bloqueia sozinho e volta sozinho quando o pagamento cai. Preço e taxa novos valem para quem assinar daqui em diante.</p>
        </div>
        <button className="btn md:col-span-2">Salvar configurações</button>
      </form>
      <form action={saveSupport} className="card grid gap-3 md:grid-cols-3 md:items-end">
        <div><label className="label">WhatsApp de suporte</label><input name="support_whatsapp" defaultValue={cfg?.support_whatsapp ?? ""} className="input" /></div>
        <div><label className="label">E-mail de suporte</label><input name="support_email" defaultValue={cfg?.support_email ?? ""} className="input" /></div>
        <button className="btn">Salvar suporte</button>
      </form>
    </div>
  );
}
