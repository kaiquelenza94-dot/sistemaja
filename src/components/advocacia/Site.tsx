import Link from "next/link";
import { lawAccess, lawSettings, loadTeam } from "@/lib/advocacia-dados";
import { AREAS } from "@/lib/advocacia";
import { saveSite } from "@/lib/actions/advocacia";
import { systemUrl } from "@/lib/tenant";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Check } from "@/components/imobiliaria/bits";
import { Text, type Sp } from "@/components/advocacia/bits";

/** Site do escritório: só informação, como pede o Provimento 205/2021 da OAB. */
export default async function Site({ slug, sp }: { slug: string; sp: Sp }) {
  const { s, a, base, supabase } = await lawAccess(slug, []), month = new Date(new Date().getTime() - 30 * 86400000).toISOString(), [st, team, { count: n }] = await Promise.all([lawSettings(supabase, s.id), loadTeam(supabase, s.id), supabase.from("law_clients").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("source", "site").gte("created_at", month)]), url = systemUrl(s.slug), on = team.filter((p) => p.active && p.on_site && p.oab);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Contatos pelo site", String(n ?? 0), "em 30 dias"], ["Advogados no site", String(on.length), "com OAB e marcados"], ["Áreas de atuação", String(st.areas.length), "na página inicial"]]} />
      <div className="card flex flex-wrap items-center gap-3"><div className="min-w-52 flex-1"><h2 className="font-bold">Seu site</h2><p className="truncate text-sm text-slate-500">{url}</p></div><CopyButton text={url} label="Copiar link" /><a href={base || "/"} target="_blank" className="btn">Abrir site</a></div>
      <p className="card border-amber-300 text-sm"><b>Regras da OAB (Provimento 205/2021).</b> O site informa, não vende: sem preço, desconto ou consulta grátis, sem promessa de resultado, sem lista de clientes nem casos ganhos. Os textos prontos já seguem isso. Confira também as regras da sua seccional.</p>
      <form action={saveSite} className="card grid gap-4"><Hidden v={{ system_id: s.id, back: `${a}/site` }} /><Text name="site_title" label="Título grande" max={90} value={st.site_title} placeholder={s.tagline ?? "Advocacia com atenção a cada caso."} /><Field label="Sobre o escritório"><textarea name="about" rows={5} maxLength={2000} defaultValue={st.about ?? ""} className="input" /></Field><Field label="Áreas de atuação, uma por linha (até 12)"><textarea name="areas" rows={6} defaultValue={st.areas.join("\n")} placeholder={AREAS.slice(0, 5).map(([, l]) => l).join("\n")} className="input" /></Field><Check name="show_team" label="Mostrar os advogados com o número da OAB" on={st.show_team} /><Field label="Aviso de privacidade (LGPD)"><textarea name="privacy_text" rows={4} defaultValue={st.privacy_text} className="input" /></Field><div><button className="btn">Salvar site</button></div></form>
      <p className="card text-sm text-slate-500">Nome, logo e cor ficam em <Link href={`${a}/configuracoes`} className="font-semibold brand-text">Configurações</Link>. Quem aparece no site você marca em <Link href={`${a}/equipe`} className="font-semibold brand-text">Advogados e equipe</Link>.</p>
    </div>
  );
}
