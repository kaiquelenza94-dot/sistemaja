"use client";

import { useActionState, useState, useTransition } from "react";
import { ligarAvisos, mudarAssinante, salvarPlataforma, type Estado } from "@/lib/acoes";
import { data, reais } from "@/lib/marca";

export type Assinante = { id: string; name: string; email: string; is_owner: boolean; ok: boolean; paid_until: string | null; blocked: boolean; linked: boolean; brand: string | null; slug: string | null; max_clients: number | null; clients: number; cost_micros: number; billed_micros: number; free_micros: number; receives: boolean | null };
export type Regras = { price_cents: number; grace_days: number; start_clients: number; margin_pct: number; min_topup_cents: number; client_fee_pct: number };

export function Assinantes({ lista }: { lista: Assinante[] }) {
  const [erro, setErro] = useState("");
  if (!lista.length) return <p className="card">Ninguém criou conta para revender ainda.</p>;
  return <>{erro && <p className="erro" role="alert">{erro}</p>}<div className="card"><table className="cartoes"><thead><tr><th>Quem revende</th><th>Mensalidade</th><th className="n">Clientes em dia</th><th className="n">Uso das IAs no mês</th><th>Saldo</th><th>Limite de clientes</th><th></th></tr></thead><tbody>{lista.map((a) => <Linha key={a.id} a={a} aviso={setErro} />)}</tbody></table></div></>;
}

function Linha({ a, aviso }: { a: Assinante; aviso: (e: string) => void }) {
  const [limite, setLimite] = useState(String(a.max_clients ?? ""));
  const [soma, setSoma] = useState("");
  const [indo, vai] = useTransition();
  const muda = (...x: Parameters<typeof mudarAssinante>) => vai(async () => aviso((await mudarAssinante(...x)).erro ?? ""));
  const [cor, texto] = a.is_owner ? ["ok", "Dono"] : a.blocked ? ["bad", "Bloqueado"] : a.ok ? ["ok", "Em dia"] : a.paid_until ? ["bad", "Vencida"] : ["warn", "Não pagou ainda"];
  return <tr><td><b>{a.brand ?? "Ainda sem plataforma"}</b><br /><small>{a.name ? `${a.name}, ` : ""}{a.email}</small>{a.brand && !a.is_owner && <><br /><small>{a.receives ? "Recebimento ligado" : "Falta a conta de recebimento"}</small></>}</td>
    <td><span className={`tag ${cor}`}>{texto}</span>{a.paid_until && !a.is_owner && <><br /><small>até {data(new Date(new Date(a.paid_until).getTime() - 1).toISOString())}</small></>}</td>
    <td className="n" data-t="Clientes em dia">{a.clients}</td><td className="n" data-t="Uso das IAs no mês">{reais(a.is_owner ? a.cost_micros : a.billed_micros)}{!a.is_owner && <><br /><small>custou {reais(a.cost_micros)}</small></>}</td>
    <td data-t="Saldo">{a.is_owner ? <small>venda direta</small> : <div className="row"><b>{reais(a.free_micros)}</b><input type="number" step="0.01" placeholder="R$" aria-label={`Somar saldo de ${a.brand ?? a.email}`} value={soma} onChange={(e) => setSoma(e.target.value)} style={{ maxWidth: 100 }} />{Number(soma) !== 0 && <button className="btn sec" disabled={indo} onClick={() => { muda(a.id, "credit", Math.round(Number(soma) * 100)); setSoma(""); }}>Somar</button>}</div>}</td>
    <td>{a.brand && <div className="row" style={{ flexWrap: "nowrap" }}><input type="number" min={1} max={100000} aria-label={`Limite de clientes de ${a.brand}`} value={limite} onChange={(e) => setLimite(e.target.value)} style={{ maxWidth: 110 }} />{Number(limite) !== a.max_clients && <button className="btn sec" disabled={indo} onClick={() => muda(a.id, "limit", Number(limite))}>Salvar</button>}</div>}</td>
    <td>{!a.is_owner && <div className="row"><button className="btn sec" disabled={indo} onClick={() => muda(a.id, "release", 30)}>Dar 30 dias</button><button className="btn sec" disabled={indo} onClick={() => muda(a.id, a.blocked ? "unblock" : "block")}>{a.blocked ? "Desbloquear" : "Bloquear"}</button></div>}</td></tr>;
}

export function Ajustes({ regras }: { regras: Regras }) {
  const [r, acao, indo] = useActionState(salvarPlataforma, {});
  return <form action={acao} className="card ajeita"><h3>Regras da plataforma</h3>
    <label className="f">Mensalidade de quem revende (R$)<input type="number" name="preco" min={5} max={9999} step="0.01" required defaultValue={regras.price_cents / 100} /></label>
    <label className="f">Dias de tolerância depois do vencimento<input type="number" name="tolerancia" min={0} max={30} required defaultValue={regras.grace_days} /></label>
    <label className="f">Clientes que cada plataforma nova pode ter<input type="number" name="clientes" min={1} max={100000} required defaultValue={regras.start_clients} /></label>
    <label className="f">Sua parte em cada venda de quem revende, já com a taxa do Asaas (%)<input type="number" name="taxa" min={0} max={60} required defaultValue={regras.client_fee_pct} /></label>
    <label className="f">Margem sobre o custo das IAs, cobrada de quem revende (%)<input type="number" name="margem" min={0} max={500} required defaultValue={regras.margin_pct} /></label>
    <label className="f">Menor valor para colocar saldo (R$)<input type="number" name="minimo" min={5} max={5000} step="0.01" required defaultValue={regras.min_topup_cents / 100} /></label>
    <button className="btn" disabled={indo}>Salvar regras</button>{r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}</form>;
}

export function Avisos() {
  const [r, setR] = useState<Estado>({});
  const [indo, vai] = useTransition();
  return <><button className="btn sec" style={{ justifySelf: "start" }} disabled={indo} onClick={() => vai(async () => setR(await ligarAvisos()))}>Ligar os avisos de pagamento</button>{r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}</>;
}
