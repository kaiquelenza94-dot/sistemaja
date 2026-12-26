import Link from "next/link";
import { connection } from "next/server";
import { ListaIas } from "@/components/ListaIas";
import { MarcaIaja } from "@/components/Marca";
import { iasPublicas } from "@/lib/ia/catalogo";

export default async function Inicio() {
  await connection(); // a lista depende das chaves ligadas no servidor
  const ias = iasPublicas();
  return (
    <>
      <div className="hero"><div className="wrap">
        <div className="top"><MarcaIaja /><Link className="btn sec" href="/entrar">Entrar</Link></div>
        <div style={{ padding: "36px 0 64px" }}>
          <h1>Venda inteligência artificial com a sua marca</h1>
          <p className="big">Coloque seu nome, sua cor e sua logo. Seu cliente assina com você e usa GPT, Claude, Gemini, imagens, vídeos e voz no mesmo lugar.</p>
          <Link className="btn" href="/entrar?modo=criar">Montar minha plataforma</Link>
        </div>
      </div></div>
      {ias.length > 0 && <div className="wrap"><section className="sec"><h2>{ias.length} IAs prontas para vender</h2><p className="mut" style={{ margin: "10px 0 24px" }}>Você escolhe quais aparecem para o seu cliente.</p><ListaIas ias={ias} /></section></div>}
    </>
  );
}
