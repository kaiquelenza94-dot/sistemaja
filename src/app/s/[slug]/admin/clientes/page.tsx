import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";

const SUB: Record<string, string> = { pending: "Aguardando pagamento", active: "Ativo", overdue: "Atrasado", canceled: "Cancelado" };

export default async function Clientes({ params, searchParams }: PageProps<"/s/[slug]/admin/clientes">) {
  const s = await getSystem((await params).slug);
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const supabase = await createClient();
  const [{ data: members }, { data: subs }] = await Promise.all([
    supabase.from("system_members").select("user_id, created_at, profiles(full_name, phone)").eq("system_id", s.id).eq("role", "client").order("created_at", { ascending: false }),
    supabase.from("client_subscriptions").select("client_id, status, client_plans(name, price_cents)").eq("system_id", s.id).neq("status", "canceled"),
  ]);
  const list = (members ?? []).filter((m) => { const p = m.profiles as unknown as { full_name: string | null; phone: string | null } | null; return !q || `${p?.full_name ?? ""} ${p?.phone ?? ""}`.toLowerCase().includes(q); });
  const subBy = new Map((subs ?? []).map((x) => [x.client_id, x]));
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Cliente</th><th className="p-3">WhatsApp</th><th className="p-3">Plano</th><th className="p-3">Desde</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-500">{q ? "Nenhum cliente encontrado." : "Ainda não há clientes. Divulgue o link do seu sistema!"}</td></tr>}
          {list.map((m) => {
            const p = m.profiles as unknown as { full_name: string | null; phone: string | null } | null;
            const sub = subBy.get(m.user_id);
            const plan = sub?.client_plans as unknown as { name: string; price_cents: number } | null;
            return (
              <tr key={m.user_id} className="border-t border-slate-100">
                <td className="p-3 font-medium">{p?.full_name || "—"}</td>
                <td className="p-3">{p?.phone ? <a className="brand-text underline" target="_blank" href={`https://wa.me/55${p.phone.replace(/\D/g, "")}`}>{p.phone}</a> : "—"}</td>
                <td className="p-3">{plan ? `${plan.name} (${brl(plan.price_cents)}) · ${SUB[sub!.status]}` : "—"}</td>
                <td className="p-3 text-slate-500">{new Date(m.created_at).toLocaleDateString("pt-BR")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
