import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Cifra as chaves das contas dos revendedores. Quem pegar só o banco não consegue usar.
export const cofreLigado = () => (process.env.COFRE_SEGREDO?.length ?? 0) >= 32;
function segredo() {
  if (!cofreLigado()) throw new Error("COFRE_SEGREDO não configurado");
  return createHash("sha256").update(process.env.COFRE_SEGREDO!).digest();
}
/** O dono (id do revendedor) entra na conta: a chave de um não abre no cadastro de outro. */
export function guarda(texto: string, dono: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", segredo(), iv).setAAD(Buffer.from(dono)), corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString("base64");
}
export function abre(guardado: string, dono: string) {
  const b = Buffer.from(guardado, "base64"), d = createDecipheriv("aes-256-gcm", segredo(), b.subarray(0, 12)).setAAD(Buffer.from(dono)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
