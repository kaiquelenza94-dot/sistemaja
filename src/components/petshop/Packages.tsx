import Link from "next/link";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import { editPackage, payPackage, sellPackage } from "@/lib/actions/petshop";
import { allRows } from "@/lib/estudio-dados";
import { br, firstName } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, todayBR } from "@/lib/format";
import { loadPacks, packOpen, petAdmin, petCatalog, type Pack, type SP } from "@/lib/petshop-dados";
import { PAY_METHODS, payLabel, waLink } from "@/lib/whatsapp";
import { Empty, Field, Hidden, Kpis, money, Options, small } from "./bits";

const METHODS = PAY_METHODS.filter(([k]) => k !== "plano");
/** Pacotes de banho: venda, baixa a cada visita, saldo e o que falta receber. */
export default async function Packages({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), today = todayBR(), back = `${a}/pacotes`, f = one(sp.f);
  const [packs, { services }, tutors] = await Promise.all([loadPacks(supabase, s.id), petCatalog(supabase, s.id), allRows<{ id: string; name: string; pets: { id: string; name: string; status: string }[] }>((x, y) => supabase.from("pet_tutors").select("id, name, pets(id, name, status)").eq("system_id", s.id).order("name").order("id").range(x, y))]);
  const open = packs.filter((k) => packOpen(k, today)), owed = packs.filter((k) => k.price_cents > k.paid_cents), list = f === "todos" ? packs : f === "devendo" ? owed : open;
  const tab = (k: string, l: string) => <Link key={k} href={k ? `${back}?f=${k}` : back} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${f === k ? "brand-bg text-white" : "border border-slate-200"}`}>{l}</Link>;
  const row = (k: Pack) => { const left = k.total - k.used, due = k.price_cents - k.paid_cents, ok = packOpen(k, today); return (
    <div key={k.id} className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{k.pets?.name ?? "Todos os pets"} <span className="font-normal text-slate-500">de {k.pet_tutors?.name}</span></p><p className="text-sm text-slate-500">{[k.name, k.services?.name ?? "qualquer serviço", brl(k.price_cents), k.expires_on && `até ${br(k.expires_on)}`].filter(Boolean).join(" · ")}</p></div><span className={`badge ${ok ? left <= 1 ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{ok ? left === 1 ? "Falta 1" : `Faltam ${left}` : left ? "Venceu" : "Terminou"}</span></div>
      <div className="flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${(k.used / k.total) * 100}%` }} /></div><b className="text-sm">{k.used}/{k.total}</b></div>
      <div className="flex flex-wrap items-center gap-2">
        {due > 0 && <form action={payPackage} className="flex flex-wrap items-center gap-2"><Hidden v={{ system_id: s.id, id: k.id, back }} /><span className="text-sm text-red-600">Falta {brl(due)}</span><input name="amount" defaultValue={money(due)} inputMode="decimal" aria-label="Valor recebido" className="input w-24 py-1.5" /><select name="method" aria-label="Forma de pagamento" className="input w-auto py-1.5"><Options list={METHODS} /></select><button className="btn py-1.5">Receber</button></form>}
        <WhatsAppButton href={waLink(k.pet_tutors?.phone, `Oi, ${firstName(k.pet_tutors?.name ?? "")}! O pacote ${k.name}${k.pets ? ` de ${k.pets.name}` : ""} está com ${k.used} de ${k.total} usados${k.expires_on ? ` e vale até ${br(k.expires_on)}` : ""}. Quer marcar o próximo? 🐾 ${s.name}`)} label="Avisar saldo" />
        <details><summary className={`${small} cursor-pointer list-none`}>Mudar validade</summary><form action={editPackage} className="mt-2 flex gap-2"><Hidden v={{ system_id: s.id, id: k.id, back }} /><input type="date" name="expires_on" defaultValue={k.expires_on ?? ""} aria-label="Validade" className="input py-1.5" /><button className={small}>Salvar</button></form></details>
      </div></div>); };
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Pacotes em uso", String(open.length), "com banho sobrando"], ["Banhos já pagos", String(open.reduce((t, k) => t + k.total - k.used, 0)), "ainda para fazer"], ["Falta receber", brl(owed.reduce((t, k) => t + k.price_cents - k.paid_cents, 0)), "de pacotes vendidos"]]} />
      <details className="card" open={!packs.length || !!sp.tutor || !!sp.erro}><summary className="cursor-pointer font-bold">+ Vender pacote</summary>
        <form action={sellPackage} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Hidden v={{ system_id: s.id, back }} />
          <Field label="Para quem" className="sm:col-span-2"><select name="who" required defaultValue={tutors.some((t) => t.id === one(sp.tutor)) ? `${one(sp.tutor)}|` : ""} className="input"><option value="">Escolha o tutor ou o pet</option>{tutors.map((t) => <optgroup key={t.id} label={t.name}><option value={`${t.id}|`}>{t.name}: todos os pets</option>{t.pets.filter((p) => p.status === "ativo").map((p) => <option key={p.id} value={`${t.id}|${p.id}`}>{p.name} ({t.name})</option>)}</optgroup>)}</select></Field>
          <Field label="Serviço" className="sm:col-span-2"><select name="service_id" className="input"><option value="">Qualquer serviço</option>{services.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Nome do pacote" className="sm:col-span-2"><input name="name" maxLength={80} placeholder="Ex.: 4 banhos do mês" className="input" /></Field><Field label="Quantos"><input name="total" type="number" min={1} max={100} defaultValue={4} required className="input" /></Field><Field label="Vale por (dias)"><input name="days" type="number" min={0} max={730} defaultValue={60} className="input" /></Field>
          <Field label="Preço total (R$)"><input name="price" inputMode="decimal" required className="input" /></Field><Field label="Recebido agora (R$)"><input name="paid" inputMode="decimal" placeholder="Vazio = tudo" className="input" /></Field><Field label="Forma de pagamento"><select name="method" className="input"><Options list={METHODS} /></select></Field><div className="self-end"><button className="btn w-full">Vender</button></div>
        </form></details>
      <div className="flex flex-wrap gap-2">{tab("", "Em uso")}{tab("devendo", "Falta receber")}{tab("todos", "Todos")}</div>
      {!list.length ? <div className="card"><Empty>Nenhum pacote aqui.</Empty></div> : <div className="grid gap-3 xl:grid-cols-2">{list.slice(0, 200).map(row)}</div>}
      <p className="text-xs text-slate-400">Ao fechar o atendimento, o pacote do pet aparece como forma de pagamento e o saldo diminui sozinho. Formas aceitas na venda: {METHODS.map(([k]) => payLabel(k)).join(", ")}.</p>
    </div>
  );
}
