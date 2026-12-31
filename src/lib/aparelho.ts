"use client";
import { useSyncExternalStore } from "react";

/** Preferências e avisos que valem só neste aparelho (som, notificações, impressão). */
let ctx: AudioContext | null = null;
export function beep() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    [0, 0.25, 0.5].forEach((t, i) => { const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.value = i === 1 ? 660 : 880; g.gain.setValueAtTime(0.25, ctx!.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + t + 0.22); o.connect(g).connect(ctx!.destination); o.start(ctx!.currentTime + t); o.stop(ctx!.currentTime + t + 0.24); });
  } catch { /* navegador sem som */ }
}

const subs = new Set<() => void>();
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const changed = () => subs.forEach((f) => f());
const read = (key: string) => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };
/** Escolha guardada só neste aparelho. */
export function usePref(key: string): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(sub, () => read(key), () => false);
  return [v, (n) => { try { localStorage.setItem(key, n ? "1" : "0"); } catch { /* modo privado */ } changed(); }];
}

type Perm = NotificationPermission | "none";
const perm = (): Perm => (typeof Notification === "undefined" || !("serviceWorker" in navigator) ? "none" : Notification.permission);
/** Avisos na tela do aparelho: funcionam com a página aberta, mesmo em outra aba ou minimizada. */
export function useNotify(key: string) {
  const [want, setWant] = usePref(key), p = useSyncExternalStore<Perm>(sub, perm, () => "none");
  const on = want && p === "granted";
  async function toggle() {
    if (on) return setWant(false);
    const r = p === "granted" ? p : await Notification.requestPermission();
    if (r === "granted") { await navigator.serviceWorker.register("/sw.js").catch(() => null); setWant(true); }
    changed();
  }
  return { on, blocked: p === "denied", supported: p !== "none", toggle };
}
/** Mostra o aviso. No Android ele só sai pelo service worker; o "tag" evita aviso repetido. */
export async function notify(title: string, body: string, url: string, tag: string) {
  try {
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js"));
    if (!reg.active) await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, tag, data: { url } });
  } catch { /* aparelho sem suporte */ }
}
