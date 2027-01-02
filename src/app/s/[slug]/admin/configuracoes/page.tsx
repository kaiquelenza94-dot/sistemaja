import { isShop } from "@/lib/comercio";
import { shopGate } from "@/lib/comercio-dados";
import { ShopConfig } from "@/components/comercio/Manage";
import Flash from "@/components/estudio/Flash";
import { shopAccess } from "@/lib/comercio-dados";
import LawConfig from "@/components/advocacia/Config";
import { isLaw } from "@/lib/advocacia";
import { lawGate } from "@/lib/advocacia-dados";
import RealtyConfig from "@/components/imobiliaria/Config";
import { isRealty } from "@/lib/imobiliaria";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isClinic } from "@/lib/clinica";
import { clinicGate } from "@/lib/clinica-dados";
import ClinicConfig from "@/components/clinica/Config";
import { isPet } from "@/lib/petshop";
import { PetConfig } from "@/components/petshop/Config";
import { getSystem, systemUrl, tenantBase } from "@/lib/tenant";
import { saveBranding } from "@/lib/actions/admin";
import Logo from "@/components/Logo";
import PaymentsForm from "./PaymentsForm";
import { createClient, getUser } from "@/lib/supabase/server";
import { saveAnamnesisQuestions } from "@/lib/actions/estetica";
import TrainingRule from "@/components/musculacao/TrainingRule";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import FoodConfig from "@/components/food/FoodConfig";
import { anamnesisTemplate } from "@/lib/estetica";

export default async function Config({ params, searchParams }: PageProps<"/s/[slug]/admin/configuracoes">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, []);
  await realtyGate(s, []);
  if (isShop(s.niche_slug)) await shopGate(s, "dono");
  else await lawGate(s, []);
  const shop = isShop(s.niche_slug);
  const supabase = await createClient();
  const { data: extra } = await supabase.from("systems").select("anamnesis_questions").eq("id", s.id).maybeSingle();
  const extras = Array.isArray(extra?.anamnesis_questions) ? (extra.anamnesis_questions as string[]) : [];
  const studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), clinic = isClinic(s.niche_slug), realty = isRealty(s.niche_slug), law = isLaw(s.niche_slug), pet = isPet(s.niche_slug);
  const { data: gymCfg } = isGym(s.niche_slug) ? await supabase.from("studio_settings").select("open_training").eq("system_id", s.id).maybeSingle() : { data: null };
  const { user } = await getUser();
  const canEnable = !!process.env.ASAAS_API_KEY && s.owner_id === user?.id;
  const padrao = anamnesisTemplate(s.niche_slug, []);
  return (
    <div className="space-y-6">
      {shop && <Flash sp={await searchParams} />}
      <div className="card">
        <p className="text-sm text-slate-500">Link para divulgar</p>
        <a href={systemUrl(s.slug)} target="_blank" className="font-semibold brand-text underline">{systemUrl(s.slug)}</a>
      </div>

      <form action={saveBranding} className="card grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold sm:col-span-2">Marca e contato</h2>
        <div><label className="label">Nome</label><input name="name" defaultValue={s.name} required className="input" /></div>
        <div><label className="label">Frase de destaque</label><input name="tagline" defaultValue={s.tagline ?? ""} className="input" /></div>
        <div><label className="label">WhatsApp</label><input name="whatsapp" defaultValue={s.whatsapp ?? ""} placeholder="(11) 99999-9999" className="input" /></div>
        <div><label className="label">Endereço</label><input name="address" defaultValue={s.address ?? ""} className="input" /></div>
        <div><label className="label">Cor principal</label><input type="color" name="primary_color" defaultValue={s.primary_color} className="h-11 w-20 rounded-lg border border-slate-300" /></div>
        <div className="flex items-center gap-3">
          <Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={56} />
          <div className="min-w-0"><label className="label">Trocar logo</label><input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className="w-full text-sm" /></div>
        </div>
        {studio || food || clinic || realty || law || shop ? <><input type="hidden" name="loyalty_every" value={s.loyalty_every} /><input type="hidden" name="loyalty_reward" value={s.loyalty_reward} /></> : <>
        <h2 className="mt-2 font-bold sm:col-span-2">Programa de fidelidade</h2>
        <div><label className="label">Atendimentos para ganhar a recompensa</label><input type="number" name="loyalty_every" min={3} max={30} defaultValue={s.loyalty_every} className="input" /></div>
        <div><label className="label">Recompensa</label><input name="loyalty_reward" defaultValue={s.loyalty_reward} className="input" /></div>
        </>}
        <button className="btn sm:col-span-2">Salvar</button>
      </form>

      {pet && <PetConfig slug={s.slug} sp={await searchParams} />}
      {gymCfg && <TrainingRule systemId={s.id} back={`${await tenantBase(s.slug)}/admin/configuracoes`} open={gymCfg.open_training ?? true} />}
      {shop && <ShopConfig c={await shopAccess(s.slug, "dono")} />}
      {law && <LawConfig slug={s.slug} sp={await searchParams} />}
      {realty ? <RealtyConfig slug={s.slug} sp={await searchParams} /> : clinic ? <ClinicConfig slug={s.slug} sp={await searchParams} /> : food ? <FoodConfig slug={s.slug} sp={await searchParams} /> : shop ? null : <div className="card">
        <h2 className="font-bold">Receber pagamentos dos {studio && !gymCfg ? "alunos" : "clientes"}</h2>
        {s.payments_enabled ? (
          <p className="mt-2 text-sm text-green-700">✅ Pagamentos ativos. {law ? "Os honorários" : "As mensalidades"} caem direto na sua conta Asaas (Pix, boleto e cartão).</p>
        ) : !canEnable ? (
          <p className="mt-1 text-sm text-slate-600">O pagamento online pelo site (Pix e cartão) entra em breve. Por enquanto, receba no balcão e lance no Caixa ao fechar o atendimento.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-600">Criamos uma conta Asaas no seu nome para você receber {law ? "os honorários" : "as mensalidades"} dos seus {studio && !gymCfg ? "alunos" : "clientes"}. O Asaas vai pedir a confirmação dos seus documentos por e-mail.</p>
            <PaymentsForm systemId={s.id} />
          </>
        )}
      </div>}
      {!studio && !food && !clinic && !realty && !law && !pet && <form action={saveAnamnesisQuestions} className="card space-y-2">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold">Ficha de anamnese</h2>
        <p className="text-sm text-slate-500">A ficha já vem com {padrao.length} perguntas do seu ramo. Adicione perguntas suas, uma por linha.</p>
        <textarea name="questions" rows={4} defaultValue={extras.join("\n")} className="input" placeholder={"Ex.: Já fez peeling químico?\nComo conheceu o salão?"} />
        <button className="btn">Salvar perguntas</button>
      </form>}
    </div>
  );
}
