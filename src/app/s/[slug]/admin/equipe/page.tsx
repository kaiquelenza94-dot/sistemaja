import { isShop } from "@/lib/comercio";
import { redirect } from "next/navigation";
import LawTeam from "@/components/advocacia/Team";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyTeam from "@/components/imobiliaria/Team";
import { isClinic } from "@/lib/clinica";
import ClinicTeam from "@/components/clinica/Team";
import { isPet } from "@/lib/petshop";
import { PetStaff } from "@/components/petshop/Config";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveProfessional, deleteProfessional, saveHours, saveCommission, saveBlock, deleteBlock, linkProfessional } from "@/lib/actions/admin";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import FoodTeam from "@/components/food/FoodTeam";
import { saveClassPay } from "@/lib/actions/estudio";
import { WEEKDAYS, todayBR, TZ, time } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";

export default async function Equipe({ params, searchParams }: PageProps<"/s/[slug]/admin/equipe">) {
  const s = await getSystem((await params).slug);
  if (isShop(s.niche_slug)) redirect(`${await tenantBase(s.slug)}/admin/loja/funcionarios`);
  if (isLaw(s.niche_slug)) return <LawTeam slug={s.slug} sp={await searchParams} />;
  if (isRealty(s.niche_slug)) return <RealtyTeam slug={s.slug} sp={await searchParams} />;
  if (isClinic(s.niche_slug)) return <ClinicTeam slug={s.slug} sp={await searchParams} />;
  if (isFood(s.niche_slug)) return <FoodTeam slug={s.slug} sp={await searchParams} />;
  const supabase = await createClient();
  const base = await tenantBase((await params).slug);
  const [{ data: pros }, { data: hours }, { data: blocks }, { data: members }] = await Promise.all([
    supabase.from("professionals").select("*").eq("system_id", s.id).order("name"),
    supabase.from("working_hours").select("*").eq("system_id", s.id),
    supabase.from("schedule_blocks").select("*, professionals(name)").eq("system_id", s.id).gt("ends_at", new Date().toISOString()).order("starts_at").limit(50),
    supabase.from("system_members").select("user_id, role, profiles(full_name, phone)").eq("system_id", s.id).in("role", ["client", "staff", "admin"]).limit(500),
  ]);
  const people = (members ?? []).map((m) => ({ id: m.user_id, role: m.role, p: m.profiles as unknown as { full_name: string | null; phone: string | null } | null }))
    .filter((m) => m.p?.full_name).sort((a, b) => a.p!.full_name!.localeCompare(b.p!.full_name!));
  const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
  const byDay = new Map((hours ?? []).map((h) => [h.weekday, h]));
  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <h2 className="font-bold">Equipe</h2>
        <p className="text-sm text-slate-500">{isStudio(s.niche_slug) ? "Cada professor tem os próprios alunos, aulas e horários individuais." : "Cada profissional tem sua própria agenda. Os clientes podem escolher com quem querem ser atendidos."}</p>
        {pros?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2">
            <form action={saveProfessional} className="flex flex-1 gap-2">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <input name="name" defaultValue={p.name} className="input" required />
              <select name="active" defaultValue={p.active ? "on" : "off"} className="input w-32"><option value="on">Ativo</option><option value="off">Inativo</option></select>
              <button className="btn-outline">Salvar</button>
            </form>
            <form action={saveCommission} className="flex items-center gap-1">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <input name="commission_pct" defaultValue={String(p.commission_pct ?? 0)} className="input w-20" aria-label="Comissão %" />
              <span className="text-sm text-slate-500">%</span>
              <button className="btn-outline">Comissão</button>
            </form>
            {isStudio(s.niche_slug) && <form action={saveClassPay} className="flex items-center gap-1">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value={`${base}/admin/equipe`} />
              <span className="text-sm text-slate-500">R$</span>
              <input name="class_pay" defaultValue={((p.class_pay_cents ?? 0) / 100).toFixed(2).replace(".", ",")} className="input w-24" aria-label="Valor por aula dada" />
              <button className="btn-outline">Por aula</button>
            </form>}
            <form action={deleteProfessional}>
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
              <ConfirmButton message={`Remover ${p.name}?`}>Remover</ConfirmButton>
            </form>
          </div>
        ))}
        <form action={saveProfessional} className="flex gap-2 border-t border-slate-100 pt-3">
          <input type="hidden" name="system_id" value={s.id} />
          <input name="name" placeholder={isStudio(s.niche_slug) ? "Nome do novo professor" : "Nome do novo profissional"} className="input" required />
          <button className="btn shrink-0">Adicionar</button>
        </form>
      </div>

      {isPet(s.niche_slug) && <PetStaff slug={s.slug} sp={await searchParams} />}

      <div className="card space-y-3">
        <h2 className="font-bold">App do {isStudio(s.niche_slug) ? "professor" : "profissional"}</h2>
        <p className="text-sm text-slate-500">
          {isStudio(s.niche_slug) ? "Cada professor pode ter o próprio acesso pelo celular: vê as aulas e os alunos dele, monta treinos e acompanha os ganhos." : "Cada profissional pode ter o próprio acesso pelo celular: vê só a agenda dele, fecha os atendimentos e acompanha a comissão."}{" "}
          Peça para ele criar uma conta no seu site e depois escolha a conta dele aqui. O endereço do app é <b className="brand-text">{base || ""}/pro</b>.
        </p>
        {pros?.filter((p) => p.active).map((p) => (
          <form key={p.id} action={linkProfessional} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
            <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={p.id} />
            <span className="w-40 font-medium">{p.name}</span>
            <select name="user_id" defaultValue={p.user_id ?? ""} className="input w-full sm:w-auto sm:max-w-xs sm:flex-1">
              <option value="">Sem acesso ao app</option>
              {people.map((m) => <option key={m.id} value={m.id}>{m.p!.full_name}{m.p!.phone ? ` · ${m.p!.phone}` : ""}{m.role === "admin" ? " (você)" : ""}</option>)}
            </select>
            <button className="btn-outline">Salvar acesso</button>
          </form>
        ))}
      </div>

      <div className="card space-y-3">
        <h2 className="font-bold">Folgas, férias e bloqueios</h2>
        <p className="text-sm text-slate-500">Horários bloqueados somem do agendamento online. Deixe as horas em branco para bloquear o dia inteiro.</p>
        <form action={saveBlock} className="grid gap-2 sm:grid-cols-6">
          <input type="hidden" name="system_id" value={s.id} />
          <select name="professional_id" className="input sm:col-span-2"><option value="">Todos (estabelecimento)</option>{pros?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <input type="date" name="date" defaultValue={todayBR()} className="input" required aria-label="De" />
          <input type="date" name="date_end" className="input" aria-label="Até (opcional)" />
          <input type="time" name="from" className="input" aria-label="Das" />
          <input type="time" name="to" className="input" aria-label="Até as" />
          <input name="reason" placeholder="Motivo (ex.: almoço, férias)" className="input sm:col-span-5" />
          <button className="btn">Bloquear</button>
        </form>
        {(blocks ?? []).map((b) => (
          <div key={b.id} className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-sm">
            <span>{fmtDay(b.starts_at)} {time(b.starts_at)} → {fmtDay(b.ends_at)} {time(b.ends_at)} · {b.professionals?.name ?? "Todos"}{b.reason ? ` · ${b.reason}` : ""}</span>
            <form action={deleteBlock}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={b.id} /><button className="btn-danger">Remover</button></form>
          </div>
        ))}
      </div>

      <form action={saveHours} className="card space-y-3">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold">Horário de funcionamento</h2>
        {WEEKDAYS.map((d, wd) => {
          const h = byDay.get(wd);
          return (
            <div key={wd} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <label className="flex w-full items-center gap-2 sm:w-28"><input type="checkbox" name={`open_${wd}`} defaultChecked={!!h} /> {d}</label>
              <input type="time" name={`opens_${wd}`} defaultValue={h?.opens.slice(0, 5) ?? "09:00"} className="input w-32" />
              <span>às</span>
              <input type="time" name={`closes_${wd}`} defaultValue={h?.closes.slice(0, 5) ?? "18:00"} className="input w-28 min-w-0" />
            </div>
          );
        })}
        <button className="btn">Salvar horários</button>
      </form>
    </div>
  );
}
