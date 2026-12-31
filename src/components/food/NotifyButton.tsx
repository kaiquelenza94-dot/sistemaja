"use client";
import { useNotify } from "@/lib/aparelho";

/** Liga ou desliga os avisos na tela deste aparelho. Some quando o navegador não tem esse recurso. */
export default function NotifyButton({ pref, label = "Ativar avisos" }: { pref: string; label?: string }) {
  const n = useNotify(pref);
  if (!n.supported) return null;
  if (n.blocked) return <span className="text-xs text-amber-600">Avisos bloqueados. Libere nas permissões do navegador.</span>;
  return <button type="button" aria-pressed={n.on} onClick={n.toggle} className="btn-outline px-3 py-1.5 text-xs">{n.on ? "📲 Avisos ligados" : `📲 ${label}`}</button>;
}
