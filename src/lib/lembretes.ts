import { TZ, time } from "@/lib/format";
import { nicheKey } from "@/lib/estetica";

/** Lembrete de horário: vale para os sistemas de agenda (barbearia, salão e pet shop). Clínica, estúdio e os outros têm o próprio. */
export const hasReminders = (niche: string) => ["barbearia", "salao", "petshop"].includes(nicheKey(niche));

export const LEADS: [number, string][] = [[30, "30 minutos antes"], [60, "1 hora antes"], [120, "2 horas antes"], [180, "3 horas antes"], [1440, "1 dia antes"]];
export const DEFAULT_REMINDER = "Olá, {nome}! Passando para lembrar do seu horário na {negocio}: {servico}, {dia} às {hora}. Se precisar remarcar, é só responder aqui. 😊";

export type ReminderSettings = { enabled: boolean; minutes_before: number; message: string | null; accepted_at: string | null; state: "off" | "connecting" | "open" | "down" };
export const REMINDER_OFF: ReminderSettings = { enabled: false, minutes_before: 60, message: null, accepted_at: null, state: "off" };

const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
function dayLabel(iso: string) {
  const d = new Date(iso);
  if (day(d) === day(new Date())) return "hoje";
  if (day(d) === day(new Date(Date.now() + 86400000))) return "amanhã";
  return d.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" });
}

/** Mensagem pronta. A troca é feita de uma vez só, para um nome com {hora} no meio não virar outra coisa. */
export function reminderText(message: string | null | undefined, v: { name: string; business: string; service: string; starts_at: string }) {
  const map: Record<string, string> = { nome: v.name.trim().split(/\s+/)[0], negocio: v.business, servico: v.service, dia: dayLabel(v.starts_at), hora: time(v.starts_at) };
  return (message || DEFAULT_REMINDER).replace(/\{(nome|negocio|servico|dia|hora)\}/g, (_, k: string) => map[k]);
}

/** Situação de cada lembrete, para a agenda e a tela de lembretes. */
export const REMINDER_STATUS: Record<string, [string, string]> = {
  sent: ["🔔 Lembrete enviado", "bg-green-100 text-green-700"], manual: ["🔔 Lembrete enviado por você", "bg-green-100 text-green-700"],
  sending: ["Enviando lembrete", "bg-blue-100 text-blue-700"], retry: ["Tentando de novo", "bg-amber-100 text-amber-700"], failed: ["Lembrete não enviado", "bg-red-100 text-red-700"],
};
