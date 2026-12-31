"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/AdminShell";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }>; manifesto?: string };
declare global { interface Window { __instalar?: PromptEvent } }

type Device = "instalado" | "iphone" | "android" | "computador";
function device(): Device {
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone) return "instalado";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/.test(ua) ? "android" : "computador";
}
const nothing = () => () => {};

const STEPS: Record<Exclude<Device, "instalado">, string[]> = {
  iphone: ["Abra esta página no Safari.", "Toque no botão Compartilhar (quadrado com a seta para cima).", "Escolha \"Adicionar à Tela de Início\" e toque em Adicionar."],
  android: ["Abra esta página no Chrome.", "Toque nos três pontinhos, no canto de cima.", "Escolha \"Adicionar à tela inicial\" ou \"Instalar app\"."],
  computador: ["Abra este endereço no navegador do celular.", "Entre com o mesmo e-mail e senha.", "Toque em \"Colocar na tela do celular\"."],
};

/** A oferta só vale para a página em que o navegador a fez: em outro painel ela instalaria o atalho errado. */
const manifest = () => document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href ?? "";

/**
 * Botão que coloca o atalho do sistema na tela inicial. `card` = aviso grande que a pessoa pode fechar.
 * `address` = painel da plataforma ("/painel" ou "/admin"): cada um lembra sozinho se o aviso foi fechado.
 */
export default function InstallApp({ card, address }: { card?: boolean; address?: string }) {
  const closedKey = `atalho-fechado${address ?? ""}`;
  const dev = useSyncExternalStore<Device | null>(nothing, device, () => null);
  const closedBefore = useSyncExternalStore(nothing, () => { try { return localStorage.getItem(closedKey) === "1"; } catch { return false; } }, () => true);
  const [offer, setOffer] = useState<PromptEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [closed, setClosed] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const ready = () => setOffer(window.__instalar?.manifesto === manifest() ? window.__instalar! : null);
    // Quem chega aqui vindo do login não recarrega a página, e o script do KeepInstall não roda
    const offered = (e: Event) => { e.preventDefault(); window.__instalar = Object.assign(e as PromptEvent, { manifesto: manifest() }); ready(); };
    const installed = () => { window.__instalar = undefined; setDone(true); };
    ready();
    window.addEventListener("instalar-pronto", ready);
    window.addEventListener("beforeinstallprompt", offered);
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("instalar-pronto", ready); window.removeEventListener("beforeinstallprompt", offered); window.removeEventListener("appinstalled", installed); };
  }, []);

  if (!dev || dev === "instalado" || done) return null;
  if (card && (closed || closedBefore || dev === "computador")) return null;

  async function install() {
    if (!offer) return setHelp(!help);
    await offer.prompt();
    await offer.userChoice;
    // O navegador só deixa usar cada oferta uma vez
    window.__instalar = undefined;
    setOffer(null);
  }
  function close() {
    setClosed(true);
    try { localStorage.setItem(closedKey, "1"); } catch { /* navegação privada */ }
  }

  const steps = help && (
    <ol className="mt-3 list-decimal space-y-1 pl-5 text-left text-sm text-slate-600">{STEPS[dev].map((t) => <li key={t}>{t}</li>)}</ol>
  );
  if (!card) {
    return (
      <div>
        <button type="button" onClick={install} className="btn-outline flex w-full items-center justify-center gap-2 py-2 text-sm"><Icon name="home" className="h-4 w-4" /> Colocar na tela do celular</button>
        {steps}
      </div>
    );
  }
  return (
    <div className="card p-4">
      <p className="font-bold text-slate-900">Deixe o sistema na tela do seu celular</p>
      <p className="mt-1 text-sm text-slate-500">Um toque no ícone e ele abre, sem precisar procurar o link.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={install} className="btn flex-1 py-2">Colocar na tela do celular</button>
        <button type="button" onClick={close} className="btn-outline py-2">Agora não</button>
      </div>
      {steps}
    </div>
  );
}
