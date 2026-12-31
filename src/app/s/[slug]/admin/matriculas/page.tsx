import Link from "next/link";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { allRows } from "@/lib/estudio-dados";
import { addDays, br, diffDays, firstName, wording } from "@/lib/estudio";
import { isGym } from "@/lib/musculacao";
import { brl, todayBR } from "@/lib/format";
import { renew } from "@/lib/actions/estudio";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";

type E = { id: string; student_id: string; plan_name: string; price_cents: number; starts_on: string; ends_on: string; auto_renew: boolean; status: string; canceled_on: string | null; cancel_reason: string | null; students: { name: string; phone: string | null } | null };

export default async function Matriculas({ params, searchParams }: PageProps<"/s/[slug]/admin/matriculas">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams;
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR(), f = ["renovar", "canceladas"].includes(one(sp.f)) ? one(sp.f) : "";
  const all = await allRows<E>((x, y) => supabase.from("enrollments").select("id, student_id, plan_name, price_cents, starts_on, ends_on, auto_renew, status, canceled_on, cancel_reason, students(name, phone)").eq("system_id", s.id).order("ends_on").order("id").range(x, y));
  const active = all.filter((e) => e.status === "active"), soon = active.filter((e) => !e.auto_renew && e.ends_on <= addDays(today, 30)), off = all.filter((e) => e.status !== "active").reverse();
  const list = f === "renovar" ? soon : f === "canceladas" ? off : active;
  const t = wording(isGym(s.niche_slug)), back = `${a}/matriculas?f=${f}`;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="grid gap-4 sm:grid-cols-3">
        {[[t("Matrículas ativas"), String(active.length), `${active.filter((e) => e.auto_renew).length} renovam sozinhas`], ["Receita recorrente", brl(active.reduce((t, e) => t + e.price_cents, 0)), "Soma das mensalidades ativas"], ["Para renovar em 30 dias", String(soon.length), "Sem renovação automática"]].map(([l, v, h]) => <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>)}
      </div>
      <div className="flex flex-wrap gap-2">{([["", "Ativas"], ["renovar", "Para renovar"], ["canceladas", "Encerradas"]] as const).map(([k, l]) => <Link key={k} href={`?f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}<Link href={`${a}/alunos?f=sem`} className="btn-outline py-1.5">{t("+ Matricular aluno")}</Link></div>
      <div className="card divide-y divide-slate-100 p-0">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Nada por aqui.</p>}
        {list.map((e) => {
          const d = diffDays(e.ends_on, today);
          return (
            <div key={e.id} className="flex flex-wrap items-center gap-3 p-3 sm:px-5">
              <Link href={`${a}/alunos/${e.student_id}?aba=matricula`} className="min-w-40 flex-1"><p className="truncate font-semibold">{e.students?.name}</p><p className="text-xs text-slate-500">{e.plan_name} · {brl(e.price_cents)}/mês · {br(e.starts_on)} a {br(e.canceled_on ?? e.ends_on)}{e.cancel_reason ? ` · ${e.cancel_reason}` : ""}</p></Link>
              {e.status === "active" ? <span className={`badge ${e.auto_renew ? "bg-green-100 text-green-700" : d <= 15 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{e.auto_renew ? "Renova sozinho" : d < 0 ? "Venceu" : `Acaba em ${d} dias`}</span> : <span className="badge bg-slate-100 text-slate-500">{e.status === "canceled" ? "Cancelada" : "Encerrada"}</span>}
              {e.status === "active" && !e.auto_renew && <>
                <WhatsAppButton compact label="Chamar para renovar" href={waLink(e.students?.phone, `Oi, ${firstName(e.students?.name ?? "")}! Seu plano ${e.plan_name} na ${s.name} vai até ${br(e.ends_on)}. Bora renovar? 💪`)} />
                <form action={renew}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={e.id} /><button className="btn px-3 py-1.5 text-xs">Renovar</button></form></>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
