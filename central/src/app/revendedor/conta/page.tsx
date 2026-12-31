import Link from "next/link";
import { exigeRevendedor } from "@/lib/sessao";

export default async function Conta() {
  const eu = await exigeRevendedor();
  return <><h1>Minha conta</h1><section className="papel pilha"><dl className="conta" style={{ margin: 0 }}><div><dt>Nome</dt><dd>{eu.nome}</dd></div><div><dt>E-mail</dt><dd style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{eu.email}</dd></div></dl>
    <div><Link className="btn sec" href="/nova-senha">Trocar a senha</Link></div></section></>;
}
