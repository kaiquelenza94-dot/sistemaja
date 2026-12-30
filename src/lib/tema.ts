import "server-only";
import { cookies } from "next/headers";
import { isHex, isLightColor } from "@/lib/cores";

/** Sol ou lua: vale a escolha guardada no aparelho; sem escolha, o tom do fundo do sistema; sem fundo, escuro. */
export async function isLight(background?: string | null) {
  const v = (await cookies()).get("tema")?.value;
  if (v === "claro" || v === "escuro") return v === "claro";
  return isHex(background) && isLightColor(background);
}

export const themeClass = (light: boolean) => (light ? "tema-claro" : "tema-escuro");

/** Quem troca a cor do fundo vê o resultado no modo que combina com ela. */
export async function matchTheme(background: string) {
  (await cookies()).set("tema", isLightColor(background) ? "claro" : "escuro", { path: "/", maxAge: 31536000, sameSite: "lax" });
}
