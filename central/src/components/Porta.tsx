import { Marca } from "@/components/Marca";
import { config } from "@/lib/banco";
import { comCor } from "@/lib/formato";

/** Moldura das telas de entrar, convite e senha. */
export async function Porta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const c = await config();
  return <main className="porta marca" style={comCor(c.cor)}><div className="papel pilha"><Marca nome={c.nome} logo={c.logo} /><h1>{titulo}</h1>{children}</div></main>;
}
