import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isPet } from "@/lib/petshop";
import { petAudience } from "@/lib/petshop-dados";
import Link from "next/link";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem, tenantBase, systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import { saveCampaign, deleteCampaign } from "@/lib/actions/estetica";
import { AUDIENCES, audienceLabel, fillMessage } from "@/lib/estetica";
import { loadReturns } from "@/lib/retornos";
import { waLink } from "@/lib/whatsapp";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { isGym } from "@/lib/musculacao";
import { allRows, loadPresence, loadStudents } from "@/lib/estudio-dados";
import ConfirmButton from "@/components/ConfirmButton";

type Camp = { id: string; title: string; message: string; audience: string; discount_pct: number | null; coupon: string | null; starts_on: string; ends_on: string | null; show_on_site: boolean; active: boolean; sent_count: number };
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const MODELOS = [
  { title: "Aniversariantes do mês", audience: "aniversariantes", discount_pct: 15, coupon: "NIVER15", message: "Feliz aniversário, {nome}! 🎉 Neste mês você ganha {desconto} de desconto em qualquer serviço na {salao}. Use o cupom {cupom} ao agendar." },
  { title: "Volta pra gente", audience: "sumidos", discount_pct: 10, coupon: "VOLTA10", message: "Oi, {nome}! Sentimos sua falta na {salao} 💜 Para o seu retorno, separamos {desconto} de desconto. Cupom: {cupom}." },
  { title: "Renove seu pacote", audience: "pacote_acabando", discount_pct: 10, coupon: "RENOVA", message: "{nome}, seu pacote está acabando! Renovando esta semana você ganha {desconto} de desconto. Cupom: {cupom}." },
];

const MODELOS_ESTUDIO = [
  { title: "Aniversariantes do mês", audience: "aniversariantes", discount_pct: 15, coupon: "NIVER15", message: "Feliz aniversário, {nome}! 🎉 Neste mês você ganha {desconto} de desconto na próxima mensalidade da {salao}. É só falar o cupom {cupom}." },
  { title: "Volte a treinar", audience: "sumidos", discount_pct: 10, coupon: "VOLTA10", message: "Oi, {nome}! Faz tempo que você não aparece na {salao} 💪 Volte esta semana e ganhe {desconto} de desconto. Cupom: {cupom}." },
  { title: "Indique um amigo", audience: "todos", discount_pct: 20, coupon: "AMIGO", message: "{nome}, traga um amigo para a {salao}! Quando ele se matricular, você ganha {desconto} de desconto na mensalidade. Cupom: {cupom}." },
];
const MODELOS_APP = [
  { title: "Volte a treinar", audience: "sumidos", discount_pct: 10, coupon: "VOLTA10", message: "Oi, {nome}! Faz tempo que você não treina com o {salao} 💪 Seu treino da semana está pronto. Volte e ganhe {desconto} de desconto na mensalidade. Cupom: {cupom}." },
  { title: "Indique um amigo", audience: "todos", discount_pct: 20, coupon: "AMIGO", message: "{nome}, chame um amigo para treinar com o {salao}! Quando ele assinar, você ganha {desconto} de desconto na mensalidade. Cupom: {cupom}." },
  { title: "Aniversariantes do mês", audience: "aniversariantes", discount_pct: 15, coupon: "NIVER15", message: "Feliz aniversário, {nome}! 🎉 Neste mês você ganha {desconto} de desconto na mensalidade do {salao}. Cupom: {cupom}." },
];
const MODELOS_FOOD = [
  { title: "Volta pra gente", audience: "sumidos", discount_pct: 10, coupon: "VOLTA10", message: "Oi, {nome}! Faz tempo que você não pede na {salao} 😋 Separamos {desconto} de desconto para hoje. É só usar o cupom {cupom} no nosso cardápio:" },
  { title: "Terça em dobro", audience: "todos", discount_pct: 20, coupon: "TERCA20", message: "{nome}, terça é dia de {salao}! Hoje tem {desconto} de desconto com o cupom {cupom}. Peça direto por aqui:" },
  { title: "Aniversariantes do mês", audience: "aniversariantes", discount_pct: 15, coupon: "NIVER15", message: "Feliz aniversário, {nome}! 🎉 A {salao} te dá {desconto} de desconto para comemorar. Cupom {cupom}:" },
];
const MODELOS_PET = [
  { title: "Aniversário do pet", audience: "aniversariantes", discount_pct: 15, coupon: "NIVERPET", message: "Oi, {nome}! 🎂 Seu pet faz aniversário neste mês e ganha {desconto} de desconto no banho na {salao}. Use o cupom {cupom} ao agendar." },
  { title: "Saudade do cheirinho", audience: "sumidos", discount_pct: 10, coupon: "VOLTA10", message: "Oi, {nome}! Faz tempo que o seu pet não vem à {salao} 🐾 Separamos {desconto} de desconto para o próximo banho. Cupom: {cupom}." },
  { title: "Pacote de banho", audience: "todos", discount_pct: 10, coupon: "PACOTE", message: "{nome}, com o pacote de banhos da {salao} o seu pet fica limpinho o mês todo e você economiza {desconto}. Cupom: {cupom}." },
];
const PET_PUBLICO: [string, string][] = [["todos", "Todos os tutores"], ["aniversariantes", "Pets que fazem aniversário no mês"], ["sumidos", "Sem vir há 60+ dias"], ["retorno", "Banho, vacina ou retorno vencendo"], ["pacote_acabando", "Pacote acabando"]];
const FOOD_PUBLICO: [string, string][] = [["todos", "Todos os clientes"], ["sumidos", "Sem pedir há 30+ dias"], ["aniversariantes", "Aniversariantes do mês"]];
const ESTUDIO_PUBLICO: [string, string][] = [["todos", "Todos os alunos"], ["aniversariantes", "Aniversariantes do mês"], ["sumidos", "Sem treinar há 15+ dias"]];

export default async function Campanhas({ params, searchParams }: PageProps<"/s/[slug]/admin/campanhas">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const { data } = await supabase.from("campaigns").select("*").eq("system_id", s.id).order("created_at", { ascending: false });
  const camps = (data ?? []) as Camp[];
  const sel = camps.find((c) => c.id === sp.c);
  const gym = isGym(s.niche_slug), studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), pet = isPet(s.niche_slug), modelos = pet ? MODELOS_PET : food ? MODELOS_FOOD : gym ? MODELOS_APP : studio ? MODELOS_ESTUDIO : MODELOS, publicos = pet ? PET_PUBLICO : food ? FOOD_PUBLICO : gym ? ESTUDIO_PUBLICO.map(([k, l]): [string, string] => [k, k === "todos" ? "Todos os clientes" : l]) : studio ? ESTUDIO_PUBLICO : AUDIENCES;
  const publico = (k: string) => publicos.find(([x]) => x === k)?.[1] ?? audienceLabel(k);
  const modelo = typeof sp.modelo === "string" ? modelos[Number(sp.modelo)] : undefined;
  const today = todayBR();

  // Público da campanha selecionada
  let audience: { id: string; name: string; phone: string | null }[] = [];
  if (sel && pet) audience = await petAudience(supabase, s, sel.audience);
  else if (sel && studio) {
    const cut = new Date(new Date(`${today}T00:00:00-03:00`).getTime() - 15 * 86400000).toISOString();
    const [students, recent] = await Promise.all([loadStudents(supabase, s.id),
      sel.audience === "sumidos" ? loadPresence(supabase, s.id, isGym(s.niche_slug), cut) : []]);
    const seen = new Set(recent.map((r) => r.student_id));
    audience = students.filter((x) => (sel.audience === "aniversariantes" ? x.birthday?.slice(5, 7) === today.slice(5, 7) : sel.audience === "sumidos" ? !seen.has(x.id) && x.created_at < cut : true));
  } else if (sel && food) {
    const cut = new Date(new Date(`${today}T00:00:00-03:00`).getTime() - 30 * 86400000).toISOString();
    const all = await allRows<{ id: string; name: string; phone: string | null; birthday: string | null; last_order_at: string | null }>((x, y) => supabase.from("food_customers").select("id, name, phone, birthday, last_order_at").eq("system_id", s.id).order("name").order("id").range(x, y));
    audience = all.filter((x) => (sel.audience === "aniversariantes" ? x.birthday?.slice(5, 7) === today.slice(5, 7) : sel.audience === "sumidos" ? !!x.last_order_at && x.last_order_at < cut : true));
  } else if (sel) {
    const { data: members } = await supabase.from("system_members").select("user_id, profiles(full_name, phone, birthday)").eq("system_id", s.id).eq("role", "client").limit(2000);
    const all = (members ?? []).map((m) => {
      const p = m.profiles as unknown as { full_name: string | null; phone: string | null; birthday: string | null } | null;
      return { id: m.user_id, name: p?.full_name || "Cliente", phone: p?.phone ?? null, birthday: p?.birthday ?? null };
    });
    let ids: Set<string> | null = null;
    if (sel.audience === "aniversariantes") ids = new Set(all.filter((c) => c.birthday?.slice(5, 7) === today.slice(5, 7)).map((c) => c.id));
    if (sel.audience === "sumidos") {
      const { data: last } = await supabase.from("appointments").select("client_id, starts_at").eq("system_id", s.id).in("status", ["done", "confirmed"]).not("client_id", "is", null).order("starts_at", { ascending: false }).limit(5000);
      const seen = new Map<string, string>();
      for (const a of last ?? []) if (!seen.has(a.client_id!)) seen.set(a.client_id!, a.starts_at);
      const cut = new Date(Date.now() - 60 * 86400000).toISOString();
      ids = new Set([...seen].filter(([, d]) => d < cut).map(([c]) => c));
    }
    if (sel.audience === "retorno") ids = new Set((await loadReturns(supabase, s.id, 7)).map((r) => r.clientId));
    if (sel.audience === "pacote_acabando") {
      const { data: cs } = await supabase.from("client_sessions").select("client_id, total, used, expires_on").eq("system_id", s.id);
      ids = new Set((cs ?? []).filter((x) => x.total - x.used <= 1 && x.used < x.total && !(x.expires_on && x.expires_on < today)).map((x) => x.client_id));
    }
    audience = all.filter((c) => !ids || ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }

  const form = (c?: Partial<Camp>) => (
    <form key={c?.id ?? `novo-${c?.title ?? ""}`} action={saveCampaign} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="system_id" value={s.id} />
      {c?.id && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="back" value={`${base}/admin/campanhas${c?.id ? `?c=${c.id}` : ""}`} />
      <div><label className="label">Nome da campanha</label><input name="title" required defaultValue={c?.title} className="input" placeholder="Ex.: Dia das Mães" /></div>
      <div><label className="label">Para quem</label><select name="audience" defaultValue={c?.audience ?? "todos"} className="input">{publicos.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div className="sm:col-span-2"><label className="label">Mensagem do WhatsApp</label><textarea name="message" required rows={3} defaultValue={c?.message} className="input" placeholder="Use {nome}, {desconto}, {cupom} e {salao}" /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Desconto (%)</label><input name="discount_pct" type="number" min={1} max={90} defaultValue={c?.discount_pct ?? ""} className="input" /></div>
        <div><label className="label">Cupom</label><input name="coupon" defaultValue={c?.coupon ?? ""} className="input uppercase" /></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Início</label><input type="date" name="starts_on" defaultValue={c?.starts_on ?? today} className="input" /></div>
        <div><label className="label">Fim</label><input type="date" name="ends_on" defaultValue={c?.ends_on ?? ""} className="input" /></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show_on_site" defaultChecked={c?.show_on_site} /> Mostrar como promoção no site{food && ". O cupom já vale no cardápio"}</label>
      <div className="flex items-center justify-end gap-2">
        <select name="active" defaultValue={c?.active === false ? "off" : "on"} className="input w-36"><option value="on">Ativa</option><option value="off">Pausada</option></select>
        <button className="btn">{c?.id ? "Salvar" : "Criar campanha"}</button>
      </div>
    </form>
  );

  return (
    <div className="space-y-6">
      {!sel && (
        <>
          <div className="card space-y-3">
            <h2 className="font-bold">Modelos prontos</h2>
            <div className="flex flex-wrap gap-2">
              {modelos.map((m, i) => <Link key={m.title} href={`${base}/admin/campanhas?modelo=${i}`} className="btn-outline py-1.5">{m.title}</Link>)}
            </div>
          </div>
          <details className="card" open={!!modelo || camps.length === 0}>
            <summary className="cursor-pointer font-bold">+ Nova campanha</summary>
            <div className="mt-4">{form(modelo)}</div>
          </details>
          {camps.length === 0 ? <p className="card text-center text-slate-500">Nenhuma campanha ainda.</p> : (
            <div className="space-y-2">
              {camps.map((c) => (
                <div key={c.id} className="card flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.title} {!c.active && <span className="badge bg-slate-100 text-slate-500">pausada</span>}{c.show_on_site && <span className="badge ml-1 bg-violet-100 text-violet-700">no site</span>}</p>
                    <p className="text-sm text-slate-500">{publico(c.audience)}{c.discount_pct ? ` · ${c.discount_pct}% off` : ""}{c.coupon ? ` · cupom ${c.coupon}` : ""} · {br(c.starts_on)}{c.ends_on ? ` a ${br(c.ends_on)}` : ""}</p>
                  </div>
                  <Link href={`${base}/admin/campanhas?c=${c.id}`} className="btn py-1.5">Enviar</Link>
                  <form action={deleteCampaign}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={c.id} /><ConfirmButton message={`Apagar "${c.title}"?`}>Apagar</ConfirmButton></form>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {sel && (
        <>
          <Link href={`${base}/admin/campanhas`} className="text-sm text-slate-500 hover:underline">← Campanhas</Link>
          <details className="card"><summary className="cursor-pointer font-bold">Editar “{sel.title}”</summary><div className="mt-4">{form(sel)}</div></details>
          <div className="card space-y-1">
            <h2 className="font-bold">Enviar para {audience.length} {audience.length === 1 ? (studio && !gym ? "aluno" : pet ? "tutor" : "cliente") : studio && !gym ? "alunos" : pet ? "tutores" : "clientes"} · {publico(sel.audience)}</h2>
            <p className="text-sm text-slate-500">Cada botão abre o WhatsApp com a mensagem pronta e personalizada. Envio automático em massa entra quando conectarmos a API oficial do WhatsApp.</p>
          </div>
          {audience.length === 0 ? <p className="card text-center text-slate-500">Ninguém nesse público agora.</p> : (
            <div className="card divide-y divide-slate-100 p-0">
              {audience.map((c) => {
                const msg = fillMessage(sel.message, { nome: c.name.split(" ")[0], cupom: sel.coupon, desconto: sel.discount_pct, salao: s.name }) + `\n${systemUrl(s.slug)}`;
                const wa = waLink(c.phone, msg);
                return (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span>{c.name}<span className="text-slate-400">{c.phone ? ` · ${c.phone}` : " · sem telefone"}</span></span>
                    {wa ? <a href={wa} target="_blank" className="btn-outline py-1">WhatsApp</a> : <span className="text-xs text-slate-400">—</span>}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
