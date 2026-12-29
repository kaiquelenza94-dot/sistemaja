import { createClient } from "@/lib/supabase/server";
import { time, TZ } from "@/lib/format";
import AddClient from "./AddClient";

/** Aviso para a equipe: quem marcou pelo link e ainda não está em clientes, com cadastro de um toque. */
export default async function GuestNotice({ systemId }: { systemId: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("appointments").select("id, starts_at, walk_in_name, walk_in_phone").eq("system_id", systemId).is("client_id", null)
    .not("walk_in_phone", "is", null).neq("status", "canceled").gte("starts_at", new Date(new Date().getTime() - 7 * 86400000).toISOString()).order("starts_at").limit(100);
  // Uma linha por pessoa, mesmo que ela tenha marcado mais de um horário
  const seen = new Set<string>();
  const list = (data ?? []).filter((a) => { const k = `${a.walk_in_phone}|${a.walk_in_name}`; return !seen.has(k) && seen.add(k); });
  if (!list.length) return null;
  return (
    <section className="card space-y-3 border-amber-300 p-4" aria-label="Clientes para cadastrar">
      <p className="text-sm"><b>{list.length === 1 ? "1 pessoa marcou" : `${list.length} pessoas marcaram`} e ainda não {list.length === 1 ? "está" : "estão"} em clientes.</b> <span className="text-slate-500">Um toque e o cadastro está feito.</span></p>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {list.slice(0, 12).map((a) => (
          <li key={a.id} className={`flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-slate-200 py-2 pl-3 pr-2 ${list.length === 1 ? "w-full" : "w-72"}`}>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{a.walk_in_name}</p>
              <p className="truncate text-xs text-slate-500">{new Date(a.starts_at).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} às {time(a.starts_at)} · {a.walk_in_phone}</p></div>
            <AddClient systemId={systemId} id={a.id} label="Cadastrar" className="btn shrink-0 px-3 py-1.5 text-sm" />
          </li>
        ))}
      </ul>
      {list.length > 12 && <p className="text-xs text-slate-500">E mais {list.length - 12}. Eles aparecem aqui conforme você cadastra.</p>}
    </section>
  );
}
