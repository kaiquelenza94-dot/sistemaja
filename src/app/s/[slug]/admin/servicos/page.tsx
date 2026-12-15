import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveService, deleteService } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Servicos({ params }: PageProps<"/s/[slug]/admin/servicos">) {
  const s = await getSystem((await params).slug);
  const supabase = await createClient();
  const { data: services } = await supabase.from("services").select("*").eq("system_id", s.id).order("sort").order("name");
  const row = (v?: { id: string; name: string; duration_min: number; price_cents: number; active: boolean }) => (
    <form action={saveService} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_110px_120px_110px_auto]">
      <input type="hidden" name="system_id" value={s.id} />
      {v && <input type="hidden" name="id" value={v.id} />}
      <div className="col-span-2 sm:col-span-1"><label className="label">Nome</label><input name="name" defaultValue={v?.name} required className="input" /></div>
      <div><label className="label">Minutos</label><input name="duration_min" type="number" min={5} step={5} defaultValue={v?.duration_min ?? 30} className="input" /></div>
      <div><label className="label">Preço (R$)</label><input name="price" defaultValue={v ? money(v.price_cents) : ""} className="input" /></div>
      <div><label className="label">Status</label><select name="active" defaultValue={v?.active === false ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Oculto</option></select></div>
      <button className="btn">{v ? "Salvar" : "Adicionar"}</button>
    </form>
  );
  return (
    <div className="space-y-4">
      <div className="card"><h2 className="mb-3 font-bold">Novo serviço</h2>{row()}</div>
      {services?.map((v) => (
        <div key={v.id} className="card space-y-2">
          {row(v)}
          <form action={deleteService} className="text-right">
            <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={v.id} />
            <ConfirmButton message={`Apagar "${v.name}"?`}>Apagar serviço</ConfirmButton>
          </form>
        </div>
      ))}
    </div>
  );
}
