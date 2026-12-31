import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rootUrl } from "@/lib/tenant";

type Admin = ReturnType<typeof createAdminClient>;
export const LINK_DAYS = 7;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Link curto para criar a senha, no nosso próprio endereço: /senha/<conta + segredo>.
 * Não usa o link do Supabase, que depende do "Site URL" de lá, vence em 1 hora e é gasto só de abrir
 * (a prévia do WhatsApp já gastava). Só a impressão digital do segredo fica guardada na conta.
 */
export async function createPasswordLink(admin: Admin, userId: string) {
  const secret = randomBytes(12).toString("base64url");
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { senha_link: { h: hash(secret), exp: Date.now() + LINK_DAYS * 86400000 } },
  });
  if (error) return "";
  return rootUrl(`/senha/${Buffer.from(userId.replace(/-/g, ""), "hex").toString("base64url")}${secret}`);
}

/** Conta dona do link, ou null se ele não existe, venceu ou já foi usado. */
export async function readPasswordLink(admin: Admin, token: string) {
  if (!/^[\w-]{38}$/.test(token)) return null;
  const id = Buffer.from(token.slice(0, 22), "base64url").toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  const { data } = await admin.auth.admin.getUserById(id);
  const link = data?.user?.app_metadata?.senha_link as { h: string; exp: number } | undefined;
  if (!data?.user?.email || !link?.h || link.exp < Date.now()) return null;
  const a = Buffer.from(link.h), b = Buffer.from(hash(token.slice(22)));
  return a.length === b.length && timingSafeEqual(a, b) ? data.user : null;
}
