import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isDate } from "@/lib/estudio";

/** Leitura de formulários e retorno com mensagem, usados pelas ações do estúdio e do restaurante. */
export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const opt = (f: FormData, k: string, max = 200) => str(f, k).slice(0, max) || null;
export const date = (f: FormData, k: string) => (isDate(str(f, k)) ? str(f, k) : null);
export const dec = (f: FormData, k: string) => { const n = Number(str(f, k).replace(",", ".")); return str(f, k) && Number.isFinite(n) ? n : null; };
export const int = (f: FormData, k: string, min: number, max: number, def: number) => { const n = Math.trunc(Number(str(f, k))); return str(f, k) && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

/** Volta para a tela com a mensagem de sucesso ou de erro. */
export function done(form: FormData, error?: { message: string } | null, ok?: string): never {
  revalidatePath("/s/[slug]", "layout");
  const b = str(form, "back");
  const to = b.startsWith("/") && !b.startsWith("//") ? b : "/";
  const u = new URL(to, "http://x");
  u.searchParams.delete("ok"); u.searchParams.delete("erro");
  if (error) u.searchParams.set("erro", friendly(error.message)); else if (ok) u.searchParams.set("ok", ok);
  redirect(u.pathname + u.search);
}
/** Mensagens das nossas funções já vêm em português; erros internos do banco viram um texto simples. */
export const friendly = (m: string) => (/violates|syntax|column|relation|invalid input|permission denied|JWT|schema/i.test(m) ? "Não foi possível salvar. Confira os dados e tente de novo." : m.slice(0, 160));
