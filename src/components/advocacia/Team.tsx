import { lawAccess, loadTeam, type Person } from "@/lib/advocacia-dados";
import { LAW_JOBS, lawJobLabel } from "@/lib/advocacia";
import { savePerson } from "@/lib/actions/advocacia";
import { UFS } from "@/lib/clinica";
import { linkMember } from "@/lib/actions/clinica";
import { systemUrl } from "@/lib/tenant";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import { Check } from "@/components/imobiliaria/bits";
import { OnePhoto } from "@/components/imobiliaria/PhotoUpload";
import { Choice, Text, type Sp } from "@/components/advocacia/bits";

/** Advogados e equipe: função, OAB, meta de horas, acompanhamento do diário e acesso. */
export default async function Team({ slug, sp }: { slug: string; sp: Sp }) {
  const { s, a, supabase, user } = await lawAccess(slug, []), back = `${a}/equipe`;
  const [team, { data: members }] = await Promise.all([loadTeam(supabase, s.id), supabase.from("system_members").select("user_id, profiles(full_name, phone)").eq("system_id", s.id).limit(1000)]);
  const people = (members ?? []).map((m) => ({ id: m.user_id as string, p: m.profiles as unknown as { full_name: string | null; phone: string | null } | null })).filter((m) => m.p?.full_name).sort((x, y) => x.p!.full_name!.localeCompare(y.p!.full_name!));
  if (!people.some((p) => p.id === user.id)) people.unshift({ id: user.id, p: { full_name: user.email?.split("@")[0] ?? "Você", phone: null } });
  // a foto vai para a pasta pública de logos, na pasta de quem está logado
  const form = (g?: Person) => <form action={savePerson} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: g?.id, back }} /><Text name="name" label="Nome" required max={80} value={g?.name} className="sm:col-span-2" /><Choice name="job" label="Função" list={LAW_JOBS} value={g?.job ?? "advogado"} /><Choice name="active" label="Situação" list={[["on", "Ativo"], ["off", "Inativo"]]} value={g?.active === false ? "off" : "on"} />
    <Text name="oab" label="Número da OAB" max={10} value={g?.oab} placeholder="123456" /><Field label="UF da OAB"><select name="oab_uf" defaultValue={g?.oab_uf ?? ""} className="input"><option value="">UF</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></Field><Text name="phone" label="WhatsApp" max={30} value={g?.phone} /><Field label="Meta de horas por mês"><input type="number" name="goal_hours" min={0} max={400} defaultValue={g ? Math.round(g.goal_minutes / 60) : 0} className="input" /></Field>
    <Text name="areas" label="Áreas em que atua" max={120} value={g?.areas} placeholder="Família, consumidor" className="sm:col-span-2" /><Text name="bio" label="Apresentação no site" max={400} value={g?.bio} className="sm:col-span-2" /><div className="sm:col-span-4"><OnePhoto systemId={user.id} bucket="logos" name="photo_url" value={g?.photo_url ?? null} face /></div><div className="flex flex-wrap items-center gap-5 sm:col-span-3"><Check name="on_site" label="Aparece no site" on={g?.on_site} /><Check name="capture_on" label="Buscar publicações desta OAB" on={g?.capture_on} /></div><div className="sm:text-right"><button className="btn">{g ? "Salvar" : "Cadastrar"}</button></div></form>;
  return (
    <div className="space-y-6"><Flash sp={sp} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{LAW_JOBS.map(([k, l, d]) => <div key={k} className="card p-5"><p className="font-bold">{l} <span className="text-slate-400">{team.filter((g) => g.active && g.job === k).length}</span></p><p className="mt-1 text-sm text-slate-500">{d}.</p></div>)}</div>
      <details className="card" open={!team.length}><summary className="cursor-pointer font-bold">+ Nova pessoa na equipe</summary><div className="mt-4">{form()}</div></details>
      {team.map((g) => { const on = people.find((x) => x.id === g.user_id); return (
        <div key={g.id} className={`card space-y-4 ${g.active ? "" : "opacity-60"}`}><div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {g.photo_url ? <img src={g.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="brand-soft brand-text flex h-12 w-12 items-center justify-center rounded-full font-bold">{g.name[0]?.toUpperCase()}</span>}
          <div className="min-w-40 flex-1"><h3 className="font-bold">{g.name}</h3><p className="text-sm text-slate-500">{[lawJobLabel(g.job), g.oab && `OAB ${g.oab_uf} ${g.oab}`, g.areas, g.goal_minutes ? `meta ${Math.round(g.goal_minutes / 60)} h por mês` : ""].filter(Boolean).join(" · ")}</p></div>{g.capture_on && <span className="badge bg-violet-100 text-violet-700">Diário acompanhado</span>}<span className={`badge ${on ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{on ? "Com acesso" : "Sem acesso"}</span></div>
          <details><summary className="cursor-pointer text-sm font-semibold brand-text">Editar cadastro</summary><div className="mt-3">{form(g)}</div></details>
          <form action={linkMember} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3"><Hidden v={{ system_id: s.id, id: g.id, back }} /><Field label="Conta que acessa como essa pessoa" className="min-w-56 flex-1"><select name="user_id" defaultValue={g.user_id ?? ""} className="input"><option value="">Sem acesso</option>{people.map((x) => <option key={x.id} value={x.id}>{x.p!.full_name}{x.p!.phone ? ` · ${x.p!.phone}` : ""}{x.id === user.id ? " (você)" : ""}</option>)}</select></Field><button className="btn-outline">Salvar acesso</button></form></div>); })}
      <div className="card flex flex-wrap items-center justify-between gap-3 text-sm"><span className="min-w-0 flex-1"><b>Como dar acesso</b><span className="block text-slate-500">A pessoa cria a conta em {systemUrl(s.slug)}/cadastro, você escolhe a conta dela aqui e salva. Ela entra pelo mesmo site e já cai nas telas da função dela. Mudar a função ou o acesso fica no registro.</span></span><CopyButton text={`${systemUrl(s.slug)}/cadastro`} label="Copiar link" /></div>
    </div>
  );
}
