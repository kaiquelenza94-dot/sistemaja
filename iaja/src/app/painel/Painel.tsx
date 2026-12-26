"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Fam, Ic, Tom, type NomeIcone } from "@/components/Desenhos";
import { CampoCor, CampoLogo, Previa } from "@/components/EscolherMarca";
import { Logo } from "@/components/Marca";
import { Tutoriais } from "@/components/Tutoriais";
import type { IaPublica } from "@/lib/ia/catalogo";
import { mudarCliente, sair, salvarMarca, type Estado } from "@/lib/acoes";
import { brl, corDaMarca, custo, data, type MarcaPublica } from "@/lib/marca";
import { PARA_CLIENTE, PARA_REVENDER } from "@/lib/tutoriais";
import { Mensalidade, type Sub } from "./Mensalidade";

export type MinhaMarca = Omit<MarcaPublica, "open"> & { status: "active" | "blocked" | "pending"; max_clients: number; active_clients: number };
export type Cliente = { id: string; name: string; email: string; status: string; paid_until: string | null; credits: number; ok: boolean; you: boolean };
const MENU = { inicio: ["Início", "casa", "Início"], marca: ["Minha marca", "pincel", "Marca"], ias: ["IAs disponíveis", "chip", "IAs"], clientes: ["Clientes", "gente", "Clientes"], tutoriais: ["Tutoriais", "livro", "Ajuda"], mensalidade: ["Minha mensalidade", "din", "Plano"] } as const;
type Aba = keyof typeof MENU;
const ABAS = Object.keys(MENU) as Aba[];

export function Painel({ marca, clientes, ias, link, dono, nome, sub, preco, ligado }: { marca: MinhaMarca; clientes: Cliente[]; ias: IaPublica[]; link: string; dono: boolean; nome: string; sub: Sub; preco: number; ligado: boolean }) {
  const [aba, setAba] = useState<Aba>("inicio");
  const [copiou, setCopiou] = useState(false);
  const copiar = async () => { await navigator.clipboard.writeText(link); setCopiou(true); setTimeout(() => setCopiou(false), 2000); };
  const botao = <button className="btn" onClick={copiar}><Ic n="copia" />{copiou ? "Link copiado" : "Copiar link de venda"}</button>;
  const cab = <><Logo nome={marca.name} logo={marca.logo} /><div><b>{marca.name}</b><small>Área de quem revende</small></div></>;
  const entra = marca.active_clients * marca.price_cents, recebe = !!(marca.pay_url || marca.whatsapp), esperando = clientes.filter((c) => !c.you && c.status === "pending").length;
  const passos: [string, boolean, Aba][] = [["Plataforma criada", true, "marca"], ["Colocar a sua logo", !!marca.logo, "marca"], ["Dizer como o cliente paga você", recebe, "marca"], ["Liberar o primeiro cliente", clientes.some((c) => !c.you && c.paid_until), "clientes"]];
  return (
    <div className="shell marca" style={corDaMarca(marca.color)}>
      <aside className="lado"><div className="cab row">{cab}</div><h6>Meu negócio</h6>
        {ABAS.map((a) => <button key={a} className={`it ${a === aba ? "on" : ""}`} aria-current={a === aba ? "page" : undefined} onClick={() => setAba(a)}><Ic n={MENU[a][1]} />{MENU[a][0]}</button>)}
        <h6>Ver como cliente</h6><Link className="it" href={`/m/${marca.slug}`}><Ic n="loja" />Minha página</Link><Link className="it" href={`/m/${marca.slug}/chat`}><Ic n="balao" />Chat</Link>
        {dono && <Link className="it" href="/dono"><Ic n="coroa" />Painel do dono</Link>}
        <form action={sair} style={{ marginTop: "auto" }}><button className="it">Sair</button></form>
      </aside>
      <div className="main"><div className="topo"><div className="mcab">{cab}</div><div className="row mcab" style={{ flex: "none" }}>{dono && <Link href="/dono">Dono</Link>}<form action={sair}><button className="lk">Sair</button></form></div></div><main>
        {marca.status !== "active" && <div className="card pop"><h3>Sua plataforma está pausada</h3><p className="mut">Fale com a StartIA para voltar a vender.</p></div>}
        {sub.late && !dono && <div className="card pop"><h3>Sua mensalidade venceu</h3><p style={{ margin: "8px 0 14px" }}>Pague nos próximos dias para a sua plataforma e os seus clientes não ficarem bloqueados.</p><button className="btn" onClick={() => setAba("mensalidade")}>Ver a cobrança</button></div>}
        {aba === "inicio" && <>
          <div className="card saud"><h1>Olá{nome ? `, ${nome.split(" ")[0]}` : ""}</h1><p>Sua página de vendas está no ar: <a href={link} style={{ overflowWrap: "anywhere" }}>{link}</a></p><div className="row">{botao}<Link className="btn sec" href={`/m/${marca.slug}/chat`}>Abrir o chat</Link></div></div>
          {esperando > 0 && <div className="card row sp"><div><h3>{esperando === 1 ? "1 pessoa esperando" : `${esperando} pessoas esperando`}</h3><p className="mut">Criaram a conta e aguardam você liberar.</p></div><button className="btn" onClick={() => setAba("clientes")}>Ver clientes</button></div>}
          <div className="kpis">
            <Cartao i="gente" c="#38bdf8" t="Clientes em dia" v={String(marca.active_clients)} h={`limite de ${marca.max_clients}`} />
            <Cartao i="din" c="var(--bd)" t="Entra por mês" v={brl(entra)} h={`${brl(marca.price_cents)} por cliente`} />
            <Cartao i="custo" c="#fbbf24" t="Mensalidade da StartIA" v={brl(dono ? 0 : preco)} h={dono ? "você é o dono" : "por mês"} />
            <Cartao i="sobe" c="#34d399" t="Diferença" v={brl(entra - (dono ? 0 : preco))} h="antes de impostos e taxas" />
          </div>
          <div className="card"><h3>Para começar a vender</h3><ul className="passos">{passos.map(([t, feito, a]) => <li key={t} className={feito ? "ok" : ""}><i aria-hidden="true">{feito ? "✓" : ""}</i>{t}{!feito && <button className="lk" onClick={() => setAba(a)}>Fazer agora</button>}</li>)}</ul></div></>}
        {aba === "marca" && <EditarMarca marca={marca} />}
        {aba === "ias" && <EscolherIas marca={marca} ias={ias} />}
        {aba === "clientes" && <><div className="row sp"><h1>Clientes</h1>{botao}</div><Clientes clientes={clientes} /></>}
        {aba === "tutoriais" && <><h1>Tutoriais</h1><h2>Para você vender</h2><Tutoriais lista={PARA_REVENDER} /><div><h2>Para os seus clientes</h2><p className="mut" style={{ marginTop: 10 }}>Eles veem com a sua marca, dentro do chat. Você também pode mandar este link: <a href={`${link}/tutoriais`} style={{ overflowWrap: "anywhere" }}>{link}/tutoriais</a></p></div><Tutoriais lista={PARA_CLIENTE} /></>}
        {aba === "mensalidade" && <><h1>Minha mensalidade</h1><div className="card" style={{ maxWidth: 560 }}>{dono ? <p>Você é o dono da StartIA: não paga mensalidade.</p> : <Mensalidade sub={sub} preco={preco} ligado={ligado} />}</div></>}
      </main></div>
      <nav className="bnav" aria-label="Menu">{ABAS.map((a) => <button key={a} className={a === aba ? "on" : ""} aria-current={a === aba ? "page" : undefined} onClick={() => { setAba(a); scrollTo(0, 0); }}><Ic n={MENU[a][1]} />{MENU[a][2]}</button>)}</nav>
    </div>
  );
}

const Cartao = ({ t, v, h, i, c }: { t: string; v: string; h: string; i: NomeIcone; c: string }) => <div className="card kpi" style={{ "--c": c } as React.CSSProperties}><div className="row"><Tom n={i} c={c} /><div><p className="mut">{t}</p><p className="num">{v}</p></div></div><small>{h}</small></div>;

function EditarMarca({ marca }: { marca: MinhaMarca }) {
  const [f, setF] = useState({ name: marca.name, tagline: marca.tagline, color: marca.color, logo: marca.logo, preco: String(marca.price_cents / 100), whatsapp: marca.whatsapp.replace(/^55(?=\d{10,11}$)/, ""), pay_url: marca.pay_url });
  const [r, setR] = useState<Estado>({});
  const [indo, vai] = useTransition();
  const muda = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setR({}); };
  return <><h1>Minha marca</h1><div className="dois">
    <form className="card ajeita" onSubmit={(e) => { e.preventDefault(); const { preco, ...x } = f; vai(async () => setR(await salvarMarca({ ...x, price_cents: Math.round(Number(preco) * 100) }))); }}>
      <label className="f">Nome da plataforma<input type="text" maxLength={28} minLength={2} required value={f.name} onChange={(e) => muda({ name: e.target.value })} /></label>
      <label className="f">Frase de destaque<input type="text" maxLength={60} value={f.tagline} onChange={(e) => muda({ tagline: e.target.value })} /></label>
      <CampoCor cor={f.color} muda={(color) => muda({ color })} />
      <CampoLogo logo={f.logo} muda={(logo) => muda({ logo })} />
      <h3>Como o cliente paga você</h3>
      <label className="f">Preço por mês que você cobra (R$)<input type="number" min={29} max={999} step="0.01" required value={f.preco} onChange={(e) => muda({ preco: e.target.value })} /></label>
      <label className="f">Link de pagamento<input type="url" maxLength={400} placeholder="https://" value={f.pay_url} onChange={(e) => muda({ pay_url: e.target.value })} /></label>
      <label className="f">Seu WhatsApp com DDD<input type="tel" maxLength={20} value={f.whatsapp} onChange={(e) => muda({ whatsapp: e.target.value })} /></label>
      <button className="btn" disabled={indo}>{indo ? "Salvando" : "Salvar"}</button>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}
    </form>
    <div className="fica"><Previa nome={f.name} frase={f.tagline} cor={f.color} logo={f.logo} preco={Number(f.preco)} /><Link className="btn sec" href={`/m/${marca.slug}`}>Ver minha página</Link></div>
  </div></>;
}

function EscolherIas({ marca, ias }: { marca: MinhaMarca; ias: IaPublica[] }) {
  const [off, setOff] = useState(marca.off);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [indo, vai] = useTransition();
  const troca = (id: string) => { const antes = off, novo = off.includes(id) ? off.filter((x) => x !== id) : [...off, id]; setOff(novo); setErro(""); vai(async () => { const r = await salvarMarca({ off: novo }); if (r.erro) { setOff(antes); setErro("Não consegui salvar. Tente de novo."); } }); };
  const lista = ias.filter((i) => `${i.nome} ${i.familia}`.toLowerCase().includes(busca.trim().toLowerCase()));
  return <><div className="row sp"><h1>IAs disponíveis</h1><span className="tag">{ias.filter((i) => !off.includes(i.id)).length} de {ias.length} ligadas</span></div>
    <p className="mut">Desligue o que não quiser mostrar para os seus clientes.</p>
    <label className="f">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome da IA" /></label>{erro && <p className="erro" role="alert">{erro}</p>}
    {ias.length === 0 && <p className="card">Nenhuma IA foi ligada na plataforma ainda.</p>}
    <div className="grid" style={{ "--w": "300px" } as React.CSSProperties}>{lista.map((i) => <div className="card row sp" style={{ flexWrap: "nowrap", padding: 16 }} key={i.id}>
      <div className="row" style={{ flexWrap: "nowrap" }}><Fam f={i.familia} /><div><b>{i.nome}</b><br /><small>{custo(i)}</small></div></div><button className="sw" role="switch" aria-checked={!off.includes(i.id)} aria-label={i.nome} disabled={indo} onClick={() => troca(i.id)} /></div>)}</div></>;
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
      <td data-t="Vale até">{c.paid_until ? data(c.paid_until) : "não liberado"}</td><td className="n" data-t="Créditos">{c.credits.toLocaleString("pt-BR")}</td>
      <td><div className="row"><button className="btn" disabled={indo} onClick={() => muda(c.id, "release")}>{c.ok ? "Mais 30 dias" : "Liberar"}</button>{c.status !== "blocked" && <button className="btn sec" disabled={indo} onClick={() => muda(c.id, "block")}>Bloquear</button>}</div></td></tr>)}</tbody></table></div></>;
}
