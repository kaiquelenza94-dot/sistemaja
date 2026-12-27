import { Menu } from "./Menu";
import { Marca } from "@/components/Marca";
import { sair } from "@/lib/acoes";
import { asaasDeTeste } from "@/lib/asaas";
import { config } from "@/lib/banco";
import { comCor } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

export default async function Casca({ children }: { children: React.ReactNode }) {
  await exigeDono();
  const c = await config();
  return <div className="casca marca" style={comCor(c.cor)}>
    <header className="menu"><div className="casa"><Marca nome={c.nome} logo={c.logo} /></div><Menu /><form action={sair}><button className="lk">Sair</button></form></header>
    <main className="miolo">{asaasDeTeste() && <p><span className="selo alerta">Modo de teste: nenhum dinheiro de verdade</span></p>}{children}</main>
  </div>;
}
