"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

const nothing = () => () => {};

/** Recado do primeiro acesso: o sistema vem com a logo de quem vendeu e a pessoa pode trocar pela dela. Some quando ela troca ou fecha. */
export default function BrandHint({ home, name }: { home: string; name: string }) {
  const away = usePathname().replace(/\/$/, "") !== home; // só na tela inicial do painel
  const key = `marca-vista:${home}`;
  const seen = useSyncExternalStore(nothing, () => { try { return localStorage.getItem(key) === "1"; } catch { return false; } }, () => true);
  const [closed, setClosed] = useState(false);
  if (seen || closed || away) return null;
  function close() {
    setClosed(true);
    try { localStorage.setItem(key, "1"); } catch { /* navegação privada */ }
  }
  return (
    <section aria-label="Sua marca" className="card mb-6 space-y-3" style={{ borderColor: "var(--brand-d)" }}>
      <div>
        <h2 className="text-lg font-bold text-slate-900">Quer deixar o sistema com a sua cara?</h2>
        <p className="mt-1 text-sm text-slate-600">Hoje ele aparece como {name}. Você pode colocar o seu nome e a sua logo, e a troca vale na hora para o painel, o site, o link da bio do Instagram e o atalho do celular.</p>
        <p className="mt-1 text-xs text-slate-500">É opcional. Depois, fica em Menu, Configurações, Sua marca.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`${home}/configuracoes#marca`} className="btn">Colocar minha marca</Link>
        <button type="button" onClick={close} className="btn-outline">Agora não</button>
      </div>
    </section>
  );
}
