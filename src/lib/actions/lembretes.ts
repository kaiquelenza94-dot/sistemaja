"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saved } from "@/lib/aviso";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasReminders, LEADS } from "@/lib/lembretes";
import { waDigits } from "@/lib/whatsapp";
import { whatsCode, whatsReady, whatsStart, whatsState, whatsStop } from "@/lib/evolution";

/** Só o dono do negócio mexe no WhatsApp conectado. O profissional não. */
async function owner(systemId: string) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const [{ data: role }, { data: s }] = await Promise.all([supabase.rpc("system_role", { sid: systemId }), supabase.from("systems").select("niche_slug").eq("id", systemId).maybeSingle()]);
  if (role !== "admin" || !s || !hasReminders(s.niche_slug)) throw new Error("Sem permissão");
  return supabase;
}
const refresh = () => revalidatePath("/s/[slug]/admin", "layout");

export async function saveReminders(form: FormData) {
  const systemId = String(form.get("system_id")), supabase = await owner(systemId);
  const minutes = Number(form.get("minutes_before")), message = String(form.get("message") ?? "").trim().slice(0, 600);
  const { error } = await supabase.from("reminder_settings").upsert({
    system_id: systemId, enabled: form.get("enabled") === "on", minutes_before: LEADS.some(([m]) => m === minutes) ? minutes : 60, message: message.length >= 10 ? message : null,
  }, { onConflict: "system_id" });
  refresh();
  await saved(error ?? (message && message.length < 10 ? "A mensagem ficou curta demais, então voltou o texto padrão." : null));
}

export type LinkStatus = { state: "off" | "connecting" | "open"; qr?: string | null; code?: string | null; error?: string };
const DOWN = "O servidor de WhatsApp não respondeu. Tente de novo em alguns minutos.";
const mark = (systemId: string, row: Record<string, unknown>) =>
  createAdminClient().from("reminder_settings").upsert({ system_id: systemId, state_at: new Date().toISOString(), ...row }, { onConflict: "system_id" });

/** Gera o QR code ou o código. Só depois do aceite do risco; quando conectar, o envio automático já fica ligado. */
export async function connectWhats(systemId: string, accepted: boolean, phone: string | null): Promise<LinkStatus> {
  await owner(systemId);
  if (!whatsReady()) return { state: "off", error: "O envio automático ainda não foi ligado na plataforma." };
  if (!accepted) return { state: "off", error: "Marque que você entendeu o aviso para continuar." };
  const number = phone === null ? null : waDigits(phone);
  if (phone !== null && !number) return { state: "off", error: "Digite o número com DDD." };
  try {
    const state = (await whatsState(systemId)) === "open" ? "open" : "connecting";
    const c = state === "open" ? null : await whatsStart(systemId, number);
    const { error } = await mark(systemId, { state, enabled: true, accepted_at: new Date().toISOString() });
    if (error) return { state: "off", error: "Não foi possível salvar. Tente de novo." };
    if (state === "open") refresh();
    return { state, ...c };
  } catch { return { state: "off", error: DOWN }; }
}

/** Consultado pela tela enquanto o QR code está aberto. */
export async function checkWhats(systemId: string): Promise<LinkStatus> {
  await owner(systemId);
  if (!whatsReady()) return { state: "off" };
  try {
    const state = await whatsState(systemId);
    if (state === "open") { await mark(systemId, { state: "open" }); refresh(); return { state: "open" }; }
    if (state === "connecting") return { state: "connecting", ...(await whatsCode(systemId)) };
    return { state: "off", error: "O código venceu. Gere outro." };
  } catch { return { state: "off", error: DOWN }; }
}

export async function disconnectWhats(form: FormData) {
  const systemId = String(form.get("system_id"));
  await owner(systemId);
  // Se o servidor não responder, o erro aparece: dizer "desconectado" com o aparelho ainda ligado seria pior
  if (whatsReady()) await whatsStop(systemId);
  await mark(systemId, { state: "off", enabled: false });
  refresh();
}
