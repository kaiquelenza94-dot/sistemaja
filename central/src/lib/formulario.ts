import "server-only";
import { revalidatePath } from "next/cache";
import { ErroAsaas } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";
import { centavos, ehUuid, paraCodigo } from "@/lib/formato";
import { enderecoDoSite } from "@/lib/site";

export type Estado = { erro?: string; certo?: string; segredo?: string; link?: string };
/** Erro com texto pronto para a tela. */
export class Aviso extends Error {}

/** Roda e transforma o erro em texto. Erro inesperado vai para o registro, não para a tela. */
export async function tenta(onde: string, faz: () => Promise<Estado>): Promise<Estado> {
  try { const r = await faz(); revalidatePath(onde, "layout"); return r; } catch (e) {
    const code = (e as { code?: string }).code;
    // P0001 = recusa escrita por nós dentro do banco
    if (e instanceof Aviso || e instanceof ErroAsaas || e instanceof Recusa || (code === "P0001" && e instanceof Error)) return { erro: (e as Error).message };
    if (code === "23505") return { erro: "Já existe outro com este nome, endereço ou código." };
    console.error(onde, e);
    return { erro: "Não consegui salvar. Tente de novo." };
  }
}
export const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const id = (f: FormData, k = "id") => { const v = t(f, k); if (!ehUuid(v)) throw new Aviso("Não encontrei este item. Atualize a página."); return v; };
export const codigo = (v: string) => { const c = paraCodigo(v); if (!c) throw new Aviso("Use letras e números no endereço."); return c; };
/** Só https, para o aviso e o segredo não viajarem abertos. No teste local, vale http para a própria máquina. */
export function endereco(v: string) {
  if (!v) return "";
  try { const u = new URL(v); if (u.protocol === "https:" || (u.protocol === "http:" && u.hostname === "localhost" && enderecoDoSite().startsWith("http://localhost"))) return u.toString(); } catch { /* cai no aviso */ }
  throw new Aviso("O endereço precisa começar com https://");
}
export function marca(f: FormData) {
  const nome = t(f, "nome").slice(0, 60), cor = t(f, "cor"), logo = t(f, "logo");
  if (!nome) throw new Aviso("Escreva o nome.");
  if (cor && !/^#[0-9a-f]{6}$/.test(cor)) throw new Aviso("Escolha uma cor da lista.");
  if (logo && (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 400_000)) throw new Aviso("Não consegui usar essa logo. Tente outra imagem.");
  return { nome, cor, logo };
}
export function preco(f: FormData) {
  const v = centavos(f.get("preco"));
  if (!(v >= 500 && v <= 5_000_000)) throw new Aviso("O preço vai de R$ 5,00 a R$ 50.000,00.");
  return v;
}
