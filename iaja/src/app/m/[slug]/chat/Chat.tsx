"use client";

import { useEffect, useRef, useState } from "react";
import type { IaPublica } from "@/lib/ia/catalogo";
import { abrirConversa, apagarConversa, sair, type Mensagem } from "@/lib/acoes";
import { Fam, Ic, Tom, type NomeIcone } from "@/components/Desenhos";
import { Logo } from "@/components/Marca";
import { brl, custo } from "@/lib/marca";

type Anexado = { nome: string; formato: "imagem" | "texto"; dados: string; url?: string };
type Conversa = { id: string; title: string };
type Linha = Mensagem & { pedido?: string; fazendo?: boolean; falhou?: boolean };
const num = (n: number) => n.toLocaleString("pt-BR");
const IDEIAS: [string, NomeIcone, string][] = [["Escreva uma legenda para o Instagram", "lapis", "#f472b6"], ["Monte um roteiro de vídeo curto", "video", "#f87171"], ["Crie um plano de estudos", "livro", "#38bdf8"]];
const base64 = (url: string) => url.slice(url.indexOf(",") + 1);

/** Foto do celular é grande: diminui antes de enviar, para gastar menos internet e menos créditos. */
async function preparar(f: File): Promise<Anexado> {
  const nome = f.name || "foto.jpg";
  if (f.type.startsWith("image/") || /\.(heic|heif)$/i.test(nome)) {
    const b = await createImageBitmap(f).catch(() => { throw new Error("Não consegui abrir essa foto. Tente outra ou tire um print."); });
    const k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", 0.85);
    return { nome, formato: "imagem", dados: base64(url), url };
  }
  if (f.size > 6 * 1024 * 1024) throw new Error("Arquivo muito grande. O máximo é 6 MB.");
  const url = await new Promise<string>((ok, ruim) => { const l = new FileReader(); l.onload = () => ok(String(l.result)); l.onerror = () => ruim(new Error("Não consegui ler esse arquivo.")); l.readAsDataURL(f); });
  return { nome, formato: "texto", dados: base64(url) };
}
const PEDE = { texto: "Escreva sua pergunta", imagem: "Descreva a imagem", video: "Descreva o vídeo", voz: "Escreva o que a voz vai falar", musica: "Descreva a música" };

export function Chat({ marca, ias, creditos, doMes, conversas, meu, vence, modo }: { marca: { slug: string; name: string; logo: string }; ias: IaPublica[]; creditos: number; doMes: number; conversas: Conversa[]; meu: boolean; vence: string | null; modo: "included" | "client" }) {
  const [ia, setIa] = useState(() => ias.find((i) => i.ilimitada) ?? ias[0]);
  const [saldo, setSaldo] = useState(creditos);
  const [lista, setLista] = useState(conversas);
  const [atual, setAtual] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [texto, setTexto] = useState("");
  const [anexo, setAnexo] = useState<Anexado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [escolhe, setEscolhe] = useState(false);
  const [busca, setBusca] = useState("");
  const [menu, setMenu] = useState(false);
  const [apagar, setApagar] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const escolher = useRef<HTMLInputElement>(null);
  // Muda quando a pessoa troca de conversa: o que ainda estava chegando não entra na conversa errada
  const vez = useRef(0);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [linhas]);

  // Pergunta se as imagens, vídeos e áudios em andamento já ficaram prontos
  const pedidos = linhas.flatMap((l) => (l.pedido ? [l.pedido] : [])).join();
  useEffect(() => {
    if (!pedidos) return;
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const olhar = async (espera: number) => {
      for (const id of pedidos.split(",")) {
        const r = await fetch(`/api/pedido/${id}`).then((x) => x.json()).catch(() => null);
        if (!vivo) return;
        if (r?.estado === "pronto") { setSaldo(r.creditos); setLinhas((l) => l.map((x) => (x.pedido === id ? r.mensagem : x))); }
        else if (r?.estado === "falhou" || r?.erro) { if (r.creditos != null) setSaldo(r.creditos); setLinhas((l) => l.map((x) => (x.pedido === id ? { ...x, pedido: undefined, falhou: true, content: "Não deu certo desta vez. Nada foi cobrado. Mude o pedido ou escolha outra IA." } : x))); }
      }
      t = setTimeout(() => olhar(Math.min(espera * 1.3, 10000)), espera);
    };
    t = setTimeout(() => olhar(2500), 1500);
    return () => { vivo = false; clearTimeout(t); };
  }, [pedidos]);

  const abrir = async (id: string | null) => {
    const v = ++vez.current;
    setAtual(id); setLinhas([]); setErro(""); setMenu(false); setOcupado(false); setAnexo(null);
    if (!id) return;
    const c = await abrirConversa(id);
    if (v !== vez.current) return;
    if (!c) return setErro("Não consegui abrir essa conversa.");
    setLinhas([...c.messages, ...c.jobs.map((j): Linha => ({ role: "assistant", content: "", model: j.model, pedido: j.id }))]);
  };

  const anexar = async (f?: File) => {
    if (!f) return;
    const v = vez.current;
    setErro("");
    try { const a = await preparar(f); if (v === vez.current) setAnexo(a); } catch (e) { if (v === vez.current) setErro(e instanceof Error ? e.message : "Não consegui ler esse arquivo."); }
  };

  const enviar = async () => {
    const a = anexo, t = texto.trim() || (a ? (a.formato === "imagem" ? "Veja esta foto." : "Veja este arquivo.") : "");
    if (!t || ocupado || !ia) return;
    if (a && ia.tipo !== "texto") return setErro("Para enviar um anexo, escolha uma IA de conversa no alto da tela.");
    if (a?.formato === "imagem" && !ia.ve) return setErro("Esta IA não vê fotos. Escolha outra no alto da tela.");
    const v = vez.current, titulo = t.slice(0, 60);
    const aqui = () => v === vez.current;
    setOcupado(true); setErro(""); setTexto(""); setAnexo(null);
    setLinhas((l) => [...l, { role: "user", content: t, media: a && { tipo: "anexo", nome: a.nome, formato: a.formato, urls: a.url ? [a.url] : [] } }, { role: "assistant", content: "", model: ia.id, fazendo: true }]);
    const troca = (f: (x: Linha) => Linha) => { if (aqui()) setLinhas((l) => l.map((x, i) => (i === l.length - 1 ? f(x) : x))); };
    const desfaz = (m: string) => { if (aqui()) { setErro(m); setTexto(texto); setAnexo(a); setLinhas((l) => l.slice(0, -2)); } };
    let comecou = false, acabou = false;
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ marca: marca.slug, conversa: atual, ia: ia.id, texto: t, ...(a && { anexo: { nome: a.nome, dados: a.dados } }) }) });
      if (!r.ok || !r.body) { desfaz((await r.json().catch(() => null))?.erro ?? "Não consegui enviar. Tente de novo."); return; }
      const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let resto = "";
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        const partes = (resto + value).split("\n");
        resto = partes.pop() ?? "";
        for (const p of partes) {
          const e = JSON.parse(p);
          if (e.creditos != null) setSaldo(e.creditos);
          if (e.t === "inicio") { comecou = true; if (aqui()) setAtual(e.conversa); setLista((l) => [{ id: e.conversa, title: l.find((x) => x.id === e.conversa)?.title ?? titulo }, ...l.filter((x) => x.id !== e.conversa)]); }
          else if (e.t === "texto") troca((x) => ({ ...x, content: x.content + e.v }));
          else if (e.t === "pedido") { acabou = true; troca((x) => ({ ...x, fazendo: false, pedido: e.id })); }
          else if (e.t === "erro") { acabou = true; troca((x) => ({ ...x, fazendo: false, falhou: true, content: e.erro })); }
          else if (e.t === "fim") { acabou = true; troca((x) => ({ ...x, fazendo: false })); }
        }
      }
      if (!acabou) throw new Error("cortou");
    } catch {
      if (!comecou) desfaz("Sem conexão. Confira a internet e tente de novo.");
      else troca((x) => ({ ...x, fazendo: false, falhou: !x.content, content: x.content || "A conexão caiu. Abra a conversa de novo em instantes para ver a resposta." }));
    } finally { if (aqui()) setOcupado(false); }
  };

  const nomeDa = (id?: string | null) => ias.find((i) => i.id === id)?.nome ?? id;
  const achadas = ias.filter((i) => `${i.nome} ${i.familia}`.toLowerCase().includes(busca.trim().toLowerCase()));
  return (
    <div className="chat">
      <aside className={`hist ${menu ? "aberto" : ""}`}>
        <div className="row" style={{ flexWrap: "nowrap", marginBottom: 10 }}><Logo nome={marca.name} logo={marca.logo} /><b style={{ flex: 1 }}>{marca.name}</b><button className="btn sec fecha" onClick={() => setMenu(false)}>Fechar</button></div>
        <button className="btn" onClick={() => abrir(null)}>Nova conversa</button>
        <div style={{ display: "grid", marginTop: 8 }}>{lista.map((c) => <div className="row" style={{ flexWrap: "nowrap", gap: 0 }} key={c.id}>
          <button className={`h ${c.id === atual ? "on" : ""}`} style={{ flex: 1 }} onClick={() => abrir(c.id)}>{c.title}</button>
          <button className="h" aria-label={`Apagar ${c.title}`} onClick={async () => { if (apagar !== c.id) return setApagar(c.id); setApagar(null); setLista((l) => l.filter((x) => x.id !== c.id)); if (atual === c.id) abrir(null); await apagarConversa(c.id); }}>{apagar === c.id ? "Apagar?" : "×"}</button></div>)}</div>
        <div className="card" style={{ marginTop: "auto", padding: 14 }}>{modo === "client" ? <><small>Seu saldo</small><p><b>{brl(saldo)}</b></p><a href={`/m/${marca.slug}/assinatura`}>Colocar saldo</a></> : <><small>Créditos do mês</small><p><b>{num(saldo)}</b> de {num(doMes)}</p><div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${Math.min(100, (saldo / doMes) * 100)}%` }} /></div></>}</div>
        <div className="row sp"><a href={`/m/${marca.slug}/tutoriais`}>Tutoriais</a>{meu ? <a href="/painel">Voltar ao painel</a> : <a href={`/m/${marca.slug}/assinatura`}>Assinatura</a>}<form action={sair}><input type="hidden" name="para" value={`/m/${marca.slug}`} /><button className="lk">Sair</button></form></div>
      </aside>
      <section className="conv">
        <div className="barra"><div className="row" style={{ flexWrap: "nowrap" }}><button className="btn sec fecha" onClick={() => setMenu(true)}>Menu</button>
          {ia && <button className="sel" aria-expanded={escolhe} onClick={() => { setEscolhe(!escolhe); setBusca(""); }}><Fam f={ia.familia} /><span>{ia.nome}</span><Ic n="seta" /></button>}</div>{ia && <small>{custo(ia)}</small>}</div>
        {escolhe && <div className="lista" onKeyDown={(e) => { if (e.key === "Escape") setEscolhe(false); }}><input type="search" autoFocus aria-label="Buscar IA" placeholder="Buscar IA" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {[...new Set(achadas.map((i) => i.familia))].map((f) => <div key={f}><h3 className="row"><Fam f={f} />{f}</h3>{achadas.filter((i) => i.familia === f).map((i) => <button key={i.id} className={`m ${i.id === ia?.id ? "on" : ""}`} onClick={() => { setIa(i); setEscolhe(false); }}><span>{i.nome}</span><small>{i.preco !== undefined ? (i.preco < 1 ? "< R$ 0,01" : brl(i.preco)) : i.ilimitada ? "Ilimitada" : `${i.creditos} cr.`}</small></button>)}</div>)}
          {!achadas.length && <p className="mut" style={{ padding: 12 }}>Nenhuma IA com esse nome.</p>}</div>}
        {vence && !meu && <div className="row sp" style={{ padding: "10px 16px" }}><small>Sua assinatura vence em {vence}.</small><a href={`/m/${marca.slug}/assinatura`}>Pagar</a></div>}
        <div className="msgs" aria-live="polite" aria-busy={ocupado}>
          {!linhas.length && <div className="vazio"><h2>O que vamos criar hoje?</h2>{ias.length ? <div>{IDEIAS.map(([t, i, c]) => <button className="card" style={{ "--c": c } as React.CSSProperties} key={t} onClick={() => setTexto(t)}><Tom n={i} c={c} />{t}</button>)}</div> : <p className="mut" style={{ marginTop: 10 }}>As IAs ainda estão sendo ligadas. Volte em breve.</p>}</div>}
          {linhas.map((l, i) => l.role === "user" ? <div className="eu" key={i}>{l.media?.tipo === "anexo" && <Enviado m={l.media} />}<p>{l.content}</p></div> : <div className="ia" key={i}><Fam f={ias.find((x) => x.id === l.model)?.familia ?? ""} /><div style={{ flex: 1 }}><small>{nomeDa(l.model)}</small><Resposta l={l} chegou={() => fim.current?.scrollIntoView({ block: "end" })} /></div></div>)}
          <div ref={fim} />
        </div>
        <div className="pede">{erro && <p className="erro" role="alert" style={{ marginBottom: 8 }}>{erro}</p>}
          {anexo && <div className="anexo">{anexo.url
            // eslint-disable-next-line @next/next/no-img-element -- foto que ainda está só no aparelho
            ? <img src={anexo.url} alt="" /> : <Ic n="folha" />}<span>{anexo.nome}</span><button type="button" aria-label="Tirar o anexo" onClick={() => setAnexo(null)}>×</button></div>}
          <form onSubmit={(e) => { e.preventDefault(); enviar(); }}><input ref={escolher} type="file" hidden aria-label="Arquivo para anexar" accept="image/*,application/pdf,text/plain,text/csv,.pdf,.txt,.csv,.md" onChange={(e) => { anexar(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" className="clipe" aria-label="Anexar foto ou arquivo" title="Anexar foto ou arquivo" disabled={ocupado || !ia} onClick={() => escolher.current?.click()}><Ic n="clipe" /></button><textarea rows={1} aria-label="Sua mensagem" placeholder={ia ? PEDE[ia.tipo] : ""} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer:fine)").matches) { e.preventDefault(); enviar(); } }} /><button className="btn" disabled={ocupado || !ia || !(texto.trim() || anexo)}>Enviar</button></form>
          <p style={{ textAlign: "center", marginTop: 8 }}><small>As IAs podem errar. Confira o que for importante.</small></p></div>
      </section>
    </div>
  );
}

function Enviado({ m }: { m: NonNullable<Mensagem["media"]> }) {
  if (m.formato === "imagem" && m.urls[0]) return <a href={m.urls[0].startsWith("data:") ? undefined : m.urls[0]} target="_blank" rel="noreferrer">{
    // eslint-disable-next-line @next/next/no-img-element -- foto da pessoa, em endereço que vence
    <img src={m.urls[0]} alt={m.nome} />}</a>;
  return <span className="anexo"><Ic n={m.formato === "imagem" ? "imagem" : "folha"} /><span>{m.nome}</span></span>;
}

function Resposta({ l, chegou }: { l: Linha; chegou: () => void }) {
  if (l.pedido) return <p className="mut" role="status">Criando. Pode levar alguns minutos. Se sair, o resultado fica guardado nesta conversa.</p>;
  if (l.media) return <>{l.media.urls.map((u) => l.media!.tipo === "video" ? <video className="arquivo" key={u} src={u} controls playsInline onLoadedMetadata={chegou} /> : l.media!.tipo === "imagem"
    // eslint-disable-next-line @next/next/no-img-element -- imagem criada agora, em endereço do fornecedor
    ? <img className="arquivo" key={u} src={u} alt={l.content} onLoad={chegou} /> : <audio className="arquivo" key={u} src={u} controls />)}<p><a href={l.media.urls[0]} target="_blank" rel="noreferrer">Abrir o arquivo</a></p></>;
  return <p className={l.falhou ? "erro" : undefined}>{l.content || (l.fazendo ? "Pensando…" : "")}</p>;
}
