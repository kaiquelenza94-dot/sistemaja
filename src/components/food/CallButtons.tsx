"use client";
import { useState, useTransition } from "react";
import { callWaiter } from "@/lib/actions/restaurante";

export default function CallButtons({ token, hasBill }: { token: string; hasBill: boolean }) {
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({}), [busy, start] = useTransition();
  const go = (k: string) => start(async () => setMsg(await callWaiter(token, k)));
  return <div className="space-y-2"><div className="flex gap-2"><button type="button" disabled={busy} onClick={() => go("garcom")} className="btn-outline flex-1">🙋 Chamar garçom</button>{hasBill && <button type="button" disabled={busy} onClick={() => go("conta")} className="btn-outline flex-1">🧾 Pedir a conta</button>}</div>{(msg.ok || msg.error) && <p role="status" className={`text-center text-sm font-semibold ${msg.error ? "text-red-600" : "text-emerald-600"}`}>{msg.error ?? msg.ok}</p>}</div>;
}
