"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saved } from "@/lib/aviso";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientByPhone, clientError, createManualClient, isManualClient, noteFor, registerGuest } from "@/lib/clientes";
import { pickProfessional } from "@/lib/slots";

export type FormState = { error?: string; ok?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const refresh = () => revalidatePath("/s/[slug]/admin", "layout");

async function team(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id");
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: systemId });
  if (!ok) throw new Error("Sem permissão");
  return { supabase, systemId };
}

const clientFrom = (f: FormData) => ({ name: str(f, "name").slice(0, 80), phone: str(f, "phone").slice(0, 30), birthday: str(f, "birthday"), notes: str(f, "notes").slice(0, 2000) });

/** Equipe cadastra um cliente direto, sem mandar link. */
export async function registerClientManually(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, systemId } = await team(form);
  const r = await createManualClient(supabase, systemId, clientFrom(form));
  if (r.error) return { error: r.error };
  refresh();
  await saved(null, "Cliente cadastrado com sucesso");
  return { ok: r.id };
}

/** Corrige nome, WhatsApp e aniversário de um cliente que a própria equipe cadastrou. */
export async function updateManualClient(_: FormState, form: FormData): Promise<FormState> {
  const { systemId } = await team(form);
  const id = str(form, "user_id"), c = clientFrom(form);
  const err = clientError(c);
  if (err) return { error: err };
  if (!(await isManualClient(systemId, id))) return { error: "Esse cliente criou a própria conta. Só ele pode mudar os dados, em Meu perfil." };
  const { error } = await createAdminClient().from("profiles").update({
    full_name: c.name, phone: c.phone || null, birthday: /^\d{4}-\d{2}-\d{2}$/.test(c.birthday) ? c.birthday : null,
  }).eq("id", id);
  if (error) return { error: "Não consegui salvar. Tente de novo." };
  refresh();
  await saved();
  return { ok: id };
}

/** Marca um horário pela agenda: cliente do cadastro, cliente novo ou só o nome de quem está no balcão. */
export async function bookFromAgenda(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, systemId } = await team(form);
  const date = str(form, "date"), hour = str(form, "time");
  const { data: svc } = await supabase.from("services").select("duration_min").eq("id", str(form, "service_id")).eq("system_id", systemId).maybeSingle();
  if (!svc || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(hour)) return { error: "Confira serviço, data e hora." };
  const start = new Date(`${date}T${hour}:00-03:00`);
  const end = new Date(start.getTime() + svc.duration_min * 60000);
  const force = form.get("force") === "on";

  let clientId = str(form, "client_id") || null;
  let created = false, notes = str(form, "notes");
  const name = str(form, "name").slice(0, 80), phone = str(form, "phone").slice(0, 30);
  if (clientId) {
    const { data: m } = await supabase.from("system_members").select("user_id").eq("system_id", systemId).eq("user_id", clientId).maybeSingle();
    if (!m) return { error: "Escolha o cliente de novo." };
  } else if (name.length < 2) return { error: "Escolha um cliente ou digite o nome de quem vai ser atendido." };

  let pro = str(form, "professional_id") || null;
  if (!pro) {
    pro = await pickProfessional(systemId, start.toISOString(), svc.duration_min);
    if (!pro && !force) return { error: "Nenhum profissional está livre nesse horário. Marque \"Encaixar mesmo assim\" para forçar." };
  } else if (!force) {
    const { data: busy } = await supabase.rpc("busy_slots", { sid: systemId, day_start: start.toISOString(), day_end: end.toISOString() });
    if (((busy ?? []) as { professional_id: string | null }[]).some((b) => !b.professional_id || b.professional_id === pro)) {
      return { error: "Esse horário já está ocupado ou bloqueado. Marque \"Encaixar mesmo assim\" para forçar." };
    }
  }

  // O cadastro vem depois de conferir o horário, para não criar cliente de um agendamento que não aconteceu
  if (!clientId && form.get("save_client") === "on") {
    // WhatsApp que já é de um cliente: usa o cadastro que existe, sem repetir
    const known = await clientByPhone(supabase, systemId, phone);
    if (known) {
      clientId = known.id;
      notes = noteFor(known.name, name, notes);
    } else {
      const r = await createManualClient(supabase, systemId, { name, phone });
      if (r.error) return { error: r.error };
      clientId = r.id!;
      created = true;
    }
  }
  const { error } = await supabase.from("appointments").insert({
    system_id: systemId, service_id: str(form, "service_id"), professional_id: pro, client_id: clientId,
    walk_in_name: clientId ? null : name, walk_in_phone: clientId ? null : phone || null,
    starts_at: start.toISOString(), ends_at: end.toISOString(), notes: notes.slice(0, 300) || null,
  });
  if (error) return { error: "Não consegui marcar. Tente de novo." };
  refresh();
  await saved(null, created ? "Horário marcado e cliente cadastrado" : "Horário marcado com sucesso");
  return { ok: "1" };
}

/** Um toque na agenda: quem marcou sem conta (ou veio no balcão) entra no cadastro de clientes. */
export async function addGuestToClients(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, systemId } = await team(form);
  const { data: a } = await supabase.from("appointments").select("id, client_id, walk_in_name, walk_in_phone, notes").eq("id", str(form, "id")).eq("system_id", systemId).maybeSingle();
  if (!a) return { error: "Não achei esse agendamento." };
  if (a.client_id) return { ok: "1" };
  const err = await registerGuest(systemId, a);
  if (err) return { error: err };
  refresh();
  revalidatePath("/s/[slug]/pro", "page");
  await saved(null, "Cliente cadastrado com sucesso");
  return { ok: "1" };
}
