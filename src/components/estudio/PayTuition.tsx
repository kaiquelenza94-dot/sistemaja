import { payTuition, undoTuition } from "@/lib/actions/estudio";
import { lateAmount } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { PAY_METHODS } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";

/** Receber (já com multa e juros) ou desfazer o pagamento de uma mensalidade. */
export default function PayTuition({ systemId, back, charge: c, cfg }: { systemId: string; back: string; charge: { id: string; status: string; due_on: string; amount_cents: number }; cfg: { late_fee_pct: number; interest_month_pct: number } }) {
  const today = todayBR();
  const hid = <><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={c.id} /></>;
  if (c.status === "paid") return <form action={undoTuition} className="text-right">{hid}<ConfirmButton message="Desfazer o pagamento? O lançamento sai do caixa.">Desfazer</ConfirmButton></form>;
  if (c.status !== "open") return null;
  return (
    <details className="text-right"><summary className="btn inline-flex cursor-pointer px-3 py-1.5 text-xs">Receber</summary>
      <form action={payTuition} className="mt-2 flex flex-wrap justify-end gap-2">{hid}
        <input name="amount" aria-label="Valor recebido" inputMode="decimal" defaultValue={(lateAmount(c.amount_cents, c.due_on, cfg, today) / 100).toFixed(2).replace(".", ",")} className="input w-24 py-1.5" />
        <select name="method" aria-label="Forma de pagamento" className="input w-28 py-1.5">{PAY_METHODS.filter(([k]) => k !== "plano").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input type="date" name="paid_on" aria-label="Data do pagamento" defaultValue={today} max={today} className="input w-36 py-1.5" />
        <button className="btn py-1.5">Confirmar</button>
      </form>
    </details>
  );
}
