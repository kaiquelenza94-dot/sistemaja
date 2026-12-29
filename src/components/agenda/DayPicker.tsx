"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Etiqueta do dia que abre o calendário do aparelho. `href` traz DIA no lugar da data. */
export default function DayPicker({ label, value, href }: { label: string; value: string; href: string }) {
  const router = useRouter(), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  return (
    <label className="agenda-dia relative flex h-10 min-w-0 flex-1 items-center justify-center rounded-full px-4 text-sm font-semibold first-letter:uppercase sm:flex-none">
      <span className="truncate">{label}</span>
      <input type="date" aria-label="Ir para a data" defaultValue={value} key={value} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* o toque já abriu */ } }}
        onChange={(e) => {
          // No iPhone o valor muda enquanto a roda gira: espera a pessoa parar
          const v = e.target.value;
          clearTimeout(wait.current);
          if (/^20\d{2}-\d{2}-\d{2}$/.test(v)) wait.current = setTimeout(() => router.push(href.replace("DIA", v)), 700);
        }} />
    </label>
  );
}
