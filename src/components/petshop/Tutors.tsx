import Link from "next/link";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import { deleteTutor, saveTutor } from "@/lib/actions/petshop";
import { cpfMask } from "@/lib/clinica";
import { allRows } from "@/lib/estudio-dados";
import { firstName, br } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, dateTime } from "@/lib/format";
import { loadPacks, petAdmin, signPhotos, type SP } from "@/lib/petshop-dados";
import { speciesEmoji, SIZES, SPECIES, type Pet, type Tutor } from "@/lib/petshop";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import { notFound } from "next/navigation";
import { Empty, Field, Hidden, Options, PetAvatar, petLine } from "./bits";

const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function TutorFields({ t }: { t?: Tutor }) {
  return <>
    <Field label="Nome do tutor"><input name="name" defaultValue={t?.name} required minLength={2} maxLength={120} className="input" /></Field>
    <Field label="WhatsApp"><input name="phone" defaultValue={t?.phone ?? ""} inputMode="tel" placeholder="(11) 99999-9999" className="input" /></Field>
    <Field label="Endereço"><input name="address" defaultValue={t?.address ?? ""} placeholder="Usado no leva e traz" className="input" /></Field>
    <Field label="Outra pessoa que pode buscar"><input name="second_contact" defaultValue={t?.second_contact ?? ""} placeholder="Nome e telefone" className="input" /></Field>
    <Field label="E-mail"><input type="email" name="email" defaultValue={t?.email ?? ""} className="input" /></Field>
    <Field label="CPF (opcional)"><input name="cpf" inputMode="numeric" defaultValue={t?.cpf ? cpfMask(t.cpf) : ""} className="input" /></Field>
  </>;
}

export async function TutorList({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), q = plain(one(sp.q).trim()), dig = q.replace(/\D/g, "");
  const all = await allRows<Tutor & { pets: { id: string; name: string; species: string; status: string }[] }>((x, y) => supabase.from("pet_tutors").select("*, pets(id, name, species, status)").eq("system_id", s.id).order("name").order("id").range(x, y));
  const list = all.filter((t) => !q || plain(`${t.name} ${t.pets.map((p) => p.name).join(" ")} ${t.email ?? ""}`).includes(q) || (dig.length >= 4 && (t.phone ?? "").replace(/\D/g, "").includes(dig)));
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <details className="card" open={!all.length || !!sp.erro || !!sp.novo}>
        <summary className="cursor-pointer font-bold">+ Novo tutor</summary>
        <form action={saveTutor} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Hidden v={{ system_id: s.id, to: `${a}/clientes`, back: `${a}/clientes` }} /><TutorFields />
          <Field label="Nome do pet"><input name="pet_name" maxLength={60} placeholder="Já cadastra junto" className="input" /></Field>
          <div className="grid grid-cols-2 gap-2"><Field label="Espécie"><select name="species" className="input"><Options list={SPECIES} /></select></Field><Field label="Porte"><select name="size" className="input"><Options list={SIZES} /></select></Field></div>
          <div className="self-end"><button className="btn w-full">Cadastrar</button></div>
        </form>
      </details>
      <form className="flex gap-2"><input name="q" defaultValue={one(sp.q)} aria-label="Buscar" placeholder="Buscar por tutor, pet ou telefone" className="input" /><button className="btn-outline">Buscar</button></form>
      <p className="text-sm text-slate-500">{list.length} {list.length === 1 ? "tutor" : "tutores"}{q ? ` para "${one(sp.q)}"` : ""}. {all.filter((t) => t.user_id).length} já {all.filter((t) => t.user_id).length === 1 ? "entrou" : "entraram"} no site.</p>
      {!list.length ? <div className="card"><Empty>{q ? "Ninguém com esse nome." : "Cadastre o primeiro tutor acima ou mande o link do site."}</Empty></div> : (
        <div className="card divide-y divide-slate-100 p-0">{list.slice(0, 300).map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-3 p-4">
            <Link href={`${a}/clientes/${t.id}`} className="min-w-0 flex-1 basis-52"><p className="font-semibold text-slate-900">{t.name}{t.user_id && <span className="badge ml-2 bg-green-100 text-green-700">no site</span>}</p><p className="text-sm text-slate-500">{t.pets.filter((p) => p.status === "ativo").map((p) => `${speciesEmoji(p.species)} ${p.name}`).join("  ") || "Sem pet cadastrado"}{t.phone ? ` · ${t.phone}` : ""}</p></Link>
            <WhatsAppButton href={waLink(t.phone, `Olá, ${firstName(t.name)}! Aqui é da ${s.name}. `)} />
          </div>))}{list.length > 300 && <p className="p-4 text-center text-sm text-slate-500">Mostrando os primeiros 300. Use a busca para achar os outros.</p>}</div>
      )}
    </div>
  );
}

export async function TutorFile({ slug, id, sp }: { slug: string; id: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("pet_tutors").select("*").eq("system_id", s.id).eq("id", id).maybeSingle(), t = data as Tutor | null;
  if (!t) notFound();
  const [{ data: petRows }, packs, { data: visits }] = await Promise.all([
    supabase.from("pets").select("*").eq("tutor_id", t.id).order("status").order("name"), loadPacks(supabase, s.id),
    supabase.from("pet_visits").select("appointment_id, pets!inner(name, tutor_id), appointments!inner(starts_at, status, paid_cents, services(name))").eq("system_id", s.id).eq("pets.tutor_id", t.id).order("appointments(starts_at)", { ascending: false }).limit(200),
  ]);
  const pets = (petRows ?? []) as Pet[], photos = await signPhotos(supabase, pets.map((p) => p.photo_path)), back = `${a}/clientes/${t.id}`, mine = packs.filter((k) => k.tutor_id === t.id);
  const hist = (visits ?? []) as unknown as { appointment_id: string; pets: { name: string }; appointments: { starts_at: string; status: string; paid_cents: number | null; services: { name: string } | null } }[], done = hist.filter((v) => v.appointments.status === "done");
  const invite = `${systemUrl(s.slug)}/ativar?c=${t.invite_token}`, st: Record<string, string> = { confirmed: "marcado", done: "atendido", canceled: "cancelado", no_show: "faltou" };
  return (
    <div className="space-y-5">
      <Link href={`${a}/clientes`} className="text-sm text-slate-500 hover:underline">← Tutores</Link>
      <Flash sp={sp} />
      <div className="card flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-2xl font-bold">{t.name}</h2><p className="text-sm text-slate-500">{[t.phone, t.address].filter(Boolean).join(" · ") || "Sem contato"}</p><p className="mt-1 text-sm text-slate-500">{done.length} {done.length === 1 ? "atendimento" : "atendimentos"} · {brl(done.reduce((x, v) => x + (v.appointments.paid_cents ?? 0), 0))}</p></div>
        <div className="flex flex-wrap items-center gap-2"><WhatsAppButton href={waLink(t.phone, `Olá, ${firstName(t.name)}! Aqui é da ${s.name}. `)} />
          {t.user_id ? <span className="badge bg-green-100 text-green-700">Usa a área do tutor</span> : <WhatsAppButton label="Convidar para o site" href={waLink(t.phone, `Olá, ${firstName(t.name)}! Agora você acompanha tudo dos seus pets na ${s.name}: carteirinha de vacina, fotos, horários e pacotes. Crie o seu acesso por este link: ${invite}`)} />}</div></div>
      <section className="space-y-3"><h3 className="font-bold">Pets</h3>
        <div className="grid gap-3 md:grid-cols-2">{pets.map((p) => <Link key={p.id} href={`${a}/pets/${p.id}`} className={`card flex items-center gap-3 p-4 ${p.status === "ativo" ? "" : "opacity-60"}`}><PetAvatar url={photos.get(p.photo_path ?? "")} species={p.species} name={p.name} size={56} /><div className="min-w-0"><p className="font-bold">{p.name}{p.status !== "ativo" && <span className="badge ml-2 bg-slate-100 text-slate-500">{p.status}</span>}</p><p className="text-sm text-slate-500">{petLine(p)}</p></div></Link>)}
          <Link href={`${a}/pets?tutor=${t.id}&novo=1`} className="card flex items-center justify-center border-dashed p-4 text-sm font-semibold brand-text">+ Adicionar pet</Link></div></section>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Pacotes</h3><Link href={`${a}/pacotes?tutor=${t.id}`} className="text-sm font-semibold brand-text">Vender pacote →</Link></div>{!mine.length && <p className="py-3 text-sm text-slate-500">Nenhum pacote.</p>}
          {mine.map((k) => <div key={k.id} className="flex justify-between gap-3 border-t border-slate-100 py-2.5 text-sm"><span>{k.name}<span className="text-slate-400"> · {k.pets?.name ?? "todos os pets"}{k.expires_on ? ` · até ${br(k.expires_on)}` : ""}</span></span><b>{k.used}/{k.total}</b></div>)}</div>
        <div className="card"><h3 className="mb-2 font-bold">Histórico</h3>{!hist.length && <p className="py-3 text-sm text-slate-500">Os atendimentos aparecem aqui.</p>}<div className="max-h-80 overflow-y-auto">{hist.map((v) => <div key={v.appointment_id} className="flex justify-between gap-3 border-t border-slate-100 py-2.5 text-sm"><span className="min-w-0">{v.pets.name} · {v.appointments.services?.name}<span className="block text-xs text-slate-400">{dateTime(v.appointments.starts_at)} · {st[v.appointments.status]}</span></span>{v.appointments.paid_cents != null && <b>{brl(v.appointments.paid_cents)}</b>}</div>)}</div></div>
      </div>
      <form action={saveTutor} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Hidden v={{ system_id: s.id, id: t.id, back }} /><h3 className="font-bold sm:col-span-2 lg:col-span-3">Cadastro</h3><TutorFields t={t} />
        <Field label="Anotação interna (o tutor não vê)" className="sm:col-span-2 lg:col-span-3"><textarea name="notes" rows={2} maxLength={2000} defaultValue={t.notes ?? ""} className="input" /></Field><div><button className="btn">Salvar cadastro</button></div></form>
      {!hist.length && <form action={deleteTutor} className="text-right"><Hidden v={{ system_id: s.id, id: t.id, back, to: `${a}/clientes` }} /><ConfirmButton message={`Apagar ${t.name} e os pets? Não dá para desfazer.`}>Apagar cadastro</ConfirmButton></form>}
      <p className="text-xs text-slate-400">Cliente desde {br(t.created_at.slice(0, 10))}.</p>
    </div>
  );
}
