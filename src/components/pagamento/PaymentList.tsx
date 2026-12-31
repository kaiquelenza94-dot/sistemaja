import { brl } from "@/lib/format";

export type PaymentRow = { due_on: string | null; paid_on: string | null; value_cents: number; state: string; url: string | null; label?: string; fee?: number };

export const dateBR = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

function badge(p: PaymentRow, today: string): [string, string] {
  if (p.state === "paid") return ["Pago", "bg-green-100 text-green-700"];
  if (p.state === "refunded") return ["Estornado", "bg-slate-100 text-slate-600"];
  return p.due_on && p.due_on < today ? ["Atrasado", "bg-red-100 text-red-700"] : ["Em aberto", "bg-amber-100 text-amber-700"];
}

/** Lista de cobranças. "label" e "fee" só aparecem quando alguma linha tem. */
export default function PaymentList({ rows, today, empty = "Nenhuma cobrança ainda.", links = true, payer = true }: { rows: PaymentRow[]; today: string; empty?: string; links?: boolean; /** Quem vê é quem paga? */ payer?: boolean }) {
  const label = rows.some((r) => r.label), fee = rows.some((r) => r.fee !== undefined);
  if (!rows.length) return <p className="text-sm text-slate-400">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500"><tr>{label && <th className="p-2">De quem</th>}<th className="p-2">Vencimento</th><th className="p-2">Valor</th>{fee && <th className="p-2">Taxa da plataforma</th>}<th className="p-2">Situação</th>{links && <th className="p-2" />}</tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const [text, cls] = badge(r, today);
            return (
              <tr key={i} className="border-t border-slate-100">
                {label && <td className="p-2">{r.label}</td>}
                <td className="p-2">{dateBR(r.due_on)}</td><td className="p-2 font-semibold">{brl(r.value_cents)}</td>
                {fee && <td className="p-2">{r.fee ? brl(r.fee) : "—"}</td>}
                <td className="p-2"><span className={`badge ${cls}`}>{text}</span>{r.paid_on && r.state === "paid" ? <span className="ml-2 text-xs text-slate-400">em {dateBR(r.paid_on)}</span> : null}</td>
                {links && <td className="p-2 text-right">{r.url && <a href={r.url} target="_blank" rel="noreferrer" className="brand-text text-xs font-semibold hover:underline">{r.state !== "open" ? "Ver recibo" : payer ? "Pagar" : "Ver cobrança"}</a>}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
