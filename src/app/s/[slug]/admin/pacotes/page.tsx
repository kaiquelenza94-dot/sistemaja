import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { isPet } from "@/lib/petshop";
import PetPackages from "@/components/petshop/Packages";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { savePackage, deletePackage } from "@/lib/actions/admin";
import { brl } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Pacotes({ params, searchParams }: PageProps<"/s/[slug]/admin/pacotes">) {
  const s = await getSystem((await params).slug);
  if (isPet(s.niche_slug)) return <PetPackages slug={s.slug} sp={await searchParams} />;
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const supabase = await createClient();
  const [{ data: services }, { data: packs }, { data: members }] = await Promise.all([
    supabase.from("services").select("id,name,price_cents").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("client_plans").select("*, profiles(full_name)").eq("system_id", s.id).eq("kind", "pacote").order("sort").order("name"),
    supabase.from("system_members").select("user_id, profiles(full_name)").eq("system_id", s.id).eq("role", "client"),
  ]);
  const form = (p?: { id: string; name: string; price_cents: number; included_visits: number | null; discount_pct: number | null; service_ids: string[]; client_id: string | null; active: boolean }) => (
    <form action={savePackage} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="system_id" value={s.id} />
      {p && <input type="hidden" name="id" value={p.id} />}
      <div><label className="label">Nome do pacote</label><input name="name" defaultValue={p?.name} required placeholder="Ex.: Pacote 4 atendimentos" className="input" /></div>
      <div>
        <label className="label">Para quem?</label>
        <select name="client_id" defaultValue={p?.client_id ?? ""} className="input">
          <option value="">Todos os clientes</option>
          {members?.map((m) => <option key={m.user_id} value={m.user_id}>Só para {(m.profiles as unknown as { full_name: string | null } | null)?.full_name || "cliente"}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label">Serviços incluídos</label>
        <div className="flex flex-wrap gap-2">
          {services?.map((v) => (
            <label key={v.id} className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <input type="checkbox" name="service_ids" value={v.id} defaultChecked={p?.service_ids?.includes(v.id)} /> {v.name} <span className="text-slate-400">{brl(v.price_cents)}</span>
            </label>
          ))}
        </div>
      </div>
      <div><label className="label">Quantidade de atendimentos</label><input name="qty" type="number" min={1} max={60} defaultValue={p?.included_visits ?? 4} className="input" /></div>
      <div><label className="label">Desconto (%)</label><input name="discount" type="number" min={0} max={90} defaultValue={p?.discount_pct ?? 10} className="input" /></div>
      <div><label className="label">Preço final (R$, deixe vazio para calcular)</label><input name="price" defaultValue={p ? money(p.price_cents) : ""} className="input" /></div>
      <div className="flex items-end gap-2">
        <select name="active" defaultValue={p?.active === false ? "off" : "on"} className="input"><option value="on">À venda</option><option value="off">Pausado</option></select>
        <button className="btn shrink-0">{p ? "Salvar" : "Criar pacote"}</button>
      </div>
    </form>
  );
  return (
    <div className="space-y-4">
      <div className="card text-sm text-slate-500">Pacote é pago antecipado, com desconto. O cliente vai usando os atendimentos e renova no mês seguinte se quiser. Escolha um cliente para criar um pacote só dele.</div>
      <div className="card"><h2 className="mb-3 font-bold">Novo pacote</h2>{form()}</div>
      {packs?.map((p) => (
        <div key={p.id} className="card space-y-2">
          <p className="text-sm text-slate-500">{brl(p.price_cents)} · {p.client_id ? `Só para ${(p.profiles as unknown as { full_name: string | null } | null)?.full_name || "cliente"}` : "Todos os clientes"}</p>
          {form(p)}
          <form action={deletePackage} className="text-right"><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} /><ConfirmButton message={`Apagar "${p.name}"?`}>Apagar pacote</ConfirmButton></form>
        </div>
      ))}
    </div>
  );
}
