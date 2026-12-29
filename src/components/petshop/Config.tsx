import Flash from "@/components/estudio/Flash";
import { savePetSettings, saveStaffJob } from "@/lib/actions/petshop";
import { petAdmin, petSettings, type SP } from "@/lib/petshop-dados";
import { JOBS } from "@/lib/petshop";
import { Field, Hidden, money, Options } from "./bits";

/** Regras do pet shop: o que está ligado no menu e no site. */
export async function PetConfig({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), c = await petSettings(supabase, s.id);
  const sw = (name: string, on: boolean, title: string, text: string) => <label className="flex gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" name={name} defaultChecked={on} className="mt-1" /><span><b>{title}</b><span className="block text-slate-500">{text}</span></span></label>;
  return (
    <form id="regras" action={savePetSettings} className="card scroll-mt-24 space-y-4"><Hidden v={{ system_id: s.id, back: `${a}/configuracoes` }} /><h2 className="font-bold">O que a sua loja oferece</h2><Flash sp={sp} />
      <div className="grid gap-3 md:grid-cols-2">{sw("taxi_enabled", c.taxi_enabled, "Leva e traz", "O tutor pede ao agendar e a rota do dia aparece no menu.")}{sw("hotel_enabled", c.hotel_enabled, "Hotel e creche", "Mapa de vagas, pedidos pelo site e recados do dia.")}{sw("vet_enabled", c.vet_enabled, "Atendimento veterinário", "Prontuário, receita com CRMV e retorno na ficha do pet.")}{sw("vaccine_required", c.vaccine_required, "Pedir vacina em dia", "Mostra no site que banho e hotel pedem a carteirinha em dia.")}</div>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Taxa do leva e traz por viagem (R$)"><input name="taxi_fee" inputMode="decimal" defaultValue={money(c.taxi_fee_cents)} className="input" /></Field><Field label="Onde vocês buscam"><input name="taxi_area" maxLength={200} defaultValue={c.taxi_area ?? ""} placeholder="Ex.: até 5 km da loja" className="input" /></Field>
        <Field label="Regras do hotel (aparecem no site)" className="sm:col-span-2"><textarea name="hotel_rules" rows={3} maxLength={1500} defaultValue={c.hotel_rules ?? ""} placeholder="Horário de entrada e saída, o que levar, vacinas pedidas" className="input" /></Field><Field label="Termo que o tutor lê antes de agendar" className="sm:col-span-2"><textarea name="terms" rows={3} maxLength={2000} defaultValue={c.terms ?? ""} placeholder="Ex.: nós no pelo podem exigir tosa baixa. Avise se o pet toma remédio." className="input" /></Field></div>
      <button className="btn">Salvar regras</button>
    </form>
  );
}
/** Função de cada pessoa. O CRMV sai na receita. */
export async function PetStaff({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), [{ data: pros }, { data: staff }] = await Promise.all([supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"), supabase.from("pet_staff").select("*").eq("system_id", s.id)]);
  return (
    <div className="card space-y-3"><h2 className="font-bold">Função de cada um</h2><p className="text-sm text-slate-500">Quem é veterinário aparece para assinar o prontuário e a receita. O CRMV sai impresso.</p><Flash sp={sp} />
      {(pros ?? []).map((p) => { const j = staff?.find((x) => x.professional_id === p.id); return <form key={p.id} action={saveStaffJob} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2"><Hidden v={{ system_id: s.id, id: p.id, back: `${a}/equipe` }} /><span className="w-40 font-medium">{p.name}</span><select name="job" defaultValue={j?.job ?? "banho"} aria-label={`Função de ${p.name}`} className="input w-auto"><Options list={JOBS} /></select><input name="crmv" defaultValue={j?.crmv ?? ""} maxLength={20} placeholder="CRMV" aria-label="CRMV" className="input w-28" /><input name="crmv_uf" defaultValue={j?.crmv_uf ?? ""} maxLength={2} placeholder="UF" aria-label="UF do CRMV" className="input w-16 uppercase" /><button className="btn-outline">Salvar função</button></form>; })}</div>
  );
}
