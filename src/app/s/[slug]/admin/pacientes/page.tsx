import Link from "next/link";
import { clinicAccess } from "@/lib/clinica-dados";
import { allRows } from "@/lib/estudio-dados";
import { age } from "@/lib/clinica";
import { savePatient } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { br, firstName } from "@/lib/estudio";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden } from "@/components/clinica/bits";

type P = { id: string; name: string; phone: string | null; cpf: string | null; birthday: string | null; active: boolean; user_id: string | null; consent_at: string | null; notes: string | null; clinic_insurers: { name: string } | null };
const plain = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default async function Pacientes({ params, searchParams }: PageProps<"/s/[slug]/admin/pacientes">) {
  const { s, a, supabase, can } = await clinicAccess((await params).slug, ["medico", "recepcao", "financeiro"]);
  const sp = await searchParams, q = plain(one(sp.q).trim()), f = one(sp.f), pg = Math.max(1, Number(one(sp.p)) || 1), edit = can(["medico", "recepcao"]);
  const [all, { data: insurers }, last] = await Promise.all([
    allRows<P>((x, y) => supabase.from("patients").select("id, name, phone, cpf, birthday, active, user_id, consent_at, notes, clinic_insurers(name)").eq("system_id", s.id).order("name").order("id").range(x, y)),
    supabase.from("clinic_insurers").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
    allRows<{ patient_id: string; starts_at: string }>((x, y) => supabase.from("appointments").select("patient_id, starts_at").eq("system_id", s.id).eq("status", "done").order("starts_at").order("id").range(x, y)),
  ]);
  const seen = new Map(last.map((v) => [v.patient_id, v.starts_at]));
  const tests: Record<string, (p: P) => boolean> = { "": (p) => p.active, termo: (p) => p.active && !p.consent_at, repetidos: (p) => p.active && !!p.notes?.includes("Possível cadastro repetido"), inativos: (p) => !p.active };
  const digits = q.replace(/\D/g, "");
  const list = all.filter((p) => (tests[f] ?? tests[""])(p) && (!q || plain(p.name).includes(q) || (digits.length > 3 && `${p.phone?.replace(/\D/g, "") ?? ""} ${p.cpf ?? ""}`.includes(digits)))), page = list.slice((pg - 1) * 50, pg * 50);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      {edit && <details className="card" open={all.length === 0 || !!sp.erro}><summary className="cursor-pointer font-bold">+ Novo paciente</summary>
        <form action={savePatient} className="mt-4 grid gap-3 sm:grid-cols-3"><Hidden v={{ system_id: s.id, back: `${a}/pacientes`, to: `${a}/pacientes` }} />
          <Field label="Nome completo"><input name="name" required maxLength={120} className="input" /></Field><Field label="WhatsApp"><input name="phone" placeholder="(11) 99999-9999" className="input" /></Field><Field label="Nascimento"><input type="date" name="birthday" className="input" /></Field>
          <Field label="CPF"><input name="cpf" inputMode="numeric" placeholder="000.000.000-00" className="input" /></Field><Field label="Sexo"><select name="sex" className="input"><option value="">Não informado</option><option value="F">Feminino</option><option value="M">Masculino</option><option value="outro">Outro</option></select></Field>
          <Field label="Convênio"><select name="insurer_id" className="input"><option value="">Particular</option>{(insurers ?? []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
          <Field label="Número da carteirinha"><input name="card_number" className="input" /></Field><div className="self-end sm:col-span-2 sm:text-right"><button className="btn">Cadastrar paciente</button></div></form></details>}
      {edit && <div className="card flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0"><b>O paciente também pode se cadastrar sozinho</b><span className="block truncate text-slate-500">{systemUrl(s.slug)}/cadastro</span></span><CopyButton text={`${systemUrl(s.slug)}/cadastro`} label="Copiar link" /></div>}
      <div className="flex flex-wrap items-center gap-2">{[["", "Ativos"], ["termo", "Sem termo de privacidade"], ["repetidos", "Cadastros repetidos"], ["inativos", "Inativos"]].map(([k, l]) => <Link key={k} href={`?f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l} <span className="opacity-70">{all.filter(tests[k]).length}</span></Link>)}
        <form className="flex gap-2 sm:ml-auto"><input name="q" defaultValue={one(sp.q)} placeholder="Nome, telefone ou CPF" aria-label="Buscar paciente" className="input w-56 py-1.5" /><button className="btn-outline py-1.5">Buscar</button></form></div>
      <div className="card divide-y divide-slate-100 p-0">
        {!page.length && <Empty>{q ? "Nenhum paciente encontrado." : "Nenhum paciente aqui."}</Empty>}
        {page.map((p) => <div key={p.id} className="flex items-center gap-3 p-3 sm:px-5">
          <span className="brand-soft brand-text hidden h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold sm:flex">{p.name[0]?.toUpperCase()}</span>
          <Link href={`${a}/pacientes/${p.id}`} className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-xs text-slate-500">{[age(p.birthday), p.clinic_insurers?.name ?? "Particular", seen.has(p.id) ? `última consulta ${br(new Date(seen.get(p.id)!).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}` : "ainda não consultou", p.user_id && "usa o site"].filter(Boolean).join(" · ")}</p></Link>
          {!p.consent_at && p.active && <span className="badge hidden bg-amber-100 text-amber-700 sm:inline-flex">Falta o termo</span>}
          <WhatsAppButton compact href={waLink(p.phone, `Olá, ${firstName(p.name)}! Aqui é da ${s.name}. `)} />
        </div>)}
      </div>
      {list.length > 50 && <div className="flex justify-center gap-2">{pg > 1 && <Link className="btn-outline" href={`?f=${f}&q=${one(sp.q)}&p=${pg - 1}`}>← Anteriores</Link>}<span className="self-center text-sm text-slate-500">Página {pg} de {Math.ceil(list.length / 50)}</span>{pg * 50 < list.length && <Link className="btn-outline" href={`?f=${f}&q=${one(sp.q)}&p=${pg + 1}`}>Próximos →</Link>}</div>}
    </div>
  );
}
