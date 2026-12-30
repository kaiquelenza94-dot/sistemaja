import "server-only";
import { cookies } from "next/headers";

/**
 * Aviso no topo da tela depois de salvar (components/Aviso). Vai num cookie curto porque a tela pode trocar junto.
 * Recebe o erro do banco: só diz que salvou quando salvou.
 */
export async function saved(error?: unknown, text = "Salvo com sucesso") {
  const msg = error ? `erro|${typeof error === "string" ? error : "Não consegui salvar. Confira os dados e tente de novo."}` : `ok|${text}`;
  (await cookies()).set("aviso", msg, { path: "/", maxAge: 20, sameSite: "lax" });
}
