import { atende } from "@/lib/api";
import { Recusa } from "@/lib/assinar";
import { banco, config, pega, type Revendedor } from "@/lib/banco";
import { paraCodigo } from "@/lib/formato";
import { carteira, convida } from "@/lib/revenda";
import { enderecoDoSite } from "@/lib/site";

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** O sistema cadastra quem revende nele. Trocar a carteira ou a taxa de quem já existe é só pelo painel. */
export const POST = (req: Request) => atende(req, async () => {
  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null, codigo = texto(c?.codigo), nome = texto(c?.nome).slice(0, 80), db = banco();
  if (!codigo || codigo !== paraCodigo(codigo)) throw new Recusa("O codigo usa letras minúsculas, números e traço, até 40.");
  if (!nome) throw new Recusa("Falta o nome.");
  const ja = await pega<Revendedor | null>(db.from("revendedores").select("*").eq("codigo", codigo).maybeSingle());
  if (ja && ja.carteira !== texto(c?.carteira).toLowerCase()) throw new Recusa("Este código já é de outro revendedor.", 409);
  const r = ja ?? await pega<Revendedor>(db.from("revendedores").insert({ codigo, nome, email: texto(c?.email).slice(0, 200), carteira: await carteira(texto(c?.carteira)), tipo: "percentual", valor: 0, taxa: (await config()).taxa }).select("*").single());
  // Quem ainda não entrou recebe um convite novo a cada pedido; o anterior deixa de valer
  return { codigo: r.codigo, taxa: Number(r.taxa), painel: r.user_id || !r.email ? `${enderecoDoSite()}/entrar` : await convida(r.id) };
});
