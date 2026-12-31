import { clinicAccess } from "@/lib/clinica-dados";
import { saveClinicService } from "@/lib/actions/clinica";
import { brl } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";

type Svc = { id: string; name: string; duration_min: number; price_cents: number; active: boolean; return_days: number | null; online_ok: boolean; prep: string | null };

/** Consultas, exames e procedimentos, com preparo, retorno e teleconsulta. */
export default async function Services({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, supabase } = await clinicAccess(slug, []);
  const { data } = await supabase.from("services").select("*").eq("system_id", s.id).order("sort").order("name");
  const form = (v?: Svc) => <form action={saveClinicService} className="grid gap-3 sm:grid-cols-5"><Hidden v={{ system_id: s.id, id: v?.id, back: `${a}/servicos` }} /><Field label="Nome" className="sm:col-span-2"><input name="name" defaultValue={v?.name} required maxLength={80} className="input" /></Field><Field label="Minutos"><input type="number" name="duration_min" min={5} max={600} step={5} defaultValue={v?.duration_min ?? 30} className="input" /></Field><Field label="Particular (R$)"><input name="price" defaultValue={v ? (v.price_cents / 100).toFixed(2).replace(".", ",") : ""} placeholder="0,00" className="input" /></Field><Field label="Retorno (dias)"><input type="number" name="return_days" min={0} max={365} defaultValue={v?.return_days ?? ""} placeholder="Sem retorno" className="input" /></Field><Field label="Preparo (o paciente vê ao marcar)" className="sm:col-span-3"><input name="prep" defaultValue={v?.prep ?? ""} maxLength={600} placeholder="Ex.: jejum de 8 horas, trazer exames antigos" className="input" /></Field><Field label="Situação"><select name="active" defaultValue={v?.active === false ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Oculto</option></select></Field><button className="btn self-end">{v ? "Salvar" : "Adicionar"}</button><label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-5"><input type="checkbox" name="online_ok" defaultChecked={v?.online_ok} /> Pode ser feito por teleconsulta</label></form>;
  return (
    <div className="space-y-4"><Flash sp={sp} /><div className="card space-y-3"><h2 className="font-bold">Novo serviço</h2>{form()}<p className="text-xs text-slate-500">O nome aparece no site e na agenda. Os preços por convênio ficam em Convênios.</p></div>
      {(data as Svc[] | null)?.map((v) => <details key={v.id} className={`card ${v.active ? "" : "opacity-60"}`}><summary className="flex cursor-pointer flex-wrap items-center gap-3"><b className="min-w-40 flex-1">{v.name}</b><span className="text-sm text-slate-500">{v.duration_min} min · {v.price_cents ? brl(v.price_cents) : "sem cobrança"}{v.return_days ? ` · retorno em ${v.return_days} dias` : ""}</span>{v.online_ok && <span className="badge bg-violet-100 text-violet-700">Por vídeo</span>}{!v.active && <span className="badge bg-slate-100 text-slate-500">Oculto</span>}</summary><div className="mt-4">{form(v)}</div></details>)}</div>
  );
}
