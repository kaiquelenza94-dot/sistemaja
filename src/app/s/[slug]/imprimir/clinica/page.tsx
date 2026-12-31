import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { clinicSettings, clinicSite } from "@/lib/clinica-dados";
import { DOC_KINDS, RECORD_FIELDS, VITALS, age, cpfMask, imc, isClinic, moneyWords, type Doc, type RecordRow } from "@/lib/clinica";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, dateTime, todayBR } from "@/lib/format";
import { payLabel } from "@/lib/whatsapp";
import PrintNow from "@/components/food/PrintNow";

export const metadata: Metadata = { title: "Imprimir", robots: { index: false, follow: false } };
const isId = (v: string) => /^[0-9a-f-]{36}$/.test(v);
type P = { id: string; name: string; social_name?: string | null; cpf: string | null; birthday: string | null; address: string | null; guardian_name: string | null };

/** Receita, exame, atestado, recibo e prontuário em A4. O banco decide quem pode abrir cada um; o prontuário só sai para quem atende e fica registrado. */
export default async function Imprimir({ params, searchParams }: PageProps<"/s/[slug]/imprimir/clinica">) {
  const { slug } = await params, sp = await searchParams, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isClinic(s.niche_slug)) notFound();
  const { supabase, user } = await getUser(), doc = one(sp.doc), rec = one(sp.recibo), pront = one(sp.prontuario);
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/imprimir/clinica?${doc ? `doc=${doc}` : rec ? `recibo=${rec}` : `prontuario=${pront}`}`)}`);
  if (!isId(doc || rec || pront)) notFound();
  const site = await clinicSite(s.id), unit = site.units[0];
  // Equipe lê a tabela de pacientes; o próprio paciente recebe só o cadastro dele
  const patient = async (id: string | null) => {
    if (!id) return null;
    const { data } = await supabase.from("patients").select("id, name, social_name, cpf, birthday, address, guardian_name").eq("id", id).maybeSingle();
    return (data ?? ((await supabase.rpc("my_patient", { p_system: s.id })).data as P[] | null)?.find((x) => x.id === id) ?? null) as P | null;
  };
  const sheet = (body: React.ReactNode) => <div className="min-h-screen bg-white text-black" style={{ background: "#fff", color: "#000" }}><style>{"@page{size:A4;margin:16mm}html,body{background:#fff!important}"}</style><PrintNow auto={sp.auto === "1"} /><main className="mx-auto max-w-[178mm] px-4 pb-10 text-[13px] leading-relaxed print:px-0">
    <header className="flex items-end justify-between border-b-2 border-black pb-3"><div><p className="text-xl font-bold">{s.name}</p><p>{[unit?.address ?? s.address, unit?.phone ?? s.whatsapp].filter(Boolean).join(" · ")}</p></div></header>{body}</main></div>;
  const Who = ({ p }: { p: P | null }) => <div className="my-5 rounded border border-black/30 p-3"><p><b>Paciente:</b> {p?.social_name || p?.name}{p?.birthday ? ` · ${age(p.birthday)} (${br(p.birthday)})` : ""}</p>{(p?.cpf || p?.address) && <p>{[p.cpf && `CPF ${cpfMask(p.cpf)}`, p.address].filter(Boolean).join(" · ")}</p>}{p?.guardian_name && <p>Responsável: {p.guardian_name}</p>}</div>;
  const Sign = ({ who, date }: { who: string | null; date: string }) => <div className="mt-20 break-inside-avoid text-center"><p className="mx-auto w-80 border-t border-black pt-1">{who}</p><p className="mt-1 text-xs">{br(date)}</p></div>;

  if (doc) {
    const { data } = await supabase.from("clinic_docs").select("*").eq("system_id", s.id).eq("id", doc).maybeSingle(), d = data as (Doc & { author_label: string | null }) | null;
    if (!d) notFound();
    return sheet(<>{d.status === "cancelado" && <p className="mt-4 border-2 border-black p-2 text-center text-lg font-bold">DOCUMENTO CANCELADO</p>}<h1 className="mt-6 text-center text-lg font-bold uppercase tracking-wide">{DOC_KINDS[d.kind].title}</h1><Who p={await patient(d.patient_id)} />
      {d.items.length > 0 && <ol className="space-y-4">{d.items.map((i, k) => <li key={k} className="break-inside-avoid"><p className="flex gap-2 text-[14px] font-bold"><span>{k + 1}.</span><span className="flex-1">{[i.name, i.dose].filter(Boolean).join(" ")}</span>{i.qty && <span className="font-normal">{i.qty}</span>}</p>{i.use && <p className="whitespace-pre-line pl-5">{i.use}</p>}</li>)}</ol>}
      {d.body && <p className="mt-5 whitespace-pre-line text-[14px]">{d.body}</p>}<Sign who={d.author_label} date={d.issued_on} /></>);
  }
  if (rec) {
    const { data: r } = await supabase.from("clinic_receipts").select("*, professionals(name)").eq("system_id", s.id).eq("id", rec).maybeSingle();
    if (!r) notFound();
    const p = await patient(r.patient_id), prof = site.doctors.find((x) => x.id === r.professional_id), { data: st } = await supabase.rpc("clinic_receipt_issuer", { p_receipt: r.id }), iss = (st as { name: string | null; doc: string | null }[] | null)?.[0];
    return sheet(<>{r.canceled_at && <p className="mt-4 border-2 border-black p-2 text-center text-lg font-bold">RECIBO CANCELADO</p>}<div className="mt-6 flex items-center justify-between"><h1 className="text-lg font-bold uppercase tracking-wide">Recibo nº {r.number}</h1><p className="text-xl font-bold">{brl(r.amount_cents)}</p></div>
      <p className="mt-6 text-[15px] leading-8">Recebemos de <b>{r.payer_name}</b>{r.payer_doc ? `, CPF ${cpfMask(r.payer_doc)}` : ""}, a quantia de <b>{brl(r.amount_cents)}</b> ({moneyWords(r.amount_cents)}), referente a <b>{r.description}</b>{p && p.name !== r.payer_name ? `, prestado a ${p.name}` : ""}.{r.method ? ` Forma de pagamento: ${payLabel(r.method)}.` : ""}</p>{prof && <p className="mt-3">Profissional: {[prof.name, prof.council].filter(Boolean).join(" · ")}</p>}
      <Sign who={[iss?.name || s.name, iss?.doc && `CPF/CNPJ ${iss.doc}`].filter(Boolean).join(" · ")} date={r.issued_on} /><p className="mt-10 text-center text-xs">Este recibo não substitui a nota fiscal de serviço.</p></>);
  }
  const { data: sees } = await supabase.rpc("clinic_log", { p_patient: pront, p_action: "Imprimiu o prontuário" });
  if (!sees) notFound();
  const [p, { data: rows }, st] = await Promise.all([patient(pront), supabase.from("clinic_records").select("*").eq("system_id", s.id).eq("patient_id", pront).eq("status", "finalizado").order("finished_at").limit(1000), clinicSettings(supabase, s.id)]);
  const all = (rows ?? []) as RecordRow[], entry = (r: RecordRow) => <><p className="font-bold">{dateTime(r.finished_at!)}{r.amends ? " (adendo)" : ""} · {r.author_label}</p>{RECORD_FIELDS.filter(([k]) => r[k]).map(([k, l]) => <p key={k} className="whitespace-pre-line"><b>{l}:</b> {r[k]}</p>)}{r.cid && <p><b>CID:</b> {r.cid}</p>}<p>{[...VITALS.filter(([k]) => r.vitals[k]).map(([k, l]) => `${l.replace(/ \(.*/, "")} ${r.vitals[k]}`), imc(r.vitals) && `IMC ${imc(r.vitals)}`].filter(Boolean).join(" · ")}</p></>;
  return sheet(<><h1 className="mt-6 text-center text-lg font-bold uppercase tracking-wide">Prontuário</h1><Who p={p} />{!all.length && <p>Nenhum registro finalizado.</p>}{all.filter((r) => !r.amends).map((r) => <section key={r.id} className="mt-4 border-t border-black/30 pt-3">{entry(r)}{all.filter((x) => x.amends === r.id).map((x) => <div key={x.id} className="ml-5 mt-2 border-l-2 border-black/30 pl-3">{entry(x)}</div>)}</section>)}
    <p className="mt-10 text-xs">Documento sigiloso. Impresso em {br(todayBR())}.{st.responsible_name ? ` Responsável técnico: ${st.responsible_name} ${st.responsible_council ?? ""}.` : ""}</p></>);
}
