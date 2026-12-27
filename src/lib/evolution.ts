import "server-only";

/**
 * Conexão com o WhatsApp de cada negócio pelo servidor Evolution API (não oficial). Instalação em docs/lembretes-whatsapp.md.
 * O nome da conexão sai sempre do id do sistema: assim um negócio nunca alcança o WhatsApp de outro.
 */
const API = (process.env.EVOLUTION_API_URL ?? "").replace(/\/+$/, ""), KEY = process.env.EVOLUTION_API_KEY ?? "";
export const whatsReady = () => !!API && !!KEY;
const nameOf = (systemId: string) => `sj-${systemId}`;

type Reply = { status: number; data: Record<string, unknown> };
async function call(method: string, path: string, body?: unknown): Promise<Reply> {
  const res = await fetch(`${API}${path}`, {
    method, headers: { apikey: KEY, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
    cache: "no-store", signal: AbortSignal.timeout(25000),
  });
  return { status: res.status, data: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
}

export type WhatsState = "open" | "connecting" | "close" | "none";
/** "none" = nunca conectou ou foi apagado. Dá erro se o servidor de envio não responder. */
export async function whatsState(systemId: string): Promise<WhatsState> {
  const r = await call("GET", `/instance/connectionState/${nameOf(systemId)}`);
  if (r.status === 404) return "none";
  const state = (r.data.instance as { state?: string } | undefined)?.state;
  if (r.status !== 200 || !state) throw new Error(`Servidor de WhatsApp respondeu ${r.status}`);
  return state === "open" || state === "connecting" ? state : "close";
}

/** Começa do zero e pede o QR code ou, com o número, o código de 8 letras para conectar pelo próprio celular. */
export async function whatsStart(systemId: string, number: string | null) {
  const name = nameOf(systemId);
  await call("DELETE", `/instance/delete/${name}`);
  const r = await call("POST", "/instance/create", {
    instanceName: name, integration: "WHATSAPP-BAILEYS", qrcode: false,
    groupsIgnore: true, rejectCall: false, alwaysOnline: false, readMessages: false, readStatus: false, syncFullHistory: false,
  });
  if (r.status !== 201) throw new Error(`Servidor de WhatsApp respondeu ${r.status}`);
  return whatsCode(systemId, number);
}

export type WhatsCode = { qr: string | null; code: string | null };
/** QR code e código do momento (eles trocam sozinhos a cada poucos segundos). */
export async function whatsCode(systemId: string, number: string | null = null): Promise<WhatsCode> {
  const { data } = await call("GET", `/instance/connect/${nameOf(systemId)}${number ? `?number=${number}` : ""}`);
  return {
    qr: typeof data.base64 === "string" && data.base64.startsWith("data:image/") ? data.base64 : null,
    code: typeof data.pairingCode === "string" ? data.pairingCode : null,
  };
}

export async function whatsStop(systemId: string) {
  const name = nameOf(systemId);
  await call("DELETE", `/instance/logout/${name}`);
  const r = await call("DELETE", `/instance/delete/${name}`);
  if (r.status !== 200 && r.status !== 404) throw new Error(`Servidor de WhatsApp respondeu ${r.status}`);
}

export type SendResult = { status: "sent" | "retry" | "failed"; note: string | null };
export async function whatsSend(systemId: string, number: string, text: string): Promise<SendResult> {
  try {
    const r = await call("POST", `/message/sendText/${nameOf(systemId)}`, { number, text, linkPreview: false });
    if (r.status === 200 || r.status === 201) return { status: "sent", note: null };
    const msg = (r.data.response as { message?: unknown } | undefined)?.message;
    if (Array.isArray(msg) && msg.some((m) => (m as { exists?: boolean } | null)?.exists === false)) return { status: "failed", note: "Este número não tem WhatsApp" };
    return { status: "retry", note: "O WhatsApp não aceitou o envio" };
  } catch (e) {
    // Sem resposta a tempo, a mensagem pode ter saído: melhor pedir para conferir do que mandar duas vezes
    const late = e instanceof Error && e.name === "TimeoutError";
    return late ? { status: "failed", note: "Sem confirmação do WhatsApp. Confira a conversa" } : { status: "retry", note: "O servidor de WhatsApp não respondeu" };
  }
}
