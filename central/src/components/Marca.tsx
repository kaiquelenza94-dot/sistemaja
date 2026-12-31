/** Logo se houver; senão, a inicial e o nome. */
export function Marca({ nome, logo, curta }: { nome: string; logo: string; curta?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- a logo vem pequena, embutida na página
  if (logo) return <img className="logo" src={logo} alt={nome} />;
  return <><span className="inicial" aria-hidden="true">{(nome.trim()[0] || "?").toUpperCase()}</span>{!curta && <span>{nome}</span>}</>;
}
