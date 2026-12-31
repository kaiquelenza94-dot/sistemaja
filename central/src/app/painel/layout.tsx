import { Lateral } from "@/components/Casca";
import { sair } from "@/lib/acoes";
import { asaasDeTeste } from "@/lib/asaas";
import { config } from "@/lib/banco";
import { comCor } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

export default async function Casca({ children }: { children: React.ReactNode }) {
  const user = await exigeDono(), c = await config();
  return <div className="casca marca" style={comCor(c.cor)}>
    <Lateral menu="dono" nome={c.nome} logo={c.logo} quem={user.email ?? ""} sair={sair} />
    <main className="miolo">{asaasDeTeste() && <p><span className="selo alerta">Modo de teste: nenhum dinheiro de verdade</span></p>}{children}</main>
  </div>;
}
