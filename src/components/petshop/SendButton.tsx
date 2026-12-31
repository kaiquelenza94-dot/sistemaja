"use client";

import { useState } from "react";
import { markNotice, toldReady } from "@/lib/actions/petshop";
import WhatsAppButton from "@/components/WhatsAppButton";

/** WhatsApp com a mensagem pronta. Ao abrir, anota que o recado foi mandado. */
export default function SendButton({ href, label, kind, refId, told }: { href: string | null; label: string; kind: "vacina" | "pet" | "pronto" | ""; refId: string; told?: boolean }) {
  const [sent, setSent] = useState(false);
  return <span className="inline-flex flex-wrap items-center gap-2" onClick={() => { if (!href || !kind) return; setSent(true); void (kind === "pronto" ? toldReady(refId) : markNotice(kind, refId)); }}><WhatsAppButton href={href} label={label} />{(sent || told) && <span className="text-xs text-green-700">✓ avisado</span>}</span>;
}
