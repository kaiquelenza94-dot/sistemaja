import "server-only";
import { generateVAPIDKeys, sendNotification, type VapidKeys } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

/** Par de chaves dos avisos: criado uma vez e guardado numa tabela que só o servidor lê. */
async function keys() {
  const db = createAdminClient(), read = async () => { const { data } = await db.from("nutri_server").select("value").eq("key", "vapid").maybeSingle(); return data ? (JSON.parse(data.value) as VapidKeys) : null; };
  const had = await read();
  if (had) return had;
  // Dois pedidos ao mesmo tempo: vale o primeiro que gravou.
  await db.from("nutri_server").upsert({ key: "vapid", value: JSON.stringify(generateVAPIDKeys()) }, { onConflict: "key", ignoreDuplicates: true });
  return read();
}
export async function vapidPublic(): Promise<string | null> {
  try { return (await keys())?.publicKey ?? null; } catch { return null; }
}
type Due = { system_id: string; client_id: string; kind: string; title: string; body: string; path: string };
type Device = { endpoint: string; system_id: string; client_id: string; p256dh: string; auth: string; base: string };
/** Envia o que está na hora. Aparelho que saiu do ar (404 ou 410) é apagado. */
export async function sendDue() {
  const db = createAdminClient(), pair = await keys();
  if (!pair) throw new Error("sem chaves");
  const { data, error } = await db.rpc("nutri_due");
  if (error) throw new Error(error.message);
  const due = (data ?? []) as Due[];
  if (!due.length) return { avisos: 0, enviados: 0, falhas: 0 };
  const { data: site } = await db.from("nutri_server").select("value").eq("key", "site").maybeSingle(), subject = site?.value?.startsWith("https://") ? site.value : "https://usesistemaja.com.br";
  const { data: devs } = await db.from("nutri_push").select("endpoint, system_id, client_id, p256dh, auth, base").in("client_id", [...new Set(due.map((d) => d.client_id))]);
  const jobs = due.flatMap((d) => ((devs ?? []) as Device[]).filter((x) => x.client_id === d.client_id && x.system_id === d.system_id).map((x) => ({ d, x })));
  let sent = 0, failed = 0;
  for (let i = 0; i < jobs.length; i += 25) await Promise.all(jobs.slice(i, i + 25).map(async ({ d, x }) => {
    try {
      await sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, JSON.stringify({ title: d.title, body: d.body, url: `${x.base}${d.path}`, tag: d.kind.split(":")[0] === "water" ? "agua" : d.kind }), { vapidDetails: { subject, ...pair }, TTL: 3600, timeout: 8000 });
      sent++;
    } catch (e) { failed++; if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await db.from("nutri_push").delete().eq("endpoint", x.endpoint); }
  }));
  return { avisos: due.length, enviados: sent, falhas: failed };
}
export async function cronToken() {
  return ((await createAdminClient().from("nutri_server").select("value").eq("key", "cron").maybeSingle()).data?.value ?? null) as string | null;
}
