import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isPet } from "@/lib/petshop";
import PetNotices from "@/components/petshop/Notices";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import ClinicReturns from "@/components/clinica/Returns";
import { getSystem, tenantBase, systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { loadReturns } from "@/lib/retornos";
import { markReturnContacted } from "@/lib/actions/estetica";
import { waLink } from "@/lib/whatsapp";

const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export default async function Retornos({ params, searchParams }: PageProps<"/s/[slug]/admin/retornos">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  await realtyGate(s);
  await lawGate(s);
  if (isPet(s.niche_slug)) return <PetNotices slug={slug} sp={await searchParams} />;
  if (isClinic(s.niche_slug)) return <ClinicReturns slug={slug} sp={await searchParams} />;
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const rows = await loadReturns(supabase, s.id, 7);
  const { count: withReturn } = await supabase.from("services").select("id", { count: "exact", head: true }).eq("system_id", s.id).not("return_days", "is", null);
  const late = rows.filter((r) => r.days < 0 && !r.contacted).length;
  const soon = rows.filter((r) => r.days >= 0 && !r.contacted).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Retorno atrasado", String(late), "Já passou da data"], ["Vence em 7 dias", String(soon), "Bom momento para chamar"], ["Já contatados", String(rows.filter((r) => r.contacted).length), "Aguardando resposta"]].map(([l, v, h]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-3xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>
        ))}
      </div>
      {!withReturn && (
        <p className="card text-sm text-slate-500">Nenhum serviço tem prazo de retorno ainda. Defina em <Link href={`${base}/admin/servicos`} className="brand-text font-semibold">Serviços</Link> (ex.: coloração 30 dias, limpeza de pele 45 dias, manicure 15 dias).</p>
      )}
      {rows.length === 0 ? <p className="card text-center text-slate-500">Ninguém para chamar agora. 🎉</p> : (
        <div className="card divide-y divide-slate-100 p-0">
          {rows.map((r) => {
            const wa = waLink(r.phone, `Oi, ${r.name.split(" ")[0]}! Já faz um tempinho desde o seu ${r.service.toLowerCase()} aqui na ${s.name}. Que tal agendar o retorno? É só escolher o horário: ${systemUrl(s.slug)}`);
            return (
              <div key={r.clientId} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`${base}/admin/clientes/${r.clientId}`} className="font-semibold hover:underline">{r.name}</Link>
                  <p className="text-sm text-slate-500">{r.service} em {br(r.lastVisit)} · retorno {r.days < 0 ? `atrasado ${-r.days} dia(s)` : r.days === 0 ? "hoje" : `em ${r.days} dia(s)`} ({br(r.due)})</p>
                </div>
                {r.contacted ? <span className="badge bg-green-100 text-green-700">Contatado</span> : r.days < 0 ? <span className="badge bg-red-100 text-red-700">Atrasado</span> : <span className="badge bg-amber-100 text-amber-700">Em breve</span>}
                {wa && <a href={wa} target="_blank" className="btn py-1.5">Chamar no WhatsApp</a>}
                <form action={markReturnContacted}>
                  <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="client_id" value={r.clientId} />
                  {r.contacted && <input type="hidden" name="undo" value="1" />}
                  <button className="btn-outline py-1.5">{r.contacted ? "Desmarcar" : "Marcar como contatado"}</button>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
