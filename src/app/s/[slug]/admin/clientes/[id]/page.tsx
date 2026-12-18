import Link from "next/link";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, dateTime } from "@/lib/format";
import { saveClientNotes } from "@/lib/actions/admin";
import { waLink } from "@/lib/whatsapp";

const ST: Record<string, string> = { confirmed: "Confirmado", done: "Atendido", canceled: "Cancelado", no_show: "Faltou" };

export default async function FichaCliente({ params }: PageProps<"/s/[slug]/admin/clientes/[id]">) {
  const { slug, id } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const [{ data: m }, { data: appts }] = await Promise.all([
    supabase.from("system_members").select("user_id, notes, created_at, profiles(full_name, phone, birthday)").eq("system_id", s.id).eq("user_id", id).maybeSingle(),
    supabase.from("appointments").select("id, starts_at, status, paid_cents, rating, review, services(name, price_cents), professionals(name)")
      .eq("system_id", s.id).eq("client_id", id).order("starts_at", { ascending: false }).limit(100),
  ]);
  if (!m) notFound();
  const p = m.profiles as unknown as { full_name: string | null; phone: string | null; birthday: string | null } | null;
  type A = { id: string; starts_at: string; status: string; paid_cents: number | null; rating: number | null; services: { name: string; price_cents: number } | null; professionals: { name: string } | null };
  const list = (appts ?? []) as unknown as A[];
  const done = list.filter((a) => a.status === "done");
  const spent = done.reduce((t, a) => t + (a.paid_cents ?? a.services?.price_cents ?? 0), 0);
  const noShow = list.filter((a) => a.status === "no_show").length;
  const wa = waLink(p?.phone, `Oi, ${(p?.full_name ?? "").split(" ")[0]}! Aqui é da ${s.name}.`);

  return (
    <div className="space-y-6">
      <Link href={`${base}/admin/clientes`} className="text-sm text-slate-500 hover:underline">← Clientes</Link>
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{p?.full_name || "Cliente"}</h2>
          <p className="text-sm text-slate-500">{p?.phone ?? "Sem telefone"}{p?.birthday ? ` · aniversário ${p.birthday.slice(8)}/${p.birthday.slice(5, 7)}` : ""} · cliente desde {new Date(m.created_at).toLocaleDateString("pt-BR")}</p>
        </div>
        {wa && <a href={wa} target="_blank" className="btn">Chamar no WhatsApp</a>}
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        {[["Visitas", String(done.length)], ["Total gasto", brl(spent)], ["Ticket médio", brl(done.length ? Math.round(spent / done.length) : 0)], ["Faltas", String(noShow)]].map(([l, v]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>
        ))}
      </div>
      <form action={saveClientNotes} className="card space-y-2">
        <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="user_id" value={id} />
        <h2 className="font-bold">Anotações internas</h2>
        <p className="text-xs text-slate-400">Só a equipe vê. Ex.: preferências, alergias, fórmula da coloração, tipo de corte.</p>
        <textarea name="notes" defaultValue={m.notes ?? ""} rows={4} className="input" />
        <button className="btn">Salvar anotações</button>
      </form>
      <div className="card space-y-2">
        <h2 className="font-bold">Histórico</h2>
        {list.length === 0 && <p className="text-sm text-slate-500">Nenhum atendimento ainda.</p>}
        {list.map((a) => (
          <div key={a.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-sm">
            <span>{dateTime(a.starts_at)} · {a.services?.name} · {a.professionals?.name ?? "—"}</span>
            <span className="text-slate-500">{ST[a.status]}{a.status === "done" ? ` · ${brl(a.paid_cents ?? a.services?.price_cents ?? 0)}` : ""}{a.rating ? ` · ★${a.rating}` : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
