"use client";
import { useRouter } from "next/navigation";

/** Sol e lua: troca entre claro e escuro e lembra a escolha (cookie "tema"). */
export default function ThemeToggle({ light }: { light: boolean }) {
  const router = useRouter();
  function change() {
    document.cookie = `tema=${light ? "escuro" : "claro"}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }
  return (
    <button
      type="button"
      aria-label={light ? "Usar tema escuro" : "Usar tema claro"}
      title={light ? "Tema escuro" : "Tema claro"}
      onClick={change}
      className="rounded-full border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
        {light
          ? <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          : <path d="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />}
      </svg>
    </button>
  );
}
