import "server-only";
import { createHash } from "node:crypto";
import { banco, pega, type Sistema } from "@/lib/banco";
import { ErroAsaas } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";

export const resumo = (t: string) => createHash("sha256").update(t).digest("hex");

/** Atende um sistema pela chave dele ("Authorization: Bearer ..."). Cada sistema só enxerga o que é seu. */
export async function atende(req: Request, faz: (s: Sistema) => Promise<unknown>) {
  try {
    const chave = req.headers.get("authorization")?.match(/^Bearer (\S{20,200})$/)?.[1];
    const s = chave && await pega<Sistema | null>(banco().from("sistemas").select("*").eq("chave_hash", resumo(chave)).maybeSingle());
    if (!s) return Response.json({ erro: "chave inválida" }, { status: 401 });
    return Response.json(await faz(s));
  } catch (e) {
    if (e instanceof Recusa) return Response.json({ erro: e.message }, { status: e.status });
    console.error("api", e);
    return Response.json({ erro: e instanceof ErroAsaas ? "O pagamento está fora do ar. Tente de novo." : "Algo falhou. Tente de novo." }, { status: 502 });
  }
}
