"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Busca novidades sozinha enquanto a tela está aberta. */
export default function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) router.refresh(); }, seconds * 1000); return () => clearInterval(t); }, [router, seconds]);
  return null;
}
