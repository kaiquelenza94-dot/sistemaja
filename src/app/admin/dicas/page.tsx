import { getUser } from "@/lib/supabase/server";
import { saveTip, deleteTip } from "@/lib/actions/venda";

/** Dicas que aparecem no painel dos assinantes. */
export default async function DicasAdmin() {
  const { supabase } = await getUser();
  const { data: tips } = await supabase.from("platform_tips").select("*").order("created_at", { ascending: false });
  return (
    <div className="space-y-6">
      <TipForm />
      <div className="grid gap-4 md:grid-cols-2">
        {tips?.map((t) => (
          <div key={t.id} className="space-y-2"><TipForm t={t} />
            <form action={deleteTip}><input type="hidden" name="id" value={t.id} /><button className="btn-danger">Apagar</button></form></div>
        ))}
      </div>
    </div>
  );
}

function TipForm({ t }: { t?: { id: string; title: string; body: string; published: boolean } }) {
  return (
    <form action={saveTip} className="card space-y-2">
      {t && <input type="hidden" name="id" value={t.id} />}
      <input name="title" defaultValue={t?.title} required placeholder="Título da dica" className="input" />
      <textarea name="body" defaultValue={t?.body} rows={3} placeholder="Texto" className="input" />
      <div className="flex items-center gap-2">
        <select name="published" defaultValue={t?.published ? "1" : "0"} className="input w-auto"><option value="1">Publicada</option><option value="0">Rascunho</option></select>
        <button className="btn">{t ? "Salvar" : "Criar dica"}</button>
      </div>
    </form>
  );
}
