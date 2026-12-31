import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isClinic } from "@/lib/clinica";
import ClinicServices from "@/components/clinica/Services";
import { isPet } from "@/lib/petshop";
import PetServices from "@/components/petshop/Services";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveService, deleteService } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import { isStudio } from "@/lib/estudio";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Servicos({ params, searchParams }: PageProps<"/s/[slug]/admin/servicos">) {
  const s = await getSystem((await params).slug);
  await realtyGate(s);
  await lawGate(s);
  if (isPet(s.niche_slug)) return <PetServices slug={s.slug} sp={await searchParams} />;
  if (isClinic(s.niche_slug)) return <ClinicServices slug={s.slug} sp={await searchParams} />;
  const supabase = await createClient();
  const { data: services } = await supabase.from("services").select("*").eq("system_id", s.id).order("sort").order("name");
  const row = (v?: { id: string; name: string; duration_min: number; price_cents: number; active: boolean; return_days?: number | null }) => (
    <form action={saveService} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_100px_110px_110px_110px_auto]">
      <input type="hidden" name="system_id" value={s.id} />
      {v && <input type="hidden" name="id" value={v.id} />}
      <div className="col-span-2 sm:col-span-1"><label className="label">Nome</label><input name="name" defaultValue={v?.name} required className="input" /></div>
      <div><label className="label">Minutos</label><input name="duration_min" type="number" min={5} step={5} defaultValue={v?.duration_min ?? 30} className="input" /></div>
      <div><label className="label">Preço (R$)</label><input name="price" defaultValue={v ? money(v.price_cents) : ""} className="input" /></div>
      <div><label className="label">Retorno (dias)</label><input name="return_days" type="number" min={1} max={365} defaultValue={v?.return_days ?? ""} placeholder="—" className="input" /></div>
      <div><label className="label">Status</label><select name="active" defaultValue={v?.active === false ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Oculto</option></select></div>
      <button className="btn">{v ? "Salvar" : "Adicionar"}</button>
    </form>
  );
  return (
    <div className="space-y-4">
      <div className="card"><h2 className="mb-3 font-bold">Novo serviço</h2>{row()}<p className="mt-2 text-xs text-slate-400">{isStudio(s.niche_slug) ? "Atendimentos com hora marcada, como avaliação física e treino individual. Retorno: em quantos dias o aluno deve voltar (ex.: avaliação física 90)." : "Para combo, crie um serviço com os dois juntos (ex.: Corte + Barba) e o tempo total. Retorno: em quantos dias o cliente deve voltar (ex.: corte 20, coloração 30). Quem passar do prazo aparece em Retornos."}</p></div>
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
