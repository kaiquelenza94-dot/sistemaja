import { Formulario } from "@/components/Formulario";
import { Marca } from "@/components/Marca";
import { entrar } from "@/lib/acoes";
import { config } from "@/lib/banco";
import { comCor } from "@/lib/formato";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const q = await searchParams, c = await config();
  return <main className="porta marca" style={comCor(c.cor)}><div className="papel pilha"><Marca nome={c.nome} logo={c.logo} /><h1>Entrar</h1>
    {q.sem === "acesso" && <p className="erro" role="alert">Esta conta não tem acesso ao painel.</p>}
    <Formulario acao={entrar} botao="Entrar">
      <label className="campo">E-mail<input type="email" name="email" autoComplete="email" required /></label>
      <label className="campo">Senha<input type="password" name="senha" autoComplete="current-password" required /></label>
    </Formulario></div></main>;
}
