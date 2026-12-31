import { atende } from "@/lib/api";
import { Recusa } from "@/lib/assinar";
import { banco, pega } from "@/lib/banco";
import { salvaProduto } from "@/lib/revenda";
import { enderecoDoSite } from "@/lib/site";

const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Sistema que um revendedor criou e vende pelo preço dele. Repetir o mesmo código atualiza nome e preço. */
export const POST = (req: Request) => atende(req, async (s) => {
  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const revendedor = await pega<{ id: string; codigo: string } | null>(banco().from("revendedores").select("id, codigo").eq("codigo", texto(c?.revendedor)).maybeSingle());
  if (!revendedor) throw new Recusa("Revendedor não encontrado.", 404);
  if (!texto(c!.codigo)) throw new Recusa("Falta o codigo.");
  const p = await salvaProduto({ sistema: s.id, revendedor, codigo: texto(c!.codigo), nome: texto(c!.nome), centavos: Number(c!.preco), ativo: c!.ativo !== false });
  return { plano: p.codigo, link: `${enderecoDoSite()}/assinar/${s.slug}/${p.codigo}` };
});
