export function MarcaStartia() {
  return <span className="mark" role="img" aria-label="StartIA"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9.5" fill="var(--ia)" /><path d="M12 9.2v13.6a1 1 0 0 0 1.5.9l11-6.8a1 1 0 0 0 0-1.8l-11-6.8a1 1 0 0 0-1.5.9z" fill="#fff" /></svg><span>Start<i>IA</i></span></span>;
}

export function Logo({ nome, logo }: { nome: string; logo: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a logo vem pronta e pequena, embutida na página
  return logo ? <img className="logo" src={logo} alt="" /> : <span className="logo" aria-hidden="true">{(nome.trim()[0] || "?").toUpperCase()}</span>;
}
