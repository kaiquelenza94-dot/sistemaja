import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { savePlan, deletePlan } from "@/lib/actions/admin";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isNutri } from "@/lib/nutricao";
import ConfirmButton from "@/components/ConfirmButton";
import Link from "next/link";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Planos({ params }: PageProps<"/s/[slug]/admin/planos">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const { data: plans } = await supabase.from("client_plans").select("*").eq("system_id", s.id).eq("kind", "plano").order("sort").order("price_cents");
  const studio = isStudio(s.niche_slug);
  const planForm = (p?: { id: string; name: string; description: string | null; price_cents: number; benefits: unknown; active: boolean; included_visits?: number | null; duration_months?: number; weekly_limit?: number | null; nutri_level?: string | null }) => (
    <form action={savePlan} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="system_id" value={s.id} />
      {p && <input type="hidden" name="id" value={p.id} />}
      <div><label className="label">Nome do plano</label><input name="name" defaultValue={p?.name} required className="input" /></div>
      <div><label className="label">Preço mensal (R$)</label><input name="price" defaultValue={p ? money(p.price_cents) : ""} required className="input" /></div>
      {studio ? <>
        <div><label className="label">Duração do contrato (meses)</label><input name="duration_months" type="number" min={1} max={24} required defaultValue={p?.duration_months ?? 1} className="input" /></div>
        {!isGym(s.niche_slug) && <div><label className="label">Aulas por semana (vazio = à vontade)</label><input name="weekly_limit" type="number" min={1} max={14} defaultValue={p?.weekly_limit ?? ""} className="input" /></div>}
      </> : <div><label className="label">Atendimentos por mês (vazio = ilimitado)</label><input name="included_visits" type="number" min={1} max={60} defaultValue={p?.included_visits ?? ""} className="input" /></div>}
      {isNutri(s.niche_slug) && <label className="sm:col-span-2"><span className="label">O que libera no app</span><select name="nutri_level" defaultValue={p?.nutri_level ?? ""} className="input"><option value="">Não muda o app (só atendimento)</option><option value="pro">Funções do Pro</option><option value="premium">Funções do Premium</option></select></label>}
      <div className="sm:col-span-2"><label className="label">Descrição curta</label><input name="description" defaultValue={p?.description ?? ""} className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Benefícios (um por linha)</label><textarea name="benefits" rows={3} defaultValue={((p?.benefits as string[]) ?? []).join("\n")} className="input" /></div>
      <div className="flex items-end gap-2">
        <select name="active" defaultValue={p?.active === false ? "off" : "on"} className="input"><option value="on">À venda</option><option value="off">Pausado</option></select>
        <button className="btn shrink-0">{p ? "Salvar" : "Criar plano"}</button>
      </div>
    </form>
  );
  return (
    <div className="space-y-4">
      {!s.payments_enabled && (
        <div className="card border-amber-200 bg-amber-50 text-sm text-amber-800">
          Para receber as mensalidades online, ative os pagamentos em <Link href={`${base}/admin/configuracoes`} className="underline">Configurações</Link>.
        </div>
      )}
      <div className="card"><h2 className="mb-3 font-bold">Novo plano mensal</h2>{planForm()}</div>
      {plans?.map((p) => (
        <div key={p.id} className="card space-y-2">
          {planForm(p)}
          <form action={deletePlan} className="text-right">
            <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
            <ConfirmButton message={`Apagar o plano "${p.name}"?`}>Apagar plano</ConfirmButton>
          </form>
        </div>
      ))}
    </div>
  );
}
