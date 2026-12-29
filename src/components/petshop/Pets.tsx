import Link from "next/link";
import { notFound } from "next/navigation";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import { deletePetPhoto, deleteRecord, deleteVaccine, deleteWeight, savePet, saveRecord, saveWeight } from "@/lib/actions/petshop";
import { allRows } from "@/lib/estudio-dados";
import { br, brShort, firstName } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, dateTime, todayBR } from "@/lib/format";
import { petAdmin, petSettings, signPhotos, type SP } from "@/lib/petshop-dados";
import { dueState, kg, labelOf, petAge, RECORD_KINDS, SEXES, SIZES, SPECIES, STAY, type Pet, type StayStatus, type Vaccine } from "@/lib/petshop";
import { AreaChart } from "@/components/charts";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import { Empty, Field, Hidden, Options, PetAlerts, PetAvatar, petLine, Photo, small } from "./bits";
import PetForm from "./PetForm";
import PhotoUpload from "./PhotoUpload";
import VaccineForm from "./VaccineForm";

const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export async function PetList({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), q = plain(one(sp.q).trim()), f = one(sp.f), today = todayBR();
  const [all, { data: tutors }] = await Promise.all([
    allRows<Pet & { pet_tutors: { name: string; phone: string | null } | null }>((x, y) => supabase.from("pets").select("*, pet_tutors(name, phone)").eq("system_id", s.id).order("name").order("id").range(x, y)),
    allRows<{ id: string; name: string; phone: string | null }>((x, y) => supabase.from("pet_tutors").select("id, name, phone").eq("system_id", s.id).order("name").order("id").range(x, y)).then((data) => ({ data })),
  ]);
  const list = all.filter((p) => (f === "inativos" ? p.status !== "ativo" : p.status === "ativo" && (!f || p.species === f)) && (!q || plain(`${p.name} ${p.breed ?? ""} ${p.pet_tutors?.name ?? ""} ${p.microchip ?? ""}`).includes(q)));
  const photos = await signPhotos(supabase, list.slice(0, 120).map((p) => p.photo_path)), tab = (k: string, l: string) => <Link key={k} href={`${a}/pets?${new URLSearchParams({ ...(k ? { f: k } : {}), ...(q ? { q: one(sp.q) } : {}) })}`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${f === k ? "brand-bg text-white" : "border border-slate-200"}`}>{l}</Link>;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <details className="card" open={!!sp.novo || !!sp.erro}><summary className="cursor-pointer font-bold">+ Novo pet</summary>
        {!tutors.length ? <p className="mt-3 text-sm text-slate-500">Cadastre o <Link href={`${a}/clientes?novo=1`} className="brand-text underline">tutor</Link> primeiro. O pet pode ir junto no mesmo cadastro.</p> : <form action={savePet} className="mt-4 space-y-3"><Hidden v={{ system_id: s.id, to: `${a}/pets`, back: `${a}/pets` }} />
          <Field label="Tutor"><select name="tutor_id" required defaultValue={one(sp.tutor)} className="input"><option value="">Escolha</option>{tutors.map((t) => <option key={t.id} value={t.id}>{t.name}{t.phone ? ` · ${t.phone}` : ""}</option>)}</select></Field><PetForm staff /><button className="btn">Cadastrar pet</button></form>}</details>
      <form className="flex gap-2">{f && <input type="hidden" name="f" value={f} />}<input name="q" defaultValue={one(sp.q)} aria-label="Buscar" placeholder="Buscar por pet, raça, tutor ou microchip" className="input" /><button className="btn-outline">Buscar</button></form>
      <div className="flex flex-wrap gap-2">{tab("", "Todos")}{SPECIES.map(([k, l]) => tab(k, k === "outro" ? "Outros" : `${l}s`))}{tab("inativos", "Inativos")}</div>
      {!list.length ? <div className="card"><Empty>{q || f ? "Nenhum pet com esse filtro." : "Cadastre o primeiro pet acima."}</Empty></div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.slice(0, 120).map((p) => <Link key={p.id} href={`${a}/pets/${p.id}`} className="card flex items-center gap-3 p-4"><PetAvatar url={photos.get(p.photo_path ?? "")} species={p.species} name={p.name} size={56} /><div className="min-w-0"><p className="truncate font-bold">{p.name}{p.temperament !== "tranquilo" && " ⚠️"}</p><p className="truncate text-sm text-slate-500">{[petLine(p), petAge(p.birthday, today)].filter(Boolean).join(" · ")}</p><p className="truncate text-xs text-slate-400">{p.pet_tutors?.name}</p></div></Link>)}</div>}
      {list.length > 120 && <p className="text-center text-sm text-slate-500">Mostrando 120 de {list.length}. Use a busca para achar os outros.</p>}
    </div>
  );
}

type Rec = { id: string; professional_id: string | null; kind: string; occurred_on: string; complaint: string | null; weight_kg: number | null; temperature: number | null; findings: string | null; diagnosis: string | null; conduct: string | null; prescription: string | null; return_on: string | null; shared: boolean; professionals: { name: string } | null };
const PARTS: [keyof Rec, string][] = [["complaint", "Queixa"], ["findings", "Exame físico"], ["diagnosis", "Diagnóstico"], ["conduct", "Conduta"], ["prescription", "Receita"]];

export async function PetFile({ slug, id, sp }: { slug: string; id: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), today = todayBR();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("pets").select("*, pet_tutors(id, name, phone, address)").eq("system_id", s.id).eq("id", id).maybeSingle(), pet = data as (Pet & { pet_tutors: { id: string; name: string; phone: string | null } }) | null;
  if (!pet) notFound();
  const cfg = await petSettings(supabase, s.id), tabs: [string, string][] = [["", "Ficha"], ["vacinas", "Vacinas"], ...(cfg.vet_enabled ? [["vet", "Veterinário"] as [string, string]] : []), ["peso", "Peso"], ["fotos", "Fotos"], ["historico", "Histórico"]], t = tabs.some(([k]) => k === one(sp.t)) ? one(sp.t) : "";
  const url = `${a}/pets/${pet.id}`, back = t ? `${url}?t=${t}` : url;
  const [{ data: vac }, { data: weights }, { data: pics }, { data: recs }, { data: visits }, { data: stays }, { data: pros }, { data: staff }] = await Promise.all([
    supabase.from("pet_vaccines").select("*").eq("pet_id", pet.id).order("applied_on", { ascending: false }).order("id"),
    supabase.from("pet_weights").select("id, measured_on, weight_kg").eq("pet_id", pet.id).order("measured_on"),
    t === "fotos" ? supabase.from("pet_photos").select("id, kind, path, caption, taken_on").eq("pet_id", pet.id).order("taken_on", { ascending: false }).order("created_at", { ascending: false }).limit(60) : Promise.resolve({ data: [] }),
    t === "vet" ? supabase.from("pet_records").select("*, professionals(name)").eq("pet_id", pet.id).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    t === "historico" ? supabase.from("pet_visits").select("appointment_id, intake, team_notes, appointments!inner(starts_at, status, paid_cents, services(name), professionals(name))").eq("pet_id", pet.id).order("appointments(starts_at)", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    t === "historico" ? supabase.from("pet_stays").select("id, starts_on, ends_on, status, paid_cents, pet_rooms(name)").eq("pet_id", pet.id).order("starts_on", { ascending: false }) : Promise.resolve({ data: [] }),
    t === "vet" ? supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name") : Promise.resolve({ data: [] }),
    t === "vet" ? supabase.from("pet_staff").select("professional_id, job, crmv, crmv_uf").eq("system_id", s.id) : Promise.resolve({ data: [] }),
  ]);
  const photos = await signPhotos(supabase, [pet.photo_path, ...(pics ?? []).map((p) => p.path)]), w = (weights ?? []) as { id: string; measured_on: string; weight_kg: number }[], vacs = (vac ?? []) as Vaccine[], records = (recs ?? []) as unknown as Rec[], editing = records.find((r) => r.id === one(sp.editar));
  const vets = (pros ?? []).filter((p) => staff?.some((x) => x.professional_id === p.id && x.job === "vet")), sign = vets.length ? vets : pros ?? [], late = vacs.filter((v, i) => v.next_on && v.next_on < today && !vacs.slice(0, i).some((x) => x.kind === v.kind && (v.kind !== "vacina" || plain(x.name) === plain(v.name))));
  const hist = [...((visits ?? []) as unknown as { appointment_id: string; intake: Record<string, string>; team_notes: string | null; appointments: { starts_at: string; status: string; paid_cents: number | null; services: { name: string } | null; professionals: { name: string } | null } }[]).map((v) => ({ key: v.appointment_id, at: v.appointments.starts_at, title: v.appointments.services?.name ?? "Atendimento", sub: [dateTime(v.appointments.starts_at), v.appointments.professionals?.name, v.team_notes].filter(Boolean).join(" · "), cents: v.appointments.paid_cents, tag: { confirmed: "Marcado", done: "Atendido", canceled: "Cancelado", no_show: "Faltou" }[v.appointments.status] ?? "" })),
    ...((stays ?? []) as unknown as { id: string; starts_on: string; ends_on: string; status: StayStatus; paid_cents: number | null; pet_rooms: { name: string } | null }[]).map((x) => ({ key: x.id, at: `${x.starts_on}T12:00:00Z`, title: `Hospedagem · ${x.pet_rooms?.name}`, sub: `${br(x.starts_on)} a ${br(x.ends_on)}`, cents: x.paid_cents, tag: STAY[x.status][0] }))].sort((x, y) => y.at.localeCompare(x.at));
  return (
    <div className="space-y-5">
      <Link href={`${a}/pets`} className="text-sm text-slate-500 hover:underline">← Pets</Link>
      <Flash sp={sp} />
      <div className="card flex flex-wrap items-center gap-5">
        <PetAvatar url={photos.get(pet.photo_path ?? "")} species={pet.species} name={pet.name} size={96} />
        <div className="min-w-0 flex-1 basis-60 space-y-1"><h2 className="text-2xl font-bold">{pet.name}{pet.status !== "ativo" && <span className="badge ml-2 bg-slate-100 text-slate-500">{pet.status}</span>}</h2>
          <p className="text-sm text-slate-500">{[petLine(pet), labelOf(SEXES, pet.sex), pet.neutered && "castrado(a)", petAge(pet.birthday, today), kg(pet.weight_kg)].filter(Boolean).join(" · ")}</p>
          <p className="text-sm">Tutor: <Link href={`${a}/clientes/${pet.pet_tutors.id}`} className="font-semibold brand-text">{pet.pet_tutors.name}</Link></p><PetAlerts pet={pet} /><PhotoUpload systemId={s.id} petId={pet.id} mode="perfil" label={pet.photo_path ? "Trocar foto" : "Pôr foto"} /></div>
        <div className="flex flex-wrap gap-2">{pet.status === "ativo" && <Link href={`${a}/agenda?pet=${pet.id}#marcar`} className="btn">Marcar horário</Link>}<WhatsAppButton href={waLink(pet.pet_tutors.phone, `Olá, ${firstName(pet.pet_tutors.name)}! Aqui é da ${s.name}, sobre ${pet.name}. `)} /></div>
      </div>
      {late.length > 0 && t !== "vacinas" && pet.status === "ativo" && <Link href={`${url}?t=vacinas`} className="card block border-red-300 py-3 text-sm text-red-600">💉 {late.map((v) => v.name).join(", ")}: dose vencida. Ver a carteirinha.</Link>}
      <nav className="flex gap-2 overflow-x-auto pb-1">{tabs.map(([k, l]) => <Link key={k} href={k ? `${url}?t=${k}` : url} aria-current={t === k ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${t === k ? "brand-bg text-white" : "border border-slate-200"}`}>{l}</Link>)}</nav>

      {t === "" && <form action={savePet} className="card space-y-4"><Hidden v={{ system_id: s.id, id: pet.id, back }} /><PetForm pet={pet} staff /><button className="btn">Salvar ficha</button></form>}

      {t === "vacinas" && <>
        <div className="card"><h3 className="mb-3 font-bold">Anotar vacina, vermífugo ou antipulgas</h3><VaccineForm systemId={s.id} petId={pet.id} back={back} today={today} /></div>
        <div className="card p-0"><div className="flex items-center justify-between p-4 pb-2"><h3 className="font-bold">Carteirinha de {pet.name}</h3>{vacs.length > 0 && <a href={`${a.replace(/\/admin$/, "")}/imprimir/petshop?carteirinha=${pet.id}`} target="_blank" className={small}>Imprimir</a>}</div>
          {!vacs.length && <Empty>Nada anotado ainda.</Empty>}
          <div className="divide-y divide-slate-100">{vacs.map((v) => { const d = dueState(v.next_on, today), old = vacs.slice(0, vacs.indexOf(v)).some((x) => x.kind === v.kind && (v.kind !== "vacina" || plain(x.name) === plain(v.name))); return <div key={v.id} className="flex flex-wrap items-center gap-3 p-4 text-sm"><div className="min-w-0 flex-1 basis-52"><p className="font-semibold">{v.name}{v.outside && <span className="badge ml-2 bg-slate-100 text-slate-500">feita fora</span>}</p><p className="text-slate-500">{[`em ${br(v.applied_on)}`, v.next_on && `próxima ${br(v.next_on)}`, v.lab, v.lot && `lote ${v.lot}`, v.vet_name].filter(Boolean).join(" · ")}</p></div>{old ? <span className="badge bg-slate-100 text-slate-500">Já renovada</span> : d && <span className={`badge ${d[1]}`}>{d[0]}</span>}<form action={deleteVaccine}><Hidden v={{ system_id: s.id, id: v.id, back }} /><ConfirmButton message={`Apagar ${v.name} de ${br(v.applied_on)}?`}>Apagar</ConfirmButton></form></div>; })}</div></div>
      </>}

      {t === "vet" && <>
        <details className="card" key={editing?.id ?? "novo"} open={!!editing || !!sp.erro || !records.length}><summary className="cursor-pointer font-bold">{editing ? `Editar o atendimento de ${br(editing.occurred_on)}` : "+ Novo atendimento veterinário"}</summary>
          <form action={saveRecord} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Hidden v={{ system_id: s.id, pet_id: pet.id, back, ...(editing ? { id: editing.id } : {}) }} />
            <Field label="Tipo"><select name="kind" defaultValue={editing?.kind} className="input"><Options list={RECORD_KINDS} /></select></Field><Field label="Data"><input type="date" name="occurred_on" max={today} defaultValue={editing?.occurred_on ?? today} className="input" /></Field>
            <Field label="Peso (kg)"><input name="weight_kg" inputMode="decimal" defaultValue={editing?.weight_kg ?? ""} className="input" /></Field><Field label="Temperatura (°C)"><input name="temperature" inputMode="decimal" defaultValue={editing?.temperature ?? ""} placeholder="38,5" className="input" /></Field>
            <Field label="Veterinário(a)" className="sm:col-span-2"><select name="professional_id" defaultValue={editing?.professional_id ?? sign[0]?.id ?? ""} className="input"><option value="">Não informar</option>{sign.map((p) => { const r = staff?.find((x) => x.professional_id === p.id); return <option key={p.id} value={p.id}>{p.name}{r?.crmv ? ` · CRMV ${[r.crmv, r.crmv_uf].filter(Boolean).join("/")}` : ""}</option>; })}</select></Field><Field label="Retorno" className="sm:col-span-2"><input type="date" name="return_on" defaultValue={editing?.return_on ?? ""} className="input" /></Field>
            {([["complaint", "Queixa do tutor"], ["findings", "Exame físico"], ["diagnosis", "Diagnóstico"], ["conduct", "Conduta e orientações"]] as const).map(([k, l]) => <Field key={k} label={l} className="sm:col-span-2"><textarea name={k} rows={3} defaultValue={editing?.[k] ?? ""} className="input" /></Field>)}
            <Field label="Receita (sai na impressão, com o nome e o CRMV)" className="sm:col-span-2 lg:col-span-4"><textarea name="prescription" rows={4} defaultValue={editing?.prescription ?? ""} placeholder={"Um remédio por linha, com dose, horário e quantos dias"} className="input" /></Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3"><input type="checkbox" name="shared" defaultChecked={editing?.shared ?? true} /> Mostrar ao tutor no site o diagnóstico, a conduta e a receita</label><button className="btn">Salvar atendimento</button></form></details>
        {!records.length && <div className="card"><Empty>Nenhum atendimento veterinário ainda.</Empty></div>}
        {records.map((r) => <div key={r.id} className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{labelOf(RECORD_KINDS, r.kind)} · {br(r.occurred_on)}</h3><div className="flex flex-wrap gap-2">{r.prescription && <a href={`${a.replace(/\/admin$/, "")}/imprimir/petshop?receita=${r.id}`} target="_blank" className={small}>Imprimir receita</a>}{r.prescription && <WhatsAppButton label="Avisar tutor" href={r.shared ? waLink(pet.pet_tutors.phone, `Olá, ${firstName(pet.pet_tutors.name)}! A receita e as orientações de ${pet.name} já estão na sua área: ${systemUrl(s.slug)}/meus-pets/${pet.id}`) : null} />}<Link href={`${url}?t=vet&editar=${r.id}`} className={small}>Editar</Link><form action={deleteRecord}><Hidden v={{ system_id: s.id, id: r.id, back }} /><ConfirmButton message="Apagar este atendimento do prontuário?">Apagar</ConfirmButton></form></div></div>
          <p className="text-sm text-slate-500">{[r.professionals?.name, r.weight_kg && kg(r.weight_kg), r.temperature && `${String(r.temperature).replace(".", ",")} °C`, r.return_on && `retorno em ${br(r.return_on)}`, r.shared ? "tutor vê" : "só a equipe vê"].filter(Boolean).join(" · ")}</p>
          {PARTS.filter(([k]) => r[k]).map(([k, l]) => <div key={k} className="text-sm"><b>{l}</b><p className="whitespace-pre-line text-slate-600">{String(r[k])}</p></div>)}</div>)}
      </>}

      {t === "peso" && <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]"><div className="card"><h3 className="font-bold">Evolução do peso</h3>{w.length < 2 ? <p className="py-6 text-sm text-slate-500">O gráfico aparece com duas pesagens.</p> : <><p className="mt-1 text-3xl font-bold">{kg(w.at(-1)!.weight_kg)}</p><AreaChart values={w.map((x) => Number(x.weight_kg))} labels={w.length > 5 ? [w[0], w[Math.floor(w.length / 2)], w.at(-1)!].map((x) => brShort(x.measured_on)) : w.map((x) => brShort(x.measured_on))} /></>}</div>
        <div className="card space-y-3"><form action={saveWeight} className="flex items-end gap-2"><Hidden v={{ system_id: s.id, pet_id: pet.id, back }} /><Field label="Data"><input type="date" name="measured_on" max={today} defaultValue={today} className="input" /></Field><Field label="Peso (kg)"><input name="weight_kg" inputMode="decimal" required className="input" /></Field><button className="btn">Anotar</button></form>
          {[...w].reverse().slice(0, 30).map((x) => <div key={x.id} className="flex items-center justify-between border-t border-slate-100 pt-2 text-sm"><span>{br(x.measured_on)}</span><b>{kg(x.weight_kg)}</b><form action={deleteWeight}><Hidden v={{ system_id: s.id, id: x.id, pet_id: pet.id, back }} /><button className={small}>Apagar</button></form></div>)}</div></div>}

      {t === "fotos" && <div className="card space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold">Antes e depois</h3><PhotoUpload systemId={s.id} petId={pet.id} mode="banho" /></div><p className="text-sm text-slate-500">{pet.photo_ok ? "O tutor autorizou usar as fotos na divulgação." : "O tutor ainda não autorizou usar as fotos na divulgação. Elas aparecem só para ele e para a equipe."}</p>
        {!pics?.length ? <Empty>Nenhuma foto ainda.</Empty> : <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{pics.map((p) => <figure key={p.id} className="space-y-1.5"><Photo src={photos.get(p.path)} alt={`${pet.name}, ${p.kind}`} /><figcaption className="flex items-center justify-between text-xs text-slate-500"><span>{p.kind === "antes" ? "Antes" : "Depois"} · {brShort(p.taken_on)}</span><form action={deletePetPhoto}><Hidden v={{ system_id: s.id, id: p.id, back }} /><ConfirmButton message="Apagar esta foto?" className="text-red-600">Apagar</ConfirmButton></form></figcaption></figure>)}</div>}</div>}

      {t === "historico" && <div className="card divide-y divide-slate-100">{!hist.length && <Empty>Os atendimentos aparecem aqui.</Empty>}{hist.map((h) => <div key={h.key} className="flex items-center justify-between gap-3 py-3 text-sm"><div className="min-w-0"><p className="font-semibold">{h.title} <span className="badge ml-1 bg-slate-100 text-slate-600">{h.tag}</span></p><p className="text-slate-500">{h.sub}</p></div>{h.cents != null && <b>{brl(h.cents)}</b>}</div>)}</div>}
      {t === "" && <p className="text-xs text-slate-400">Porte {labelOf(SIZES, pet.size).toLowerCase()}: o preço do banho e da tosa segue esse porte.</p>}
    </div>
  );
}
