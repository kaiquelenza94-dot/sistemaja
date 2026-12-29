import Link from "next/link";
import Flash from "@/components/estudio/Flash";
import { allRows } from "@/lib/estudio-dados";
import { addDays, br } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { todayBR } from "@/lib/format";
import { petAdmin, type SP } from "@/lib/petshop-dados";
import { dueState, speciesEmoji, VACCINE_KINDS, type Vaccine } from "@/lib/petshop";
import { Empty, Kpis } from "./bits";
import VaccineForm from "./VaccineForm";

type Row = Vaccine & { pets: { id: string; name: string; species: string; status: string; pet_tutors: { name: string } | null } };
/** Vacinas de todos os pets, com o que vence primeiro no topo. */
export default async function Vaccines({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), today = todayBR(), f = one(sp.f);
  const all = await allRows<Row>((x, y) => supabase.from("pet_vaccines").select("*, pets!inner(id, name, species, status, pet_tutors(name))").eq("system_id", s.id).eq("pets.status", "ativo").order("applied_on", { ascending: false }).order("id").range(x, y));
  const seen = new Set<string>(), last = all.filter((v) => { const k = `${v.pet_id}|${v.kind}|${v.kind === "vacina" ? v.name.toLowerCase().trim() : ""}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const due = last.filter((v) => v.next_on).sort((x, y) => x.next_on!.localeCompare(y.next_on!)), late = due.filter((v) => v.next_on! < today), soon = due.filter((v) => v.next_on! >= today && v.next_on! <= addDays(today, 30));
  const list = f === "vencidas" ? late : f === "mes" ? soon : VACCINE_KINDS.some(([k]) => k === f) ? due.filter((v) => v.kind === f) : due;
  const tab = (k: string, l: string) => <Link key={k} href={k ? `${a}/vacinas?f=${k}` : `${a}/vacinas`} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${f === k ? "brand-bg text-white" : "border border-slate-200"}`}>{l}</Link>;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Vencidas", String(late.length), "precisam de reforço"], ["Vencem em 30 dias", String(soon.length), "bom momento para avisar"], ["Doses anotadas", String(all.length), "de pets ativos"]]} />
      <details className="card" open={!all.length || !!sp.erro}><summary className="cursor-pointer font-bold">+ Anotar vacina, vermífugo ou antipulgas</summary><div className="mt-4"><VaccineForm systemId={s.id} back={`${a}/vacinas`} today={today} /></div></details>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{tab("", "Tudo")}{tab("vencidas", "Vencidas")}{tab("mes", "Próximos 30 dias")}{VACCINE_KINDS.map(([k, l]) => tab(k, l))}</div><Link href={`${a}/retornos?t=vacina`} className="btn">Avisar os tutores</Link></div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nada nesta lista.</Empty>}{list.slice(0, 300).map((v) => { const d = dueState(v.next_on, today)!; return <Link key={v.id} href={`${a}/pets/${v.pets.id}?t=vacinas`} className="flex flex-wrap items-center gap-3 p-4 text-sm"><span className="min-w-0 flex-1 basis-52"><b>{speciesEmoji(v.pets.species)} {v.pets.name}</b> · {v.name}<span className="block text-slate-500">{v.pets.pet_tutors?.name} · próxima em {br(v.next_on!)}</span></span><span className={`badge ${d[1]}`}>{d[0]}</span></Link>; })}</div>
    </div>
  );
}
