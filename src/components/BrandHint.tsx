"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** O sistema vem com a logo de quem vendeu; aqui a pessoa descobre que pode trocar pela dela. Só na tela inicial do painel e some quando a logo entra. */
export default function BrandHint({ home }: { home: string }) {
  if (usePathname().replace(/\/$/, "") !== home) return null;
  return <Link href={`${home}/configuracoes`} className="card mb-6 block text-sm text-slate-600"><b className="text-slate-900">Use como se fosse seu: coloque o seu nome e a sua logo.</b> É opcional. Eles aparecem no site, no link da bio do Instagram e no atalho do celular dos seus clientes. <span className="font-semibold brand-text">Colocar minha marca →</span></Link>;
}
