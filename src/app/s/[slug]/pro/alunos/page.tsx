import Link from "next/link";
import { tenantBase } from "@/lib/tenant";
import { currentPro } from "@/lib/pro";
import { one } from "@/lib/estudio-admin";
import { firstName, isStudio } from "@/lib/estudio";
import { allRows } from "@/lib/estudio-dados";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";

type St = { id: string; name: string; phone: string | null; goal: string | null; health_notes: string | null; professional_id: string | null };

export default async function MeusAlunos({ params, searchParams }: PageProps<"/s/[slug]/pro/alunos">) {
  const { slug } = await params;
  const sp = await searchParams;
  const { s, supabase, pro } = await currentPro(slug);
  if (!pro || !isStudio(s.niche_slug)) return null;
  const all = one(sp.f) === "todos", q = one(sp.q).trim().toLowerCase(), base = await tenantBase(slug);
  const rows = await allRows<St>((x, y) => supabase.from("students").select("id, name, phone, goal, health_notes, professional_id").eq("system_id", s.id).eq("active", true).order("name").order("id").range(x, y));
  const list = rows.filter((r) => (all || r.professional_id === pro.id) && (!q || r.name.toLowerCase().includes(q)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><Link href="?" className={all ? "btn-outline py-1.5" : "btn py-1.5"}>Meus alunos</Link><Link href="?f=todos" className={all ? "btn py-1.5" : "btn-outline py-1.5"}>Todos do estúdio</Link>
        <form className="flex flex-1 gap-2"><input type="hidden" name="f" value={all ? "todos" : ""} /><input name="q" defaultValue={q} placeholder="Buscar aluno" aria-label="Buscar aluno" className="input min-w-32 py-1.5" /></form></div>
      <div className="card divide-y divide-slate-100 p-0">
        {!list.length && <p className="p-6 text-center text-sm text-slate-500">{all || q ? "Nenhum aluno encontrado." : "Nenhum aluno ligado a você ainda. O dono escolhe o professor no cadastro do aluno."}</p>}
        {list.map((x) => <div key={x.id} className="flex items-center gap-3 p-3 sm:px-5"><Link href={`${base}/pro/alunos/${x.id}`} className="min-w-0 flex-1"><p className="truncate font-semibold">{x.name}{x.health_notes && <span className="ml-2 text-red-600" title={x.health_notes}>⚠</span>}</p><p className="text-xs text-slate-500">{x.goal ?? "Sem objetivo definido"}</p></Link><WhatsAppButton compact href={waLink(x.phone, `Oi, ${firstName(x.name)}! Aqui é ${pro.name}, da ${s.name}. `)} /></div>)}
      </div>
    </div>
  );
}
