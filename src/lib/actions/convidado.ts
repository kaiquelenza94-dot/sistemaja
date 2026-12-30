"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { freeSlots, pickProfessional } from "@/lib/slots";
import { canSaveClients, guestCanBook } from "@/lib/agenda-regras";
import { clientByPhone, registerGuest } from "@/lib/clientes";

export type GuestState = { error?: string; done?: { service: string; pro: string | null; starts_at: string; name: string } };

const DAY = 86400000;
const PER_PHONE = 2, PER_SYSTEM_HOUR = 40, PER_IP_HOUR = 10;
const TAKEN = "Esse horário acabou de ser ocupado. Escolha outro.";

/** Contagem por internet de origem, só na memória do servidor: segura o abuso mais simples, sem guardar dado de ninguém. */
const hits = new Map<string, number[]>();
const recent = (key: string) => (hits.get(key) ?? []).filter((t) => Date.now() - t < 3600000);
function count(key: string) {
  if (hits.size > 5000) hits.clear();
  hits.set(key, [...recent(key), Date.now()]);
}

/** "(11) 97777-6666", ou nulo se não for um telefone brasileiro com DDD. */
function brPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  d = d.replace(/^0/, "");
  if (!/^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(d) || /^(\d)\1+$/.test(d.slice(2))) return null;
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

/**
 * Cliente marca sem criar conta: nome, sobrenome e WhatsApp.
 * Roda com a chave do servidor, então tudo é conferido aqui, e a resposta nunca diz se o telefone já é de algum cliente.
 */
export async function bookAsGuest(_: GuestState, form: FormData): Promise<GuestState> {
  const str = (k: string, max = 80) => String(form.get(k) ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  // Campo escondido: pessoa não vê, robô preenche
  if (str("site")) return { error: "Não consegui marcar. Tente de novo." };
  const first = str("first_name", 40), last = str("last_name", 60), phone = brPhone(str("phone", 30));
  if (first.length < 2 || last.length < 2) return { error: "Digite seu nome e sobrenome." };
  if (!phone) return { error: "Confira o WhatsApp: precisa do DDD e do número completo." };

  const systemId = str("system_id"), serviceId = str("service_id"), start = new Date(str("starts_at", 40));
  const now = Date.now();
  if (Number.isNaN(start.getTime()) || start.getTime() > now + 22 * DAY) return { error: "Escolha o horário de novo." };
  const startsAt = start.toISOString(), date = start.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

  const db = createAdminClient();
  const [{ data: sys }, { data: open }, { data: svc }, { data: pros }] = await Promise.all([
    db.from("systems").select("id, niche_slug").eq("id", systemId).maybeSingle(),
    db.rpc("system_operational", { sid: systemId }),
    db.from("services").select("name, duration_min").eq("id", serviceId).eq("system_id", systemId).eq("active", true).maybeSingle(),
    db.from("professionals").select("id, name").eq("system_id", systemId).eq("active", true),
  ]);
  if (!sys || !open || !guestCanBook(sys.niche_slug)) return { error: "O agendamento sem conta não está disponível aqui." };
  if (!svc) return { error: "Escolha o serviço de novo." };
  let pro = str("professional_id") || null;
  if (pro && !pros?.some((p) => p.id === pro)) return { error: "Escolha o profissional de novo." };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  const key = ip && `${systemId}|${ip}`;
  if (key && recent(key).length >= PER_IP_HOUR) return { error: "Foram muitos agendamentos seguidos. Tente mais tarde ou chame o estabelecimento no WhatsApp." };
  const booked = () => db.from("appointments").select("id", { count: "exact", head: true }).eq("system_id", systemId).eq("status", "confirmed");
  const known = await clientByPhone(db, systemId, phone);
  const upcoming = () => booked().gt("starts_at", new Date(now).toISOString());
  const [{ count: loose }, { count: ofClient }, { count: lastHour }] = await Promise.all([
    upcoming().is("client_id", null).eq("walk_in_phone", phone),
    // Quem já é cliente pode ter vários horários marcados pela equipe: conta só o que entrou no último dia
    known ? upcoming().eq("client_id", known.id).gt("created_at", new Date(now - DAY).toISOString()) : Promise.resolve({ count: 0 }),
    booked().gt("created_at", new Date(now - 3600000).toISOString()),
  ]);
  const mine = (loose ?? 0) + (ofClient ?? 0);
  if (mine >= PER_PHONE) return { error: `Esse WhatsApp já tem ${PER_PHONE} horários marcados. Para marcar mais, entre com uma conta ou chame o estabelecimento.` };
  if ((lastHour ?? 0) >= PER_SYSTEM_HOUR) return { error: "A agenda recebeu muitos pedidos agora. Tente daqui a pouco ou entre com uma conta." };

  if (!(await freeSlots(systemId, serviceId, pro, date)).includes(startsAt)) return { error: TAKEN };
  if (!pro && pros?.length) {
    pro = await pickProfessional(systemId, startsAt, svc.duration_min);
    if (!pro) return { error: TAKEN };
  }
  const endsAt = new Date(start.getTime() + svc.duration_min * 60000).toISOString();
  const { data: made, error } = await db.from("appointments").insert({
    system_id: systemId, service_id: serviceId, professional_id: pro, client_id: null,
    walk_in_name: `${first} ${last}`, walk_in_phone: phone, starts_at: startsAt, ends_at: endsAt,
  }).select("id, created_at").single();
  if (error || !made) return { error: "Não consegui marcar. Tente de novo." };

  // Dois clientes confirmando no mesmo segundo: fica quem gravou primeiro
  const { data: clash } = await db.from("appointments").select("id, professional_id, created_at").eq("system_id", systemId).eq("status", "confirmed")
    .lt("starts_at", endsAt).gt("ends_at", startsAt).neq("id", made.id);
  const lost = (clash ?? []).some((a) => (!pro || !a.professional_id || a.professional_id === pro)
    && (a.created_at < made.created_at || (a.created_at === made.created_at && a.id < made.id)));
  if (lost) {
    await db.from("appointments").delete().eq("id", made.id);
    return { error: TAKEN };
  }
  if (key) count(key);
  // Entra sozinho no cadastro de clientes, depois da resposta: o tempo dela não revela se o telefone já era cliente.
  // Se falhar, o horário continua na agenda com o botão "Cadastrar".
  if (canSaveClients(sys.niche_slug)) after(async () => {
    const err = await registerGuest(systemId, { id: made.id, walk_in_name: `${first} ${last}`, walk_in_phone: phone, notes: null }).catch((e) => String(e));
    if (err) console.error("Cadastro automático:", err);
  });
  revalidatePath("/s/[slug]/admin", "layout");
  return { done: { service: svc.name, pro: pros?.find((p) => p.id === pro)?.name ?? null, starts_at: startsAt, name: first } };
}
