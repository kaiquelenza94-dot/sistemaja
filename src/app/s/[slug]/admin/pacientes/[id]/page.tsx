import Link from "next/link";
import { notFound } from "next/navigation";
import { asAppts, clinicAccess, clinicSettings, loadStaff } from "@/lib/clinica-dados";
import { APPT_COLS, age, apptState, cpfMask, healthAlerts, healthQuestions, visitLabel, type Doc } from "@/lib/clinica";
import { mergePatients, recordConsent, savePatient, saveHealthForm, shareFile } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { br, firstName } from "@/lib/estudio";
import { brl, dateTime } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import AnamnesisField from "@/components/estetica/AnamnesisField";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import Documents from "@/components/clinica/Documents";
import FileUpload from "@/components/clinica/FileUpload";
import PatientPicker from "@/components/clinica/PatientPicker";
import Records from "@/components/clinica/Records";
import ToothChart from "@/components/clinica/ToothChart";
import { Empty, Field, Hidden, small } from "@/components/clinica/bits";

/** Ficha do paciente. Cadastro e consultas para a equipe; abas clínicas só para quem atende, com registro de acesso. */
export default async function Paciente({ params, searchParams }: PageProps<"/s/[slug]/admin/pacientes/[id]">) {
  const { slug, id } = await params, sp = await searchParams;
  const c = await clinicAccess(slug, ["medico", "recepcao", "financeiro"]);
  const { s, a, supabase } = c;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [{ data: p }, st, { data: sees }] = await Promise.all([
    supabase.from("patients").select("*, clinic_insurers(name), professionals(name)").eq("system_id", s.id).eq("id", id).maybeSingle(),
    clinicSettings(supabase, s.id), c.doctor ? supabase.rpc("clinic_sees", { pid: id }) : Promise.resolve({ data: false }),
  ]);
  if (!p) notFound();
  const clinical: [string, string][] = sees ? [["prontuario", "Prontuário"], ["anamnese", "Anamnese"], ["documentos", "Receitas e exames"], ["arquivos", "Arquivos"], ...(st.kind === "odonto" ? [["odontograma", "Odontograma"] as [string, string]] : [])] : [];
  const tabs: [string, string][] = [...clinical, ["consultas", "Consultas"], ["cadastro", "Cadastro"]];
  const want = one(sp.aba), tab = tabs.some(([k]) => k === want) ? want : tabs[0][0], visit = one(sp.consulta), here = `${a}/pacientes/${id}?aba=${tab}${visit ? `&consulta=${visit}` : ""}`;
  if (clinical.some(([k]) => k === tab)) await supabase.rpc("clinic_log", { p_patient: id, p_action: `Abriu: ${tabs.find(([k]) => k === tab)![1]}` });
  const { data: an } = sees ? await supabase.from("clinic_anamnesis").select("*").eq("patient_id", id).maybeSingle() : { data: null };
  const answers = (an?.answers ?? {}) as Record<string, string>, alerts = healthAlerts(answers), invite = `${systemUrl(s.slug)}/ativar?c=${p.invite_token}`, edit = c.can(["medico", "recepcao"]);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Link href={`${a}/pacientes`} className="text-sm text-slate-500 hover:underline">← Pacientes</Link>
      <div className="card flex flex-wrap items-center gap-4">
        <span className="brand-grad flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white">{p.name[0]?.toUpperCase()}</span>
        <div className="min-w-0 flex-1"><h2 className="truncate text-xl font-bold text-slate-900">{p.social_name || p.name}</h2><p className="text-sm text-slate-500">{[age(p.birthday), p.clinic_insurers?.name ?? "Particular", p.phone, p.professionals?.name && `atendido por ${p.professionals.name}`].filter(Boolean).join(" · ")}</p>
          {alerts.length > 0 && <p className="mt-1 flex flex-wrap gap-1.5">{alerts.map((x) => <span key={x} className="badge bg-red-100 text-red-700">⚠️ {x}</span>)}</p>}</div>
        <div className="flex flex-wrap items-center gap-2">{edit && p.active && <Link href={`${a}/agenda?paciente=${id}`} className="btn py-2">Marcar consulta</Link>}<WhatsAppButton href={waLink(p.phone, `Olá, ${firstName(p.name)}! Aqui é da ${s.name}. `)} /></div>
      </div>
      {!sees && c.can(["medico"]) && <div className="card flex flex-wrap items-center justify-between gap-3 border-amber-300 py-3 text-sm"><span>🔒 {c.doctor ? "Esse paciente é acompanhado por outro profissional. O prontuário abre para você depois que houver uma consulta sua com ele." : "O prontuário é sigiloso e só abre para quem atende pacientes. Você também atende? Ligue a sua conta ao seu nome em Equipe."}</span>{!c.doctor && <Link href={`${a}/equipe`} className="btn-outline py-1.5">Abrir Equipe</Link>}</div>}
      <div className="flex gap-2 overflow-x-auto pb-1">{tabs.map(([k, l]) => <Link key={k} href={`${a}/pacientes/${id}?aba=${k}${visit ? `&consulta=${visit}` : ""}`} className={`shrink-0 ${tab === k ? "btn py-1.5" : "btn-outline py-1.5"}`}>{l}</Link>)}</div>

      {tab === "prontuario" && <Records c={c} patient={{ id, name: p.name }} visit={visit} back={here} sp={sp} />}
      {tab === "documentos" && <Documents c={c} patient={{ id, name: p.name, phone: p.phone, user: !!p.user_id }} visit={visit} back={here} sp={sp} alerts={alerts} />}
      {tab === "anamnese" && <form action={saveHealthForm} className="card space-y-3"><Hidden v={{ system_id: s.id, patient_id: id, back: here }} /><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Anamnese</h3><p className="text-xs text-slate-500">{an ? `Última atualização em ${dateTime(an.updated_at)}, ${an.filled_by === "paciente" ? "pelo próprio paciente" : "por quem atende"}` : "Ainda não preenchida"}</p></div>
        {!an && <p className="text-sm text-slate-500">O paciente pode preencher pelo site, em Ficha de saúde, antes da consulta.</p>}
        <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">{healthQuestions(st.kind, (await supabase.from("systems").select("anamnesis_questions").eq("id", s.id).single()).data?.anamnesis_questions).map((q) => <AnamnesisField key={q.key} q={q} answers={answers} />)}</div><button className="btn">Salvar anamnese</button></form>}
      {tab === "arquivos" && <Files />}
      {tab === "odontograma" && <ToothChart systemId={s.id} patientId={id} back={here} marks={((await supabase.from("clinic_teeth").select("tooth, mark, note, created_at, professionals(name)").eq("patient_id", id).order("created_at", { ascending: false }).limit(1000)).data ?? []).map((m) => ({ tooth: m.tooth, mark: m.mark, note: m.note, when: dateTime(m.created_at), who: (m.professionals as unknown as { name: string }).name }))} />}
      {tab === "consultas" && <Visits />}
      {tab === "cadastro" && <Register />}
    </div>
  );

  async function Files() {
    const { data: files } = await supabase.from("clinic_files").select("*").eq("patient_id", id).order("created_at", { ascending: false }).limit(200);
    const signed = files?.length ? (await supabase.storage.from("exames-pacientes").createSignedUrls(files.map((f) => f.path), 600)).data : [];
    const url = new Map((signed ?? []).map((x) => [x.path ?? "", x.signedUrl]));
    return <div className="space-y-4"><FileUpload systemId={s.id} patientId={id} fromPatient={false} /><div className="card divide-y divide-slate-100 p-0">{!files?.length && <Empty>Nenhum exame ou laudo guardado.</Empty>}{files?.map((f) => <div key={f.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className="min-w-40 flex-1"><b>{f.title}</b><span className="block text-xs text-slate-500">{dateTime(f.created_at)} · {f.from_patient ? "enviado pelo paciente" : "enviado pela equipe"}</span></span>
      {url.get(f.path) && <a href={url.get(f.path) ?? undefined} target="_blank" rel="noopener" className="btn-outline px-3 py-1.5 text-xs">Abrir</a>}{!f.from_patient && <form action={shareFile}><Hidden v={{ system_id: s.id, id: f.id, shared: f.shared ? 0 : 1, back: here }} /><button className={small}>{f.shared ? "Esconder do paciente" : "Liberar para o paciente"}</button></form>}</div>)}</div></div>;
  }
  async function Visits() {
    const [{ data: rows }, { data: docs }] = await Promise.all([supabase.from("appointments").select(APPT_COLS).eq("patient_id", id).order("starts_at", { ascending: false }).limit(200), sees ? supabase.from("clinic_docs").select("appointment_id, kind").eq("patient_id", id) : Promise.resolve({ data: [] as Pick<Doc, "kind">[] })]);
    const list = asAppts(rows), done = list.filter((x) => x.status === "done"), n = (docs ?? []).length;
    return <div className="space-y-4"><div className="card flex flex-wrap gap-x-8 gap-y-2 text-sm">{[["Consultas feitas", String(done.length)], ["Faltas", String(list.filter((x) => x.status === "no_show").length)], ...(c.can(["recepcao", "financeiro"]) ? [["Pago pelo paciente", brl(list.reduce((t, x) => t + (x.paid_cents ?? 0), 0))]] : []), ...(sees ? [["Documentos emitidos", String(n)]] : [])].map(([l, v]) => <span key={l}><span className="text-slate-500">{l}: </span><b>{v}</b></span>)}</div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhuma consulta ainda.</Empty>}{list.map((x) => { const [t, tone] = apptState(x); return <div key={x.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className="min-w-48 flex-1"><b>{dateTime(x.starts_at)}</b> · {visitLabel(x.visit_kind)}<span className="block text-xs text-slate-500">{[x.services?.name, x.professionals?.name, x.online ? "Teleconsulta" : x.clinic_units?.name, x.clinic_insurers?.name ?? "Particular"].filter(Boolean).join(" · ")}</span></span><span className={`badge ${tone}`}>{t}</span><Link href={`${a}/agenda?dia=${new Date(x.starts_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}&pro=todos`} className={small}>Ver na agenda</Link></div>; })}</div></div>;
  }
  async function Register() {
    const [{ data: insurers }, staff] = await Promise.all([supabase.from("clinic_insurers").select("id, name, active").eq("system_id", s.id).order("name"), loadStaff(supabase, s.id)]);
    return <div className="space-y-4">
      <form action={savePatient} className="card grid gap-3 sm:grid-cols-3"><Hidden v={{ system_id: s.id, id, back: here, full: 1 }} /><h3 className="font-bold sm:col-span-3">Dados do paciente</h3>
        <Field label="Nome completo"><input name="name" defaultValue={p.name} required className="input" /></Field><Field label="Nome social"><input name="social_name" defaultValue={p.social_name ?? ""} className="input" /></Field><Field label="Nascimento"><input type="date" name="birthday" defaultValue={p.birthday ?? ""} className="input" /></Field>
        <Field label="CPF"><input name="cpf" defaultValue={cpfMask(p.cpf)} className="input" /></Field><Field label="Sexo"><select name="sex" defaultValue={p.sex ?? ""} className="input"><option value="">Não informado</option><option value="F">Feminino</option><option value="M">Masculino</option><option value="outro">Outro</option></select></Field><Field label="WhatsApp"><input name="phone" defaultValue={p.phone ?? ""} className="input" /></Field>
        <Field label="E-mail"><input type="email" name="email" defaultValue={p.email ?? ""} className="input" /></Field><Field label="Endereço" className="sm:col-span-2"><input name="address" defaultValue={p.address ?? ""} className="input" /></Field>
        <Field label="Convênio"><select name="insurer_id" defaultValue={p.insurer_id ?? ""} className="input"><option value="">Particular</option>{(insurers ?? []).filter((i) => i.active || i.id === p.insurer_id).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field><Field label="Carteirinha"><input name="card_number" defaultValue={p.card_number ?? ""} className="input" /></Field><Field label="Validade da carteirinha"><input type="date" name="card_valid" defaultValue={p.card_valid ?? ""} className="input" /></Field>
        <Field label="Responsável (menor de idade)"><input name="guardian_name" defaultValue={p.guardian_name ?? ""} className="input" /></Field><Field label="CPF do responsável"><input name="guardian_cpf" defaultValue={cpfMask(p.guardian_cpf)} className="input" /></Field><Field label="Profissional que acompanha"><select name="professional_id" defaultValue={p.professional_id ?? ""} className="input"><option value="">Nenhum fixo</option>{staff.filter((x) => x.job === "medico" && (x.active || x.id === p.professional_id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Recado para a recepção (não escreva dados de saúde aqui)" className="sm:col-span-3"><textarea name="notes" defaultValue={p.notes ?? ""} rows={2} className="input" /></Field>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="reminders_ok" defaultChecked={p.reminders_ok} /> Aceita receber confirmações e lembretes</label><Field label="Situação"><select name="active" defaultValue={p.active ? "on" : "off"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></Field>
        {edit && <div className="self-end sm:text-right"><button className="btn">Salvar cadastro</button></div>}</form>
      {edit && <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3"><h3 className="font-bold">Termo de privacidade (LGPD)</h3>{p.consent_at ? <p className="text-sm text-green-700">✅ Autorizado por {p.consent_name} em {dateTime(p.consent_at)}.</p> : <><p className="text-sm text-slate-500">{st.privacy_text}</p><form action={recordConsent} className="flex flex-wrap gap-2"><Hidden v={{ system_id: s.id, id, back: here }} /><input name="consent_name" defaultValue={p.guardian_name || p.name} aria-label="Quem autorizou" className="input flex-1" /><button className="btn">Registrar autorização</button></form></>}</div>
        <div className="card space-y-3"><h3 className="font-bold">Acesso do paciente ao site</h3>{p.user_id ? <p className="text-sm text-green-700">✅ {firstName(p.name)} já usa o site para marcar consultas e ver receitas.</p> : <><p className="text-sm text-slate-500">Envie o convite: a conta que abrir o link fica ligada a esse cadastro. Mande só para o próprio paciente ou responsável.</p><div className="flex flex-wrap gap-2"><CopyButton text={invite} label="Copiar convite" /><WhatsAppButton label="Enviar convite" href={waLink(p.phone, `Olá, ${firstName(p.name)}! Esse é o seu acesso na ${s.name}, para marcar consultas e ver seus documentos: ${invite}`)} /></div></>}</div>
        <form action={mergePatients} className="card space-y-3 lg:col-span-2"><Hidden v={{ system_id: s.id, id, back: here }} /><h3 className="font-bold">Cadastro repetido?</h3><p className="text-sm text-slate-500">Escolha o outro cadastro da mesma pessoa. As consultas e o prontuário dele passam para este, e o outro fica inativo.</p><div className="grid gap-2 sm:grid-cols-[1fr_auto]"><PatientPicker systemId={s.id} name="dup" /><ConfirmButton message="Juntar os dois cadastros? Isso não pode ser desfeito." className="btn-outline">Juntar neste cadastro</ConfirmButton></div></form>
      </div>}
      <p className="text-center text-xs text-slate-400">Cadastrado em {br(new Date(p.created_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}.</p>
    </div>;
  }
}
