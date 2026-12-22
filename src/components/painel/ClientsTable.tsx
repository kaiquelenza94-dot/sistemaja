import Link from "next/link";
import { CLIENT_STATUS, clientStatus, clientAdmin, type ClientSystem, type Product } from "@/lib/assinante";
import { daysLeft } from "@/lib/metrics";
import { brl } from "@/lib/format";
import { extendClient, editClient } from "@/lib/actions/venda";
import PlaceFields from "@/components/PlaceFields";
import ExtendMenu from "@/components/ExtendMenu";
import ResetLinkButton from "@/components/ResetLinkButton";

/** Tabela de usuários dos sistemas do assinante, com Editar, Resetar senha e Estender. */
export default function ClientsTable({ clients, products, title, action }: { clients: ClientSystem[]; products: Product[]; title: string; action?: React.ReactNode }) {
  const pname = new Map(products.map((p) => [p.id, p]));
  return (
    <div className="card p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-3"><h3 className="font-bold">{title}</h3>{action}</div>
      <div className="overflow-x-auto pb-40 -mb-40">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Cliente</th><th className="p-3">Sistema</th><th className="p-3">Status</th><th className="p-3">Expira em</th><th className="p-3">Valor</th><th className="p-3">Ações</th></tr></thead>
          <tbody>
            {clients.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-400">Nenhum cliente por aqui ainda.</td></tr>}
            {clients.map((c) => {
              const st = clientStatus(c);
              const d = daysLeft(c.client_expires_at);
              const label = st !== "expired" && st !== "canceled" && d !== null && d <= 7 ? [`Expira em ${d} ${d === 1 ? "dia" : "dias"}`, "bg-amber-100 text-amber-700"] : CLIENT_STATUS[st] ?? [st, ""];
              const adm = clientAdmin(c);
              return (
                <tr key={c.id} className="border-t border-slate-100 align-middle">
                  <td className="p-3"><b>{c.name}</b><div className="text-xs text-slate-500">{adm?.profiles?.full_name ?? "—"}{c.whatsapp ? ` · ${c.whatsapp}` : ""}{c.uf ? ` · ${c.city ? `${c.city}, ` : ""}${c.uf}` : ""}</div></td>
                  <td className="p-3">{pname.get(c.offer_id)?.name ?? "—"}</td>
                  <td className="p-3"><span className={`badge ${label[1]}`}>{label[0]}</span></td>
                  <td className="p-3">{c.client_expires_at ? new Date(c.client_expires_at).toLocaleDateString("pt-BR") : "Sem data"}</td>
                  <td className="p-3">{brl(c.client_price_cents ?? 0)}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <details className="relative inline-block">
                        <summary className="btn-outline cursor-pointer list-none px-3 py-1.5 text-xs">Editar</summary>
                        <form action={editClient} className="card mt-2 w-64 space-y-2">
                          <input type="hidden" name="id" value={c.id} />
                          <label className="label">Nome</label><input name="name" defaultValue={c.name} className="input" />
                          <label className="label">Situação</label>
                          <select name="status" defaultValue={c.client_status} className="input">
                            {["trial", "active", "pending", "overdue", "canceled"].map((s) => <option key={s} value={s}>{CLIENT_STATUS[s][0]}</option>)}
                          </select>
                          <PlaceFields uf={c.uf} city={c.city} className="space-y-2" />
                          <button className="btn w-full">Salvar</button>
                        </form>
                      </details>
                      {adm && <ResetLinkButton userId={adm.user_id} systemId={c.id} phone={c.whatsapp} />}
                      <ExtendMenu id={c.id} action={extendClient} />
                      <Link href={`/s/${c.slug}/admin`} className="text-xs font-semibold brand-text hover:underline">Abrir</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
