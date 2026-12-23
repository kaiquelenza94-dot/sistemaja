import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { isClinic } from "@/lib/clinica";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { saveFiscal, createInvoice, setInvoiceStatus } from "@/lib/actions/estetica";
import { TAX_REGIMES, INVOICE_STATUS } from "@/lib/estetica";

const br = (d: string) => new Date(d).toLocaleDateString("pt-BR");

export default async function NotasFiscais({ params }: PageProps<"/s/[slug]/admin/notas-fiscais">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, ["financeiro"]);
  await realtyGate(s);
  await lawGate(s);
  const supabase = await createClient();
  const [{ data: fiscal }, { data: invoices }, { data: cash }] = await Promise.all([
    supabase.from("fiscal_settings").select("*").eq("system_id", s.id).maybeSingle(),
    supabase.from("invoices").select("*").eq("system_id", s.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("cash_entries").select("id, amount_cents, description, occurred_on, method").eq("system_id", s.id).eq("kind", "in").order("occurred_on", { ascending: false }).limit(40),
  ]);
  const withInvoice = new Set((invoices ?? []).filter((i) => i.status !== "cancelada").map((i) => i.cash_entry_id));
  const pending = (cash ?? []).filter((c) => !withInvoice.has(c.id));
  const ready = !!(fiscal?.cnpj && fiscal?.municipal_registration && fiscal?.service_code && fiscal?.tax_regime);
  const total = (invoices ?? []).filter((i) => i.status !== "cancelada").reduce((t, i) => t + i.amount_cents, 0);

  return (
    <div className="space-y-6">
      <div className="card border-amber-300 text-sm">
        <p className="font-bold">Emissão automática em preparação</p>
        <p className="mt-1 text-slate-500">Você já pode cadastrar os dados fiscais e gerar as notas de cada atendimento. Elas ficam em rascunho ou na fila até a integração com o emissor de NFS-e da prefeitura ser ligada. Aí a fila é emitida de uma vez, sem retrabalho.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[["Notas geradas", String((invoices ?? []).filter((i) => i.status !== "cancelada").length)], ["Valor total", brl(total)], ["Atendimentos sem nota", String(pending.length)]].map(([l, v]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>
        ))}
      </div>

      <details className="card" open={!ready}>
        <summary className="cursor-pointer font-bold">Dados fiscais do estabelecimento {ready ? "✓" : "(incompleto)"}</summary>
        <form action={saveFiscal} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="system_id" value={s.id} />
          <div><label className="label">Razão social</label><input name="legal_name" defaultValue={fiscal?.legal_name ?? ""} className="input" /></div>
          <div><label className="label">CNPJ</label><input name="cnpj" defaultValue={fiscal?.cnpj ?? ""} className="input" placeholder="00.000.000/0001-00" /></div>
          <div><label className="label">Inscrição municipal</label><input name="municipal_registration" defaultValue={fiscal?.municipal_registration ?? ""} className="input" /></div>
          <div><label className="label">Regime tributário</label><select name="tax_regime" defaultValue={fiscal?.tax_regime ?? ""} className="input"><option value="">—</option>{TAX_REGIMES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="label">Código do serviço (LC 116)</label>
            <select name="service_code" defaultValue={fiscal?.service_code ?? ""} className="input">
              <option value="">—</option>
              {isClinic(s.niche_slug) ? [["04.01", "Medicina e biomedicina"], ["04.03", "Hospitais, clínicas e laboratórios"], ["04.08", "Terapia ocupacional, fisioterapia e fonoaudiologia"], ["04.10", "Nutrição"], ["04.12", "Odontologia"], ["04.16", "Psicologia"]].map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>) : <>
              <option value="05.08">05.08 · Banho e tosa, cuidados com animais</option>
              <option value="06.01">06.01 · Barbearia, cabeleireiros, manicure, pedicure</option>
              <option value="06.02">06.02 · Esteticistas, tratamento de pele, depilação</option>
              <option value="06.04">06.04 · Ginástica, dança, esportes, natação, artes marciais</option>
              </>}
            </select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Alíquota ISS (%)</label><input name="iss_rate" defaultValue={fiscal?.iss_rate ?? ""} className="input" placeholder="2 a 5" /></div>
            <div><label className="label">Cidade</label><input name="city" defaultValue={fiscal?.city ?? ""} className="input" /></div>
          </div>
          <div className="sm:col-span-2 text-right"><button className="btn">Salvar dados fiscais</button></div>
        </form>
      </details>

      {pending.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-bold">Gerar nota de um recebimento</h2>
          {pending.slice(0, 15).map((c) => (
            <form key={c.id} action={createInvoice} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-sm">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="cash_entry_id" value={c.id} />
              <span className="min-w-0 flex-1">{c.occurred_on.slice(8, 10)}/{c.occurred_on.slice(5, 7)} · {c.description || "Recebimento"} · <b>{brl(c.amount_cents)}</b></span>
              <input name="customer_name" placeholder={isClinic(s.niche_slug) ? "Nome do paciente" : "Nome do cliente"} className="input w-44 py-1.5" />
              <input name="customer_doc" placeholder="CPF (opcional)" className="input w-36 py-1.5" />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="queue" defaultChecked={ready} /> já pôr na fila</label>
              <button className="btn py-1.5">Gerar nota</button>
            </form>
          ))}
        </div>
      )}

      <div className="card space-y-2">
        <h2 className="font-bold">Notas</h2>
        {!invoices?.length && <p className="text-sm text-slate-500">Nenhuma nota gerada.</p>}
        {invoices?.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-sm">
            <span className="min-w-0 flex-1">{br(i.created_at)} · {i.customer_name}{i.customer_doc ? ` (${i.customer_doc})` : ""} · {i.description}</span>
            <b>{brl(i.amount_cents)}</b>
            <span className={`badge ${INVOICE_STATUS[i.status][1]}`}>{INVOICE_STATUS[i.status][0]}</span>
            {i.status === "rascunho" && <form action={setInvoiceStatus}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value="na_fila" /><button className="btn-outline py-1">Pôr na fila</button></form>}
            {["rascunho", "na_fila"].includes(i.status) && <form action={setInvoiceStatus}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value="cancelada" /><button className="rounded-lg border border-slate-200 px-2 py-1 text-xs">Cancelar</button></form>}
          </div>
        ))}
      </div>
    </div>
  );
}
