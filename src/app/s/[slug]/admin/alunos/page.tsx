import Link from "next/link";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { allRows } from "@/lib/estudio-dados";
import { GOALS, addDays, br, firstName, wording } from "@/lib/estudio";
import { isGym } from "@/lib/musculacao";
import { todayBR } from "@/lib/format";
import { saveStudent } from "@/lib/actions/estudio";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";

type St = { id: string; name: string; phone: string | null; active: boolean; user_id: string | null; professionals: { name: string } | null };

export default async function Alunos({ params, searchParams }: PageProps<"/s/[slug]/admin/alunos">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams, gym = isGym(s.niche_slug), t = wording(gym);
  const q = one(sp.q).trim().toLowerCase(), f = one(sp.f);
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR();
  const [students, enr, late, { data: pros }] = await Promise.all([
    allRows<St>((x, y) => supabase.from("students").select("id, name, phone, active, user_id, professionals(name)").eq("system_id", s.id).order("name").order("id").range(x, y)),
    allRows<{ student_id: string; plan_name: string; ends_on: string }>((x, y) => supabase.from("enrollments").select("student_id, plan_name, ends_on").eq("system_id", s.id).eq("status", "active").order("id").range(x, y)),
    allRows<{ student_id: string }>((x, y) => supabase.from("tuition_charges").select("student_id").eq("system_id", s.id).eq("status", "open").lt("due_on", today).order("id").range(x, y)),
    supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
  ]);
  const plan = new Map(enr.map((e) => [e.student_id, e]));
  const owing = new Set(late.map((c) => c.student_id));
  const tests: Record<string, (x: St) => boolean> = {
    "": (x) => x.active, atraso: (x) => owing.has(x.id), sem: (x) => x.active && !plan.has(x.id), renovar: (x) => !!plan.get(x.id) && plan.get(x.id)!.ends_on <= addDays(today, 15), inativos: (x) => !x.active,
  };
  const tabs: [string, string][] = [["", "Ativos"], ["atraso", "Em atraso"], ["sem", t("Sem matrícula")], ["renovar", "Contrato acabando"], ["inativos", "Inativos"]];
  const list = students.filter((x) => (tests[f] ?? tests[""])(x) && (!q || `${x.name} ${x.phone ?? ""}`.toLowerCase().includes(q)));
  const badge = (x: St): [string, string] => owing.has(x.id) ? ["Em atraso", "bg-red-100 text-red-700"] : !plan.has(x.id) ? [t("Sem matrícula"), "bg-slate-100 text-slate-600"] : plan.get(x.id)!.ends_on < today ? ["Contrato vencido", "bg-amber-100 text-amber-700"] : ["Em dia", "bg-green-100 text-green-700"];
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <details className="card" open={students.length === 0}>
        <summary className="cursor-pointer font-bold">{t("+ Novo aluno")}</summary>
        <form action={saveStudent} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={`${a}/alunos`} /><input type="hidden" name="list" value={`${a}/alunos`} />
          <div><label className="label">Nome completo</label><input name="name" required maxLength={80} className="input" /></div>
          <div><label className="label">WhatsApp</label><input name="phone" placeholder="(11) 99999-9999" className="input" /></div>
          <div><label className="label">Nascimento</label><input type="date" name="birthday" className="input" /></div>
          <div><label className="label">Objetivo</label><select name="goal" className="input"><option value="">—</option>{GOALS.map((g) => <option key={g}>{g}</option>)}</select></div>
          {!gym && <div><label className="label">Professor responsável</label><select name="professional_id" className="input"><option value="">—</option>{(pros ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <div className="self-end"><button className="btn w-full">{t("Cadastrar aluno")}</button></div>
        </form>
      </details>
      <div className="flex flex-wrap gap-2">{tabs.map(([k, l]) => <Link key={k} href={`?f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l} <span className="opacity-70">{students.filter(tests[k]).length}</span></Link>)}</div>
      <div className="card divide-y divide-slate-100 p-0">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">{t(q ? "Nenhum aluno encontrado." : "Nenhum aluno aqui.")}</p>}
        {list.map((x) => {
          const b = badge(x), e = plan.get(x.id);
          return (
            <div key={x.id} className="flex items-center gap-3 p-3 sm:px-5">
              <span className="brand-soft brand-text hidden h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold sm:flex">{x.name[0]?.toUpperCase()}</span>
              <Link href={`${a}/alunos/${x.id}`} className="min-w-0 flex-1">
                <p className="truncate font-semibold">{x.name}</p>
                <p className="truncate text-xs text-slate-500">{[e ? `${e.plan_name} até ${br(e.ends_on)}` : null, x.professionals?.name && `Prof. ${x.professionals.name}`, x.user_id ? "usa o app" : null].filter(Boolean).join(" · ") || x.phone || "Cadastro incompleto"}</p>
              </Link>
              <span className={`badge ${b[1]}`}>{b[0]}</span>
              <WhatsAppButton compact href={waLink(x.phone, `Oi, ${firstName(x.name)}! Aqui é da ${s.name}. `)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
