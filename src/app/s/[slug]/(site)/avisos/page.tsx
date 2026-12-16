import { loadMember } from "@/lib/portal";

export default async function Avisos({ params }: PageProps<"/s/[slug]/avisos">) {
  const m = await loadMember((await params).slug, "/avisos");
  return (
    <div className="space-y-3">
      {m.notices.length === 0 && <p className="card text-sm text-slate-500">Nenhum aviso por enquanto.</p>}
      {m.notices.map((n) => (
        <div key={n.id} className="card">
          <p className="font-semibold text-slate-900">{n.title}</p>
          <p className="mt-1 text-sm text-slate-600">{n.body}</p>
          <p className="mt-2 text-xs text-slate-400">{new Date(n.created_at).toLocaleDateString("pt-BR")}</p>
        </div>
      ))}
    </div>
  );
}
