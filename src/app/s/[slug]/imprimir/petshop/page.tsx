import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PrintNow from "@/components/food/PrintNow";
import { br } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { todayBR } from "@/lib/format";
import { isPet, kg, labelOf, petAge, SPECIES, VACCINE_KINDS, type MyArea, type Vaccine } from "@/lib/petshop";
import { getUser } from "@/lib/supabase/server";
import { getSystem, tenantBase } from "@/lib/tenant";

export const metadata: Metadata = { title: "Imprimir", robots: { index: false, follow: false } };
type P = { id: string; name: string; species: string; breed: string | null; sex: string | null; birthday: string | null; weight_kg: number | null; tutor: string; phone: string | null; microchip?: string | null };

/** Receita veterinária e carteirinha de vacina em A4. A equipe lê as tabelas; o tutor só recebe o que é dele. */
export default async function Imprimir({ params, searchParams }: PageProps<"/s/[slug]/imprimir/petshop">) {
  const { slug } = await params, sp = await searchParams, s = await getSystem(slug), base = await tenantBase(slug), rec = one(sp.receita), card = one(sp.carteirinha), id = rec || card;
  if (!isPet(s.niche_slug) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/imprimir/petshop?${rec ? "receita" : "carteirinha"}=${id}`)}`);
  const { data: team } = await supabase.rpc("is_system_admin", { sid: s.id }), mine = team ? null : ((await supabase.rpc("pet_my_area", { p_system: s.id })).data as MyArea | null);
  let pet: P | null = null, vaccines: Vaccine[] = [], doc: { prescription: string | null; occurred_on: string; vet: string | null; crmv: string | null } | null = null;
  if (team) {
    const { data: r } = rec ? await supabase.from("pet_records").select("pet_id, prescription, occurred_on, professionals(name, pet_staff(crmv, crmv_uf))").eq("system_id", s.id).eq("id", rec).maybeSingle() : { data: null };
    const pro = r?.professionals as unknown as { name: string; pet_staff: { crmv: string | null; crmv_uf: string | null } | null } | null;
    if (r) doc = { prescription: r.prescription, occurred_on: r.occurred_on, vet: pro?.name ?? null, crmv: [pro?.pet_staff?.crmv, pro?.pet_staff?.crmv_uf].filter(Boolean).join("/") || null };
    const { data: p } = await supabase.from("pets").select("id, name, species, breed, sex, birthday, weight_kg, microchip, pet_tutors(name, phone)").eq("system_id", s.id).eq("id", rec ? r?.pet_id ?? id : id).maybeSingle(), t = p?.pet_tutors as unknown as { name: string; phone: string | null } | null;
    if (p) pet = { ...p, tutor: t?.name ?? "", phone: t?.phone ?? null };
    if (card) vaccines = ((await supabase.from("pet_vaccines").select("*").eq("pet_id", id).eq("system_id", s.id).order("applied_on", { ascending: false })).data ?? []) as Vaccine[];
  } else if (mine) {
    const p = mine.pets.find((x) => (rec ? x.records.some((r) => r.id === rec) : x.id === card)), r = p?.records.find((x) => x.id === rec);
    if (p) { pet = { ...p, tutor: mine.tutor.name, phone: mine.tutor.phone }; vaccines = p.vaccines; }
    if (r) doc = r;
  }
  if (!pet || (rec && !doc?.prescription)) notFound();
  return (
    <div className="min-h-screen bg-white text-black" style={{ background: "#fff", color: "#000" }}><style>{"@page{size:A4;margin:16mm}html,body{background:#fff!important}"}</style><PrintNow auto={sp.auto === "1"} />
      <main className="mx-auto max-w-[178mm] px-4 pb-10 text-[13px] leading-relaxed print:px-0">
        <header className="border-b-2 border-black pb-3"><p className="text-xl font-bold">{s.name}</p><p>{[s.address, s.whatsapp].filter(Boolean).join(" · ")}</p></header>
        <h1 className="mt-6 text-center text-lg font-bold uppercase tracking-wide">{rec ? "Receita veterinária" : "Carteirinha de vacina"}</h1>
        <div className="my-5 rounded border border-black/30 p-3"><p><b>Pet:</b> {pet.name} · {[labelOf(SPECIES, pet.species), pet.breed, pet.sex && (pet.sex === "F" ? "fêmea" : "macho"), petAge(pet.birthday, todayBR()), kg(pet.weight_kg)].filter(Boolean).join(" · ")}</p>{pet.microchip && <p><b>Microchip:</b> {pet.microchip}</p>}<p><b>Tutor:</b> {[pet.tutor, pet.phone].filter(Boolean).join(" · ")}</p></div>
        {rec ? <><p className="whitespace-pre-line text-[15px] leading-8">{doc!.prescription}</p><div className="mt-24 break-inside-avoid text-center"><p className="mx-auto w-80 border-t border-black pt-1">{[doc!.vet, doc!.crmv && `CRMV ${doc!.crmv}`].filter(Boolean).join(" · ") || "Médico(a) veterinário(a)"}</p><p className="mt-1 text-xs">{br(doc!.occurred_on)}</p></div></>
          : <table className="w-full border-collapse text-left"><thead><tr>{["Tipo", "Produto", "Aplicada em", "Próxima dose", "Laboratório e lote", "Quem aplicou"].map((h) => <th key={h} className="border border-black/40 p-2">{h}</th>)}</tr></thead><tbody>{vaccines.map((v) => <tr key={v.id}>{[labelOf(VACCINE_KINDS, v.kind), v.name, br(v.applied_on), v.next_on ? br(v.next_on) : "", [v.lab, v.lot].filter(Boolean).join(" · "), v.vet_name ?? ""].map((c, i) => <td key={i} className="border border-black/40 p-2">{c}</td>)}</tr>)}</tbody></table>}
        {!rec && <p className="mt-6 text-xs">Emitida em {br(todayBR())}. Controle interno da loja. O atestado oficial de vacinação é o assinado pelo médico veterinário.</p>}
      </main></div>
  );
}
