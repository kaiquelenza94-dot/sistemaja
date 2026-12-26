"use client";

import { useState, useTransition } from "react";
import { mudarMarca } from "@/lib/acoes";

export type LinhaMarca = { id: string; name: string; slug: string; email: string; status: "pending" | "active" | "blocked"; max_clients: number; clients: number; custo: string };
const SITUACAO = { pending: ["warn", "Esperando liberar"], active: ["ok", "Ativa"], blocked: ["bad", "Pausada"] };

export function Marcas({ marcas }: { marcas: LinhaMarca[] }) {
  const [erro, setErro] = useState("");
  if (!marcas.length) return <p className="card">Nenhuma marca criada ainda.</p>;
  return <>{erro && <p className="erro" role="alert">{erro}</p>}<div className="card"><table className="cartoes"><thead><tr><th>Marca</th><th>Situação</th><th className="n">Clientes</th><th className="n">Gasto com IA no mês</th><th>Limite de clientes</th><th></th></tr></thead><tbody>{marcas.map((b) => <Linha key={b.id} b={b} aviso={setErro} />)}</tbody></table></div></>;
}

function Linha({ b, aviso }: { b: LinhaMarca; aviso: (e: string) => void }) {
  const [limite, setLimite] = useState(String(b.max_clients));
  const [indo, vai] = useTransition();
  const salva = (s: "active" | "blocked") => vai(async () => aviso((await mudarMarca(b.id, s, Number(limite))).erro ?? ""));
  return <tr><td><b>{b.name}</b><br /><small>{b.email}</small></td><td><span className={`tag ${SITUACAO[b.status][0]}`}>{SITUACAO[b.status][1]}</span></td><td className="n" data-t="Clientes">{b.clients}</td><td className="n" data-t="Gasto com IA no mês">{b.custo}</td>
    <td><input type="number" min={1} max={100000} aria-label={`Limite de clientes de ${b.name}`} value={limite} onChange={(e) => setLimite(e.target.value)} style={{ maxWidth: 120 }} /></td>
    <td><div className="row"><button className="btn" disabled={indo} onClick={() => salva("active")}>{b.status === "active" ? "Salvar limite" : "Liberar"}</button>{b.status !== "blocked" && <button className="btn sec" disabled={indo} onClick={() => salva("blocked")}>Pausar</button>}</div></td></tr>;
}
