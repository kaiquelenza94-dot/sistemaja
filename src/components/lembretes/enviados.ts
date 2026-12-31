"use client";
import { useSyncExternalStore } from "react";
import { copy } from "@/lib/copiar";
import { createClient } from "@/lib/supabase/client";

// Lembretes enviados neste aparelho: o cartão do topo e o quadradinho da agenda mudam juntos, na hora do toque.
let sent: ReadonlySet<string> = new Set();
const empty: ReadonlySet<string> = new Set(), waiting = new Set<string>(), subs = new Set<() => void>();
export const reminderKey = (a: { id: string; starts_at: string }) => `${a.id}|${a.starts_at}`;
export const useSent = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => sent, () => empty);

async function save(id: string) {
  const { error } = await createClient().rpc("reminder_mark", { p_appointment: id });
  if (!error) waiting.delete(id);
  return !error;
}
/** O celular pode cortar a internet ao trocar para o WhatsApp: o que não foi salvo tenta de novo na volta. */
export const saveWaiting = () => Promise.all([...waiting].map(save));

/** Chamado no toque do botão que abre o WhatsApp. A mensagem também fica copiada. */
export function markSent(a: { id: string; starts_at: string }, text: string) {
  copy(text);
  waiting.add(a.id);
  // A tela muda só depois de o link abrir: se mudasse já, o botão viraria o do próximo cliente e o WhatsApp abriria a conversa errada
  setTimeout(() => { sent = new Set(sent).add(reminderKey(a)); subs.forEach((f) => f()); }, 500);
  void save(a.id);
}
