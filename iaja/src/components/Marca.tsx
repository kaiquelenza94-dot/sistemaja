export function MarcaIaja() {
  return <span className="mark">IA<i>Já<svg viewBox="0 0 10 14" aria-hidden="true"><path fill="#a78bfa" d="M6.5 0 1 8h3.2L3 14l6-8.5H5.6z" /></svg></i></span>;
}

export function Logo({ nome, logo }: { nome: string; logo: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a logo vem pronta e pequena, embutida na página
  return logo ? <img className="logo" src={logo} alt="" /> : <span className="logo" aria-hidden="true">{(nome.trim()[0] || "?").toUpperCase()}</span>;
}
