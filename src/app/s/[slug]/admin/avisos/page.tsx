import { isLaw } from "@/lib/advocacia";
import { lawGate } from "@/lib/advocacia-dados";
import { isRealty } from "@/lib/imobiliaria";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { isClinic } from "@/lib/clinica";
import { getSystem } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveAnnouncement, deleteAnnouncement } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";

export default async function Avisos({ params }: PageProps<"/s/[slug]/admin/avisos">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, ["recepcao"]);
  await realtyGate(s, ["gerente", "atendimento"]);
  await lawGate(s, ["socio", "secretaria"]);
  const supabase = await createClient();
  const { data: list } = await supabase.from("announcements").select("*").eq("system_id", s.id).order("created_at", { ascending: false });
  return (
    <div className="space-y-4">
      <form action={saveAnnouncement} className="card space-y-3">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold">Novo aviso para os {isStudio(s.niche_slug) && !isGym(s.niche_slug) ? "alunos" : isClinic(s.niche_slug) ? "pacientes" : "clientes"}</h2>
        <p className="text-sm text-slate-500">{isClinic(s.niche_slug) ? "Mudança de horário, campanhas de vacina, novos profissionais." : isLaw(s.niche_slug) ? "Recesso do fórum, férias do escritório, mudança de endereço." : isRealty(s.niche_slug) ? "Lançamentos, plantões, mudança de horário." : "Promoções, folgas, novidades."} Aparece no início e na aba Avisos {isGym(s.niche_slug) ? "do app" : isStudio(s.niche_slug) ? "do app do aluno" : isClinic(s.niche_slug) ? "da área do paciente" : "da área do cliente"}.</p>
        <div><label className="label">Título</label><input name="title" required maxLength={80} className="input" placeholder="Ex.: Sábado com horário estendido" /></div>
        <div><label className="label">Mensagem</label><textarea name="body" rows={3} maxLength={600} className="input" /></div>
        <button className="btn">Publicar aviso</button>
      </form>
      {(list ?? []).map((a) => (
        <div key={a.id} className="card flex items-start justify-between gap-3">
          <div><p className="font-semibold">{a.title}</p><p className="text-sm text-slate-500">{a.body}</p><p className="mt-1 text-xs text-slate-400">{new Date(a.created_at).toLocaleDateString("pt-BR")}</p></div>
          <form action={deleteAnnouncement}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Apagar este aviso?">Apagar</ConfirmButton></form>
        </div>
      ))}
    </div>
  );
}
