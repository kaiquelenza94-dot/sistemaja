"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { pushOff, pushOn } from "@/lib/actions/nutricao-fase2";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const text = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
type State = "carregando" | "sem" | "ios" | "bloqueado" | "off" | "on";
/** Liga e desliga os avisos neste aparelho. No iPhone, só com o app na tela de início. */
export default function PushToggle({ systemId, base, vapid, devices }: { systemId: string; base: string; vapid: string | null; devices: number }) {
  const [state, setState] = useState<State>("carregando"), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), router = useRouter();
  useEffect(() => {
    let live = true;
    void (async (): Promise<State> => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), app = matchMedia("(display-mode: standalone)").matches;
      if (!vapid || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return ios && !app ? "ios" : "sem";
      if (Notification.permission === "denied") return "bloqueado";
      const reg = await navigator.serviceWorker.getRegistration("/"), sub = await reg?.pushManager.getSubscription();
      return sub && devices > 0 ? "on" : "off";
    })().catch((): State => "sem").then((s) => { if (live) setState(s); });
    return () => { live = false; };
  }, [vapid, devices]);
  async function toggle() {
    setBusy(true); setMsg("");
    try {
      if (state === "on") {
        const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
        if (sub) { const r = await pushOff(sub.endpoint); if (r.error) throw new Error(r.error); await sub.unsubscribe(); }
        setState("off"); setMsg("Avisos desligados neste aparelho.");
      } else {
        if ((await Notification.requestPermission()) !== "granted") { setState(Notification.permission === "denied" ? "bloqueado" : "off"); throw new Error("O navegador não liberou os avisos."); }
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        await (await reg.pushManager.getSubscription())?.unsubscribe();
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vapid!) });
        const r = await pushOn(systemId, base, { endpoint: sub.endpoint, p256dh: text(sub.getKey("p256dh")), auth: text(sub.getKey("auth")) });
        if (r.error) { await sub.unsubscribe(); throw new Error(r.error); }
        await reg.showNotification("Avisos ligados", { body: "É assim que os lembretes vão chegar.", icon: undefined, tag: "teste" });
        setState("on"); setMsg("Pronto. Escolha abaixo o que lembrar.");
      }
      router.refresh();
    } catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Não foi possível agora. Tente de novo."); }
    setBusy(false);
  }
  const info: Record<State, [string, string]> = {
    carregando: ["Avisos neste aparelho", "Conferindo..."], sem: ["Este navegador não recebe avisos", "Abra o app no Chrome do celular ou do computador para ligar os lembretes."],
    ios: ["No iPhone, coloque o app na tela de início", "Toque em Compartilhar, depois em Adicionar à Tela de Início. Abra por esse ícone e volte aqui."],
    bloqueado: ["Os avisos estão bloqueados", "Libere as notificações deste site nas configurações do navegador e recarregue a página."], off: ["Avisos desligados neste aparelho", "Ligue para receber os lembretes mesmo com o app fechado."], on: ["Avisos ligados neste aparelho", devices > 1 ? `Você recebe em ${devices} aparelhos.` : "Os lembretes chegam mesmo com o app fechado."],
  };
  return (
    <section className="card flex flex-wrap items-center justify-between gap-3" data-push={state}><div className="min-w-0 flex-1 basis-60"><h2 className="font-bold text-slate-900">{info[state][0]}</h2><p className="text-sm text-slate-500">{info[state][1]}</p>{msg && <p role="status" className="mt-1 text-sm font-medium text-slate-900">{msg}</p>}</div>{(state === "off" || state === "on") && <button type="button" disabled={busy} onClick={toggle} className={state === "on" ? "btn-outline" : "btn"}>{busy ? "Um instante..." : state === "on" ? "Desligar" : "Ligar avisos"}</button>}</section>
  );
}
