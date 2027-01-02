import { isShop } from "@/lib/comercio";
import LawClientPage from "@/components/advocacia/ClientPage";
import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isPet } from "@/lib/petshop";
import { TutorFile } from "@/components/petshop/Tutors";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, dateTime, todayBR } from "@/lib/format";
import { saveClientNotes } from "@/lib/actions/admin";
import { saveAnamnesis, saveProcedure, deleteProcedure, deletePhoto, sellSessions, consumeSession } from "@/lib/actions/estetica";
import { hasHealthRecord, anamnesisTemplate, anamnesisSections, alerts } from "@/lib/estetica";
import { waLink, PAY_METHODS } from "@/lib/whatsapp";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { FoodCustomer } from "@/components/food/FoodCustomers";
import ConfirmButton from "@/components/ConfirmButton";
import AnamnesisField from "@/components/estetica/AnamnesisField";
import PhotoUpload from "@/components/estetica/PhotoUpload";
import ClientButton from "@/components/agenda/ClientForm";
import { isManualClient } from "@/lib/clientes";
import WhatsAppButton from "@/components/WhatsAppButton";

const ST: Record<string, string> = { confirmed: "Confirmado", done: "Atendido", canceled: "Cancelado", no_show: "Faltou" };
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function FichaCliente({ params, searchParams }: PageProps<"/s/[slug]/admin/clientes/[id]">) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  if (isShop(s.niche_slug)) redirect(`${await tenantBase(s.slug)}/admin/loja/clientes/${id}`);
  if (isPet(s.niche_slug)) return <TutorFile slug={slug} id={id} sp={sp} />;
  const base = await tenantBase(slug);
  if (isLaw(s.niche_slug)) return <LawClientPage slug={s.slug} id={id} sp={await searchParams} />;
  if (isRealty(s.niche_slug)) redirect(`${base}/admin/clientes`);
  if (isClinic(s.niche_slug)) redirect(`${base}/admin/pacientes`);
  if (isFood(s.niche_slug)) return <FoodCustomer slug={slug} id={id} sp={sp} />;
  const supabase = await createClient();
  if (isStudio(s.niche_slug)) {
    const { data: st } = await supabase.from("students").select("id").eq("system_id", s.id).eq("user_id", id).maybeSingle();
    redirect(`${base}/admin/alunos${st ? `/${st.id}` : ""}`);
  }
  const [{ data: m }, { data: appts }, { data: anam }, { data: procs }, { data: photos }, { data: sessions }, { data: services }, { data: pros }, { data: sys }] = await Promise.all([
    supabase.from("system_members").select("user_id, notes, created_at, profiles(full_name, phone, birthday)").eq("system_id", s.id).eq("user_id", id).maybeSingle(),
    supabase.from("appointments").select("id, starts_at, status, paid_cents, rating, review, session_id, services(name, price_cents), professionals(name)")
      .eq("system_id", s.id).eq("client_id", id).order("starts_at", { ascending: false }).limit(100),
    supabase.from("client_anamnesis").select("answers, signed_name, signed_at, updated_at").eq("system_id", s.id).eq("client_id", id).maybeSingle(),
    supabase.from("procedure_notes").select("id, title, notes, performed_on, professionals(name)").eq("system_id", s.id).eq("client_id", id).order("performed_on", { ascending: false }),
    supabase.from("client_photos").select("id, kind, path, caption, taken_on").eq("system_id", s.id).eq("client_id", id).order("taken_on", { ascending: false }),
    supabase.from("client_sessions").select("id, name, total, used, price_cents, paid_cents, sold_on, expires_on").eq("system_id", s.id).eq("client_id", id).order("sold_on", { ascending: false }),
    supabase.from("services").select("id, name, price_cents").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("systems").select("anamnesis_questions").eq("id", s.id).maybeSingle(),
  ]);
  if (!m) notFound();
  const manual = await isManualClient(s.id, id);
  const p = m.profiles as unknown as { full_name: string | null; phone: string | null; birthday: string | null } | null;
  type A = { id: string; starts_at: string; status: string; paid_cents: number | null; rating: number | null; session_id: string | null; services: { name: string; price_cents: number } | null; professionals: { name: string } | null };
  const list = (appts ?? []) as unknown as A[];
  const done = list.filter((a) => a.status === "done");
  const spent = done.reduce((t, a) => t + (a.paid_cents ?? a.services?.price_cents ?? 0), 0);
  const noShow = list.filter((a) => a.status === "no_show").length;
  const first = (p?.full_name ?? "").split(" ")[0];
  const wa = waLink(p?.phone, `Oi, ${first}! Aqui é da ${s.name}.`);
  const qs = anamnesisTemplate(s.niche_slug, sys?.anamnesis_questions);
  const answers = (anam?.answers ?? {}) as Record<string, string>;
  const warn = alerts(qs, answers);
  const ficha = anamnesisSections(s.niche_slug, qs, answers);
  const here = `${base}/admin/clientes/${id}`;
    const openSessions = (sessions ?? []).filter((x) => x.used < x.total);

  const signed = photos?.length
    ? (await supabase.storage.from("fotos-clientes").createSignedUrls(photos.map((f) => f.path), 3600)).data ?? []
    : [];
  const urlOf = (path: string) => signed.find((x) => x.path === path)?.signedUrl ?? undefined;

  const health = hasHealthRecord(s.niche_slug);
  const TABS: [string, string][] = [["resumo", "Resumo"], ...(health ? [["anamnese", "Anamnese"], ["procedimentos", "Procedimentos"], ["fotos", "Antes e depois"]] as [string, string][] : []), ["sessoes", health ? "Sessões" : "Pacotes"]];
  const tab = TABS.find(([k]) => k === sp.aba)?.[0] ?? "resumo";
  const hid = (<><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="client_id" value={id} /></>);

  return (
    <div className="space-y-6">
      <Link href={`${base}/admin/clientes`} className="text-sm text-slate-500 hover:underline">← Clientes</Link>
      {isNutri(s.niche_slug) && <Link href={`${base}/admin/nutricao/${id}`} className="btn-outline ml-3">Abrir diário alimentar</Link>}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{p?.full_name || "Cliente"}</h2>
          <p className="text-sm text-slate-500">{p?.phone ?? "Sem telefone"}{p?.birthday ? ` · aniversário ${p.birthday.slice(8)}/${p.birthday.slice(5, 7)}` : ""} · cliente desde {new Date(m.created_at).toLocaleDateString("pt-BR")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {manual && <ClientButton systemId={s.id} className="btn-outline" edit={{ id, name: p?.full_name ?? "", phone: p?.phone ?? "", birthday: p?.birthday ?? "" }} />}
          <WhatsAppButton href={wa} label="Chamar no WhatsApp" />
        </div>
      </div>

      {warn.length > 0 && (
        <div className="card border-red-300 text-sm text-red-600">
          <p className="font-bold">⚠ Atenção na ficha</p>
          <ul className="mt-1 list-disc pl-5">{warn.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      <nav className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`${here}?aba=${k}`} className={tab === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}{k === "sessoes" && openSessions.length ? ` (${openSessions.length})` : ""}</Link>
        ))}
      </nav>

      {tab === "resumo" && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {[["Visitas", String(done.length)], ["Total gasto", brl(spent)], ["Ticket médio", brl(done.length ? Math.round(spent / done.length) : 0)], ["Faltas", String(noShow)]].map(([l, v]) => (
              <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>
            ))}
          </div>
          <form action={saveClientNotes} className="card space-y-2">
            <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="user_id" value={id} />
            <h2 className="font-bold">Anotações internas</h2>
            <p className="text-xs text-slate-400">Só a equipe vê. Ex.: preferências, cuidados e o que foi combinado.</p>
            <textarea name="notes" defaultValue={m.notes ?? ""} rows={4} className="input" />
            <button className="btn">Salvar anotações</button>
          </form>
          <div className="card space-y-2">
            <h2 className="font-bold">Histórico de atendimentos</h2>
            {list.length === 0 && <p className="text-sm text-slate-500">Nenhum atendimento ainda.</p>}
            {list.map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-sm">
                <span>{dateTime(a.starts_at)} · {a.services?.name} · {a.professionals?.name ?? "—"}{a.session_id ? " · usou sessão" : ""}</span>
                <span className="text-slate-500">{ST[a.status]}{a.status === "done" ? ` · ${brl(a.paid_cents ?? a.services?.price_cents ?? 0)}` : ""}{a.rating ? ` · ★${a.rating}` : ""}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "anamnese" && (
        <form action={saveAnamnesis} className="card space-y-4">
          {hid}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">Ficha de anamnese</h2>
            <span className="text-xs text-slate-400">{anam?.updated_at ? `Atualizada em ${new Date(anam.updated_at).toLocaleDateString("pt-BR")}` : "Ainda não preenchida"}</span>
          </div>
          {ficha.gerais.map((q) => <AnamnesisField key={q.key} q={q} answers={answers} />)}
          {ficha.areas.map((g) => (
            <details key={g.name} open={g.open} className="rounded-xl border border-slate-200 p-4">
              <summary className="cursor-pointer font-semibold">{g.name} <span className="text-xs font-normal text-slate-400">· {g.qs.length} perguntas</span></summary>
              <div className="mt-3 space-y-4">{g.qs.map((q) => <AnamnesisField key={q.key} q={q} answers={answers} />)}</div>
            </details>
          ))}
          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
            <div><label className="label">Assinatura (nome completo do cliente)</label><input name="signed_name" defaultValue={anam?.signed_name ?? ""} className="input" placeholder="Declaro que as informações são verdadeiras" /></div>
            <p className="self-end text-xs text-slate-400">{anam?.signed_at ? `Assinada em ${new Date(anam.signed_at).toLocaleString("pt-BR")}` : "Peça para o cliente conferir e digitar o nome."}</p>
          </div>
          <button className="btn">Salvar ficha</button>
        </form>
      )}

      {tab === "procedimentos" && (
        <div className="space-y-4">
          <form action={saveProcedure} className="card grid gap-3 sm:grid-cols-2">
            {hid}
            <h2 className="font-bold sm:col-span-2">Registrar procedimento</h2>
            <div><label className="label">Procedimento</label><input name="title" required className="input" placeholder="Ex.: Coloração 7.1, limpeza de pele ou gel" list="servs" />
              <datalist id="servs">{services?.map((v) => <option key={v.id} value={v.name} />)}</datalist></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Data</label><input type="date" name="performed_on" defaultValue={todayBR()} className="input" /></div>
              <div><label className="label">Profissional</label><select name="professional_id" className="input"><option value="">—</option>{pros?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
            </div>
            <div className="sm:col-span-2"><label className="label">Detalhes (produtos, técnica, fórmula, reação)</label><textarea name="notes" rows={3} className="input" placeholder="Ex.: 30 g de 7.1 + 30 ml OX 20, pausa 35 min. Couro cabeludo sem reação." /></div>
            <div><button className="btn">Salvar no histórico</button></div>
          </form>
          <div className="card space-y-3">
            <h2 className="font-bold">Histórico de procedimentos</h2>
            {!procs?.length && <p className="text-sm text-slate-500">Nada registrado ainda.</p>}
            {procs?.map((x) => (
              <div key={x.id} className="border-t border-slate-100 pt-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-semibold">{br(x.performed_on)} · {x.title}</p>
                  <form action={deleteProcedure}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={x.id} /><ConfirmButton message="Apagar este registro?">Apagar</ConfirmButton></form>
                </div>
                <p className="text-slate-500">{(x.professionals as unknown as { name: string } | null)?.name ?? ""}</p>
                {x.notes && <p className="mt-1 whitespace-pre-line">{x.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "fotos" && (
        <div className="space-y-4">
          <PhotoUpload systemId={s.id} clientId={id} today={todayBR()} />
          {!photos?.length ? <p className="card text-sm text-slate-500">Nenhuma foto ainda.</p> : (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["antes", "depois"] as const).map((k) => (
                <div key={k} className="card space-y-3">
                  <h2 className="font-bold">{k === "antes" ? "Antes" : "Depois"}</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {photos.filter((f) => f.kind === k).map((f) => (
                      <figure key={f.id} className="space-y-1">
                        {urlOf(f.path) && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={urlOf(f.path)} alt={f.caption ?? k} className="aspect-square w-full rounded-xl object-cover" />
                        )}
                        <figcaption className="text-xs text-slate-500">{br(f.taken_on)}{f.caption ? ` · ${f.caption}` : ""}</figcaption>
                        <form action={deletePhoto}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={f.id} /><ConfirmButton message="Apagar esta foto?">Apagar</ConfirmButton></form>
                      </figure>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "sessoes" && (
        <div className="space-y-4">
          <form action={sellSessions} className="card grid gap-3 sm:grid-cols-3">
            {hid}<input type="hidden" name="back" value={`${here}?aba=sessoes`} />
            <h2 className="font-bold sm:col-span-3">Vender pacote de sessões</h2>
            <div><label className="label">Serviço</label><select name="service_id" className="input"><option value="">—</option>{services?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
            <div><label className="label">Nome do pacote</label><input name="name" className="input" placeholder="Ex.: 10 sessões de drenagem" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Sessões</label><input name="total" type="number" min={1} max={100} defaultValue={10} className="input" /></div>
              <div><label className="label">Validade</label><input name="expires_on" type="date" className="input" /></div>
            </div>
            <div><label className="label">Preço total (R$)</label><input name="price" required className="input" placeholder="900,00" /></div>
            <div><label className="label">Pago agora (R$)</label><input name="paid" className="input" placeholder="Vazio = tudo" /></div>
            <div className="flex items-end gap-2">
              <select name="method" className="input">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <button className="btn shrink-0">Vender</button>
            </div>
          </form>
          {!sessions?.length && <p className="card text-sm text-slate-500">Nenhum pacote de sessões.</p>}
          {sessions?.map((x) => {
            const expired = x.expires_on && x.expires_on < todayBR();
            return (
              <div key={x.id} className="card space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{x.name}</p>
                  <span className="text-sm text-slate-500">{x.used} de {x.total} usadas{x.expires_on ? ` · vence ${br(x.expires_on)}` : ""}{expired ? " (vencido)" : ""}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${(x.used / x.total) * 100}%` }} /></div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-500">Vendido em {br(x.sold_on)} · {brl(x.price_cents)}{x.paid_cents < x.price_cents ? ` · falta receber ${brl(x.price_cents - x.paid_cents)}` : ""}</span>
                  <div className="flex gap-2">
                    {x.used > 0 && <form action={consumeSession}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="undo" value="1" /><button className="btn-outline py-1.5">Desfazer uso</button></form>}
                    {x.used < x.total && !expired && <form action={consumeSession}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={x.id} /><button className="btn py-1.5">Usar 1 sessão</button></form>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
