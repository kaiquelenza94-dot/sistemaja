import { nicheEmoji } from "@/lib/vendas";
import { isPet } from "@/lib/petshop";
import { loadDay, loadPacks, signPhotos } from "@/lib/petshop-dados";
import VisitCard from "@/components/petshop/VisitCard";
import Flash from "@/components/estudio/Flash";
import Link from "next/link";
import AddClient from "@/components/agenda/AddClient";
import { canSaveClients } from "@/lib/agenda-regras";
import { redirect } from "next/navigation";
import InstallApp from "@/components/InstallApp";
import { tenantBase } from "@/lib/tenant";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { checkoutAppointment, setAppointmentStatus, saveBlock } from "@/lib/actions/admin";
import { waLink, PAY_METHODS, payLabel } from "@/lib/whatsapp";
import { isFood } from "@/lib/restaurante";
import { currentPro } from "@/lib/pro";
import { hasReminders } from "@/lib/lembretes";
import NotifyButton from "@/components/food/NotifyButton";

const ST: Record<string, [string, string]> = {
  confirmed: ["Confirmado", "bg-blue-100 text-blue-700"], done: ["Atendido", "bg-green-100 text-green-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-500"], no_show: ["Faltou", "bg-red-100 text-red-700"],
};

export default async function MinhaAgenda({ params, searchParams }: PageProps<"/s/[slug]/pro">) {
  const { slug } = await params;
  const sp = await searchParams;
  const base = await tenantBase(slug);
  const { s, supabase, pro } = await currentPro(slug);
  if (!pro) return null;
  if (isFood(s.niche_slug)) {
    const { data: st } = await supabase.from("food_staff").select("job").eq("professional_id", pro.id).maybeSingle();
    redirect(`${base}/pro/${{ cozinha: "cozinha", caixa: "pdv", entregador: "entregas" }[st?.job as string] ?? "mesas"}`);
  }
  const date = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : todayBR();
  const start = new Date(`${date}T00:00:00-03:00`), end = new Date(start.getTime() + 86400000);
  const prev = new Date(start.getTime() - 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const next = new Date(end.getTime() + 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const { data: appts } = await supabase.from("appointments").select("*, services(name,price_cents), profiles(full_name,phone)")
    .eq("system_id", s.id).eq("professional_id", pro.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at");
  const pet = isPet(s.niche_slug), visits = pet ? (await loadDay(supabase, s.id, date, pro.id)).filter((v) => v.status !== "canceled") : [], packs = pet ? await loadPacks(supabase, s.id) : [], photos = await signPhotos(supabase, visits.map((v) => v.pet_visits?.pets?.photo_path));
  const list = (appts ?? []).filter((a) => a.status !== "canceled");
  const done = list.filter((a) => a.status === "done");
  const billed = done.reduce((t, a) => t + (a.paid_cents ?? a.services?.price_cents ?? 0), 0);

  return (
    <div className="space-y-5">
      <InstallApp card />
      <div className="hero-grad rounded-3xl border border-slate-200 p-6">
        <h2 className="text-2xl font-bold text-slate-900">Olá, {pro.name.replace(/^Dra?\.?\s+/i, "").split(" ")[0]}! <span className="emo">{nicheEmoji(s.niche_slug)}</span></h2>
        <p className="mt-1 text-slate-600">{list.length} {list.length === 1 ? "atendimento" : "atendimentos"} no dia · {done.length} feitos · {brl(billed)} faturados · comissão {brl(Math.round(billed * Number(pro.commission_pct) / 100))}</p>
        {hasReminders(s.niche_slug) && <div className="mt-3"><NotifyButton pref="avisos-lembretes" label="Avisar do próximo cliente" /></div>}
      </div>
      <div className="card flex items-center justify-between py-3">
        <Link href={`${base}/pro?dia=${prev}`} className="btn-outline py-1.5">←</Link>
        <h3 className="font-bold first-letter:uppercase">{start.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" })}</h3>
        <Link href={`${base}/pro?dia=${next}`} className="btn-outline py-1.5">→</Link>
      </div>
      {list.length === 0 && <p className="card text-center text-slate-500">Nenhum atendimento neste dia.</p>}
      {pet && <Flash sp={sp} />}
      {pet && visits.map((v) => <VisitCard key={v.id} v={v} s={s} packs={packs} back={`${base}/pro?dia=${date}`} root={base} pro photos={photos} />)}
      {!pet && list.map((a) => {
        const name = a.profiles?.full_name || a.walk_in_name || "Cliente";
        const phone = a.profiles?.phone || a.walk_in_phone;
        const wa = waLink(phone, `Olá, ${name.split(" ")[0]}! Aqui é ${pro.name}, da ${s.name}. Confirmando seu horário de ${a.services?.name} às ${time(a.starts_at)}. Até já! 😊`);
        return (
          <div key={a.id} className="card space-y-3 p-4">
            <div className="flex items-center gap-3">
              <p className="w-14 text-lg font-bold">{time(a.starts_at)}</p>
              <div className="min-w-0 flex-1"><p className="font-semibold">{name}</p><p className="text-sm text-slate-500">{a.services?.name}{a.notes ? ` · ${a.notes}` : ""}</p></div>
              <span className={`badge ${ST[a.status][1]}`}>{ST[a.status][0]}</span>
            </div>
            {a.status === "done" && a.paid_cents != null && <p className="text-sm text-slate-500">{brl(a.paid_cents)} · {payLabel(a.payment_method)}</p>}
            {canSaveClients(s.niche_slug) && !a.client_id && <AddClient systemId={s.id} id={a.id} />}
            {a.status === "confirmed" && (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <form action={checkoutAppointment} className="flex flex-wrap gap-2">
                  <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} />
                  <input name="amount" defaultValue={((a.services?.price_cents ?? 0) / 100).toFixed(2).replace(".", ",")} className="input w-24 py-1.5" aria-label="Valor" />
                  <select name="method" className="input w-32 py-1.5" aria-label="Forma de pagamento">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <button className="btn py-1.5">Finalizar</button>
                </form>
                {wa && <a href={wa} target="_blank" className="btn-outline py-1.5">WhatsApp</a>}
                <form action={setAppointmentStatus}>
                  <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="no_show" />
                  <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs">Faltou</button>
                </form>
              </div>
            )}
          </div>
        );
      })}
      <details className="card">
        <summary className="cursor-pointer font-bold">Bloquear um horário meu</summary>
        <form action={saveBlock} className="mt-3 grid grid-cols-2 gap-2">
          <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="professional_id" value={pro.id} />
          <input type="date" name="date" defaultValue={date} className="input" required />
          <input name="reason" placeholder="Motivo" className="input" />
          <input type="time" name="from" className="input" aria-label="Das" />
          <input type="time" name="to" className="input" aria-label="Até" />
          <button className="btn col-span-2">Bloquear</button>
        </form>
      </details>
    </div>
  );
}
