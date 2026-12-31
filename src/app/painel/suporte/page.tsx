import { getUser } from "@/lib/supabase/server";

export default async function SuportePage() {
  const { supabase } = await getUser();
  const [{ data: cfg }, { data: tips }] = await Promise.all([
    supabase.from("platform_settings").select("support_whatsapp,support_email").maybeSingle(),
    supabase.from("platform_tips").select("id,title,body").eq("published", true).order("created_at", { ascending: false }),
  ]);
  const zap = cfg?.support_whatsapp?.replace(/\D/g, "");
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <div className="card space-y-3">
        <h3 className="font-bold">Fale com o suporte</h3>
        {zap ? <a className="btn w-full" target="_blank" href={`https://wa.me/55${zap.replace(/^55/, "")}`}>WhatsApp {cfg?.support_whatsapp}</a> : <p className="text-sm text-slate-500">Canal de suporte ainda não configurado.</p>}
        {cfg?.support_email && <p className="text-sm text-slate-500">E-mail: {cfg.support_email}</p>}
      </div>
      <div className="card">
        <h3 className="mb-3 font-bold">Dicas para vender mais</h3>
        {tips?.length ? <ul className="divide-y divide-slate-100">{tips.map((t) => <li key={t.id} className="py-3"><b>{t.title}</b><p className="text-sm text-slate-500">{t.body}</p></li>)}</ul> : <p className="text-sm text-slate-400">Nenhuma dica publicada ainda.</p>}
      </div>
    </div>
  );
}
