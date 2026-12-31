import { Lateral } from "@/components/Casca";
import { sair } from "@/lib/acoes";
import { asaasDeTeste } from "@/lib/asaas";
import { config } from "@/lib/banco";
import { comCor } from "@/lib/formato";
import { exigeRevendedor } from "@/lib/sessao";

export default async function Casca({ children }: { children: React.ReactNode }) {
  const eu = await exigeRevendedor(), c = await config(), oi = encodeURIComponent(`Olá! Sou ${eu.nome}, revendedor na ${c.nome}, e preciso de ajuda.`);
  const suporte = !c.suporte ? "" : c.suporte.includes("@") ? `mailto:${c.suporte}?subject=Suporte&body=${oi}` : `https://wa.me/${c.suporte}?text=${oi}`;
  return <div className="casca marca" style={comCor(c.cor)}>
    <Lateral menu="revendedor" nome={c.nome} logo={c.logo} quem={eu.nome} sair={sair} suporte={suporte} />
    <main className="miolo">{asaasDeTeste() && <p><span className="selo alerta">Modo de teste: nenhum dinheiro de verdade</span></p>}{!eu.ativo && <p className="erro">Suas vendas novas estão paradas. Quem já é seu cliente continua pagando.</p>}{children}</main>
  </div>;
}
