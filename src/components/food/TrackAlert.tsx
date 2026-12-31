"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { notify, useNotify } from "@/lib/aparelho";

/** Página do cliente: avisa no aparelho quando o pedido muda de etapa. */
export default function TrackAlert({ status, title, body }: { status: string; title: string; body: string }) {
  const { on } = useNotify("avisos-meu-pedido"), path = usePathname(), was = useRef(status);
  useEffect(() => {
    if (was.current === status) return;
    was.current = status;
    if (on) void notify(title, body, path, `meu-pedido-${path}`);
  }, [status, on, title, body, path]);
  return null;
}
