import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import { saveWaitlist, setWaitlistStatus } from "@/lib/actions/admin";
import { waLink } from "@/lib/whatsapp";

const PER: Record<string, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite", qualquer: "Qualquer horário" };
const ST: Record<string, [string, string]> = {
  waiting: ["Aguardando", "bg-amber-100 text-amber-700"], notified: ["Avisado", "bg-blue-100 text-blue-700"],
  booked: ["Agendou", "bg-green-100 text-green-700"], canceled: ["Saiu", "bg-slate-100 text-slate-500"],
};

export default async function Fila({ params, searchParams }: PageProps<"/s/[slug]/admin/fila">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const base = await tenantBase(slug);
  const sp = await searchParams;
  const today = todayBR();
  const dia = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : null;
  const supabase = await createClient();
  let q = supabase.from("waitlist").select("*, services(name), professionals(name)").eq("system_id", s.id).in("status", ["waiting", "notified"]).order("desired_date").order("created_at");
  q = dia ? q.eq("desired_date", dia) : q.gte("desired_date", today);
  const [{ data: list }, { data: services }, { data: pros }] = await Promise.all([
    q,
    supabase.from("services").select("id,name").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="card text-sm text-slate-500">
        Quem não achou horário entra aqui. Quando alguém cancelar, chame a próxima pessoa no WhatsApp com um clique.
        {dia && <> Mostrando só o dia <b>{dia.split("-").reverse().join("/")}</b>. <a href={`${base}/admin/fila`} className="brand-text underline">Ver todos</a></>}
      </div>

      <details className="card">
        <summary className="cursor-pointer font-bold">+ Colocar alguém na fila</summary>
        <form action={saveWaitlist} className="mt-4 grid gap-2 sm:grid-cols-3">
          <input type="hidden" name="system_id" value={s.id} />
          <input name="name" placeholder="Nome" className="input" required />
          <input name="phone" placeholder="WhatsApp" className="input" />
          <input type="date" name="desired_date" defaultValue={dia ?? today} className="input" required />
          <select name="service_id" className="input"><option value="">Qualquer serviço</option>{services?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <select name="professional_id" className="input"><option value="">Qualquer profissional</option>{pros?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select name="period" className="input">{Object.entries(PER).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input name="notes" placeholder="Observação" className="input sm:col-span-2" />
          <button className="btn">Adicionar à fila</button>
        </form>
      </details>

      {(list ?? []).length === 0 ? <p className="card text-center text-slate-500">Ninguém na fila de espera.</p> : (
        <div className="space-y-2">
          {list!.map((w, i) => {
            const d = w.desired_date.split("-").reverse().join("/");
            const wa = waLink(w.phone, `Oi, ${w.name.split(" ")[0]}! Abriu uma vaga na ${s.name} para ${d}${w.services?.name ? ` (${w.services.name})` : ""}. Quer que eu reserve para você? 😊`);
            return (
              <div key={w.id} className="card flex flex-wrap items-center gap-3 p-4">
                <span className="brand-soft flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold brand-text">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{w.name} · {d}</p>
                  <p className="text-sm text-slate-500">{w.services?.name ?? "Qualquer serviço"} · {w.professionals?.name ?? "Qualquer profissional"} · {PER[w.period]}{w.phone ? ` · ${w.phone}` : ""}{w.notes ? ` · ${w.notes}` : ""}</p>
                </div>
                <span className={`badge ${ST[w.status][1]}`}>{ST[w.status][0]}</span>
                {wa && (
                  <form action={setWaitlistStatus}>
                    <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={w.id} /><input type="hidden" name="status" value="notified" />
                    <a href={wa} target="_blank" className="btn py-1.5">Avisar vaga no WhatsApp</a>
                    <button className="ml-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50">Marcar avisado</button>
                  </form>
                )}
                {[["booked", "Agendou"], ["canceled", "Remover"]].map(([st, l]) => (
                  <form key={st} action={setWaitlistStatus}>
                    <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={w.id} /><input type="hidden" name="status" value={st} />
                    <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50">{l}</button>
                  </form>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
