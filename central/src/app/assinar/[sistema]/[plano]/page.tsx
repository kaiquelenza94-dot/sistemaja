import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Formulario } from "@/components/Formulario";
import { Marca } from "@/components/Marca";
import { comprar } from "@/lib/acoes-loja";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { brl, comCor } from "@/lib/formato";
import { marcaDe } from "@/lib/loja";

export const metadata: Metadata = { title: "Assinar" };

/** Link de venda: /assinar/sistema/plano, com ?r=codigo quando a venda é de um revendedor. */
export default async function Assinar({ params, searchParams }: PageProps<"/assinar/[sistema]/[plano]">) {
  const p = await params, r = (await searchParams).r, db = banco();
  const s = await pega<Sistema | null>(db.from("sistemas").select("*").eq("slug", p.sistema).eq("ativo", true).maybeSingle());
  const plano = s && await pega<Plano | null>(db.from("planos").select("*").eq("sistema_id", s.id).eq("codigo", p.plano).eq("ativo", true).maybeSingle());
  if (!s || !plano) notFound();
  const m = await marcaDe(s);
  return <main className="balcao marca" style={comCor(m.cor)}>
    <div className="topo-loja"><div className="placa"><Marca nome={m.nome} logo={m.logo} /></div></div>
    <section className="papel conta-loja pilha">
      <div><p className="mut">{s.nome}: {plano.nome}</p><p className="valor">{brl(plano.centavos)}</p><p className="mut">por mês, até você cancelar</p></div>
      <Formulario acao={comprar} botao="Continuar para o pagamento">
        <input type="hidden" name="sistema" value={s.slug} /><input type="hidden" name="plano" value={plano.codigo} /><input type="hidden" name="r" value={typeof r === "string" ? r : ""} />
        <label className="campo">Nome completo<input type="text" name="nome" autoComplete="name" required maxLength={100} /></label>
        <label className="campo">E-mail<input type="email" name="email" autoComplete="email" required maxLength={200} /></label>
        <label className="campo">CPF ou CNPJ<input type="text" name="documento" inputMode="numeric" required maxLength={18} /></label>
      </Formulario>
    </section>
  </main>;
}
