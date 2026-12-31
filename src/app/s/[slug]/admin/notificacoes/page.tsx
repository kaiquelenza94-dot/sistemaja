import Link from "next/link";
import { isGym } from "@/lib/musculacao";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { NOTICE_KINDS, loadNotices } from "@/lib/estudio-dados";
import { markNotice } from "@/lib/actions/estudio";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";

export default async function Notificacoes({ params, searchParams }: PageProps<"/s/[slug]/admin/notificacoes">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams, f = one(sp.f);
  await supabase.rpc("studio_routine", { p_system: s.id });
  const all = await loadNotices(supabase, s, systemUrl(s.slug));
  const pend = all.filter((n) => !n.sent), gym = isGym(s.niche_slug), list = pend.filter((n) => !f || n.kind === f);
  return (
    <div className="space-y-4"><Flash sp={sp} />
      <p className="card text-sm text-slate-500">O sistema descobre sozinho quem precisa de um recado e escreve a mensagem.{!gym && " O aluno também vê os avisos dele no app."} O envio pelo WhatsApp é com um clique; o envio 100% automático liga quando a API do WhatsApp for conectada.</p>
      <div className="flex flex-wrap gap-2"><Link href="?" className={!f ? "btn py-1.5" : "btn-outline py-1.5"}>Todos <span className="opacity-70">{pend.length}</span></Link>{NOTICE_KINDS.filter(([k]) => !gym || !["aula", "avaliacao"].includes(k)).map(([k, l]) => { const n = pend.filter((x) => x.kind === k).length; return n || f === k ? <Link key={k} href={`?f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l} <span className="opacity-70">{n}</span></Link> : null; })}</div>
      <div className="card divide-y divide-slate-100 p-0">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Tudo em dia. Nenhum recado para mandar agora. 🎉</p>}
        {list.map((n) => (
          <div key={`${n.studentId}${n.kind}${n.ref}`} className="flex flex-wrap items-center gap-3 p-3 sm:px-5">
            <Link href={`${a}/alunos/${n.studentId}`} className="min-w-40 flex-1"><p className="truncate font-semibold">{n.name}</p><p className="text-xs text-slate-500">{n.title} · {n.detail}</p></Link>
            <WhatsAppButton href={waLink(n.phone, n.message)} label="Enviar" />
            <form action={markNotice}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={`${a}/notificacoes?f=${f}`} /><input type="hidden" name="student_id" value={n.studentId} /><input type="hidden" name="kind" value={n.kind} /><input type="hidden" name="ref" value={n.ref} /><button className="btn-outline px-3 py-1.5 text-xs">✓ Já avisei</button></form>
          </div>
        ))}
      </div>
      {all.length > pend.length && <p className="text-center text-xs text-slate-400">{all.length - pend.length} recado(s) já enviados.</p>}
    </div>
  );
}
