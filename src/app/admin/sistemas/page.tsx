import { brl } from "@/lib/format";
import { loadOwner } from "@/lib/dono";

/** Todos os sistemas à venda na plataforma: de quem é, quanto cobra, quantos clientes e quanto vende. */
export default async function SistemasCriados() {
  const { rows } = await loadOwner();
  const list = rows.flatMap((r) => r.perProduct.map((p) => ({ ...p, owner: r.profiles?.full_name ?? r.email }))).sort((a, b) => b.revenue - a.revenue);
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Sistema</th><th className="p-3">Assinante</th><th className="p-3">Nicho</th><th className="p-3">Preço ao cliente</th><th className="p-3">Clientes</th><th className="p-3">Vende/mês</th><th className="p-3">Criado em</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-slate-400">Nenhum sistema à venda ainda.</td></tr>}
          {list.map((p) => (
            <tr key={p.id} className="border-t border-slate-100">
              <td className="p-3 font-semibold">{p.name}</td><td className="p-3">{p.owner}</td><td className="p-3">{(p.niches as unknown as { name: string } | null)?.name}</td>
              <td className="p-3">{brl(p.price_cents)}</td><td className="p-3">{p.clients}</td><td className="p-3 font-semibold">{brl(p.revenue)}</td>
              <td className="p-3 text-slate-500">{new Date(p.created_at).toLocaleDateString("pt-BR")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
