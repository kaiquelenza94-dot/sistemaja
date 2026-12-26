"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { IaPublica } from "@/lib/ia/catalogo";
import { mudarCliente, sair, salvarMarca, type Estado } from "@/lib/acoes";
import { brl, corDaMarca, custo, type MarcaPublica } from "@/lib/marca";
import { Logo } from "@/components/Marca";

export type MinhaMarca = Omit<MarcaPublica, "open"> & { status: "pending" | "active" | "blocked"; max_clients: number; active_clients: number };
export type Cliente = { id: string; name: string; email: string; status: string; paid_until: string | null; credits: number; ok: boolean; you: boolean };
const ABAS = { inicio: "Início", marca: "Minha marca", ias: "IAs disponíveis", clientes: "Clientes" };
const CORES = [["#2563eb", "Azul"], ["#7c3aed", "Roxo"], ["#db2777", "Rosa"], ["#c2410c", "Laranja"], ["#0f766e", "Verde-água"], ["#dc2626", "Vermelho"]];

export function Painel({ marca, clientes, ias, link, dono, nome }: { marca: MinhaMarca; clientes: Cliente[]; ias: IaPublica[]; link: string; dono: boolean; nome: string }) {
  const [aba, setAba] = useState<keyof typeof ABAS>("inicio");
  const [copiou, setCopiou] = useState(false);
  const copiar = async () => { await navigator.clipboard.writeText(link); setCopiou(true); setTimeout(() => setCopiou(false), 2000); };
  const botao = <button className="btn" onClick={copiar}>{copiou ? "Link copiado" : "Copiar link de venda"}</button>;
  return (
    <div className="shell" style={corDaMarca(marca.color)}>
      <aside className="lado">
        <div className="cab row" style={{ flexWrap: "nowrap", padding: "4px 6px 14px" }}><Logo nome={marca.name} logo={marca.logo} /><div><b>{marca.name}</b><br /><small>Área de quem revende</small></div></div>
        {(Object.keys(ABAS) as (keyof typeof ABAS)[]).map((a) => <button key={a} className={`it ${a === aba ? "on" : ""}`} aria-current={a === aba ? "page" : undefined} onClick={() => setAba(a)}>{ABAS[a]}</button>)}
        {dono && <Link className="it" href="/dono">Painel do dono</Link>}
        <form action={sair}><button className="it">Sair</button></form>
      </aside>
      <main className="main">
        {marca.status !== "active" && <div className="card pop"><h3>{marca.status === "pending" ? "Falta liberar sua marca" : "Sua marca está pausada"}</h3><p className="mut">{marca.status === "pending" ? "Você já pode ajustar tudo. As vendas e o chat abrem quando a plataforma liberar sua conta." : "Fale com a plataforma para voltar a vender."}</p></div>}
        {aba === "inicio" && <>
          <div className="card saud"><h2>Olá{nome ? `, ${nome.split(" ")[0]}` : ""}</h2><p style={{ margin: "10px 0 18px" }}>Este é o endereço da sua loja: <a href={link} style={{ overflowWrap: "anywhere" }}>{link}</a></p>
            <div className="row">{botao}<Link className="btn sec" href={`/m/${marca.slug}/chat`}>Abrir o chat</Link></div></div>
          <div className="grid" style={{ "--w": "200px" } as React.CSSProperties}>
            <Cartao t="Clientes liberados" v={String(marca.active_clients)} h={`limite de ${marca.max_clients}`} />
            <Cartao t="Preço da sua assinatura" v={brl(marca.price_cents)} h="por mês" />
            <Cartao t="IAs na sua loja" v={String(ias.filter((i) => !marca.off.includes(i.id)).length)} h={`de ${ias.length}`} />
          </div></>}
        {aba === "marca" && <EditarMarca marca={marca} />}
        {aba === "ias" && <EscolherIas marca={marca} ias={ias} />}
        {aba === "clientes" && <><div className="row sp"><h2>Clientes</h2>{botao}</div><Clientes clientes={clientes} /></>}
      </main>
    </div>
  );
}

const Cartao = ({ t, v, h }: { t: string; v: string; h: string }) => <div className="card"><p className="mut">{t}</p><p className="num">{v}</p><small>{h}</small></div>;

function EditarMarca({ marca }: { marca: MinhaMarca }) {
  const [f, setF] = useState({ name: marca.name, tagline: marca.tagline, color: marca.color, logo: marca.logo, preco: String(marca.price_cents / 100) });
  const [r, setR] = useState<Estado>({});
  const [indo, vai] = useTransition();
  const muda = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setR({}); };
  const lerLogo = async (a?: File) => {
    if (!a) return;
    try {
      const img = await createImageBitmap(a), e = Math.min(1, 160 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * e)); c.height = Math.max(1, Math.round(img.height * e));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      muda({ logo: c.toDataURL("image/png") });
    } catch { setR({ erro: "Não consegui abrir essa imagem. Use PNG, JPG ou WEBP." }); }
  };
  return <><h2>Minha marca</h2><div className="dois">
    <form className="card" style={{ display: "grid", gap: 18 }} onSubmit={(e) => { e.preventDefault(); vai(async () => setR(await salvarMarca({ name: f.name, tagline: f.tagline, color: f.color, logo: f.logo, price_cents: Math.round(Number(f.preco) * 100) }))); }}>
      <label className="f">Nome da plataforma<input type="text" maxLength={28} minLength={2} required value={f.name} onChange={(e) => muda({ name: e.target.value })} /></label>
      <label className="f">Frase de destaque<input type="text" maxLength={60} value={f.tagline} onChange={(e) => muda({ tagline: e.target.value })} /></label>
      <label className="f">Preço por mês que você cobra (R$)<input type="number" min={29} max={999} step="0.01" required value={f.preco} onChange={(e) => muda({ preco: e.target.value })} /></label>
      <div className="f"><span>Cor</span><div className="cores">{CORES.map(([c, n]) => <button type="button" key={c} aria-label={n} aria-pressed={c === f.color} style={{ "--k": c } as React.CSSProperties} onClick={() => muda({ color: c })} />)}</div></div>
      <label className="f">Logo (PNG, JPG ou WEBP)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => lerLogo(e.target.files?.[0])} /></label>
      <div className="row"><button className="btn" disabled={indo}>{indo ? "Salvando" : "Salvar"}</button>{f.logo && <button type="button" className="btn sec" onClick={() => muda({ logo: "" })}>Tirar a logo</button>}</div>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}
    </form>
    <div className="card saud" style={corDaMarca(f.color)}><small>Como fica</small><div className="row" style={{ margin: "14px 0" }}><Logo nome={f.name} logo={f.logo} /><b>{f.name}</b></div><h2>{f.tagline || f.name}</h2><p style={{ marginTop: 18 }}><span className="btn">Assinar por {brl((Number(f.preco) || 0) * 100)}</span></p></div>
  </div></>;
}

function EscolherIas({ marca, ias }: { marca: MinhaMarca; ias: IaPublica[] }) {
  const [off, setOff] = useState(marca.off);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [indo, vai] = useTransition();
  const troca = (id: string) => { const antes = off, novo = off.includes(id) ? off.filter((x) => x !== id) : [...off, id]; setOff(novo); setErro(""); vai(async () => { const r = await salvarMarca({ off: novo }); if (r.erro) { setOff(antes); setErro("Não consegui salvar. Tente de novo."); } }); };
  const lista = ias.filter((i) => `${i.nome} ${i.familia}`.toLowerCase().includes(busca.trim().toLowerCase()));
  return <><div className="row sp"><h2>IAs disponíveis</h2><span className="tag">{ias.filter((i) => !off.includes(i.id)).length} de {ias.length} ligadas</span></div>
    <p className="mut">Desligue o que não quiser mostrar para os seus clientes.</p>
    <label className="f">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome da IA" /></label>{erro && <p className="erro" role="alert">{erro}</p>}
    {ias.length === 0 && <p className="card">Nenhuma IA foi ligada na plataforma ainda.</p>}
    <div className="grid" style={{ "--w": "300px" } as React.CSSProperties}>{lista.map((i) => <div className="card row sp" style={{ flexWrap: "nowrap", padding: 16 }} key={i.id}>
      <div><b>{i.nome}</b><br /><small>{custo(i)}</small></div><button className="sw" role="switch" aria-checked={!off.includes(i.id)} aria-label={i.nome} disabled={indo} onClick={() => troca(i.id)} /></div>)}</div></>;
}

function Clientes({ clientes }: { clientes: Cliente[] }) {
  const [erro, setErro] = useState("");
  const [indo, vai] = useTransition();
  const muda = (id: string, a: "release" | "block") => vai(async () => setErro((await mudarCliente(id, a)).erro ?? ""));
  const lista = clientes.filter((c) => !c.you);
  if (!lista.length) return <div className="card"><h3>Nenhum cliente ainda</h3><p className="mut">Mande o link de venda. Quem criar a conta aparece aqui para você liberar.</p></div>;
  return <><p className="mut">Recebeu o pagamento? Toque em Liberar: vale por 30 dias.</p>{erro && <p className="erro" role="alert">{erro}</p>}
    <div className="card"><table className="cartoes"><thead><tr><th>Cliente</th><th>Situação</th><th>Vale até</th><th className="n">Créditos</th><th></th></tr></thead><tbody>{lista.map((c) => <tr key={c.id}>
      <td><b>{c.name || c.email}</b><br /><small>{c.email}</small></td>
      <td><span className={`tag ${c.ok ? "ok" : c.status === "blocked" ? "bad" : "warn"}`}>{c.ok ? "Em dia" : c.status === "blocked" ? "Bloqueado" : c.paid_until ? "Vencido" : "Esperando liberar"}</span></td>
      <td data-t="Vale até">{c.paid_until ? new Date(c.paid_until).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "não liberado"}</td><td className="n" data-t="Créditos">{c.credits.toLocaleString("pt-BR")}</td>
      <td><div className="row"><button className="btn" disabled={indo} onClick={() => muda(c.id, "release")}>{c.ok ? "Mais 30 dias" : "Liberar"}</button>{c.status !== "blocked" && <button className="btn sec" disabled={indo} onClick={() => muda(c.id, "block")}>Bloquear</button>}</div></td></tr>)}</tbody></table></div></>;
}
