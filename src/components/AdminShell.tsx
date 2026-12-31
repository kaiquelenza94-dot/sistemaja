"use client";
import BrandMark from "@/components/BrandMark";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";

/** `full` recarrega a página: usado para ir a outro painel, que tem atalho de celular próprio. */
export type ShellItem = { href: string; label: string; icon: string; group: string; exact?: boolean; full?: boolean };
type Tip = { title: string; text: string; href: string; label: string; icon?: string; external?: boolean };

const ICONS: Record<string, string> = {
  dash: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  agenda: "M8 2v3M16 2v3M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  servicos: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z",
  equipe: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  planos: "M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.8 5.8 21.2l1.4-7L2 9.4l7-.9z",
  clientes: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  config: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  site: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  gift: "M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z",
  home: "M3 12l9-9 9 9M5 10v10h14V10M10 20v-6h4v6",
  plus: "M12 5v14M5 12h14",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  menu: "M4 6h16M4 12h16M4 18h16",
  drop: "M12 3s6.500 6.500 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 9.500 12 3 12 3z",
  voltar: "M15 18l-6-6 6-6",
  chart: "M3 3v18h18M7 15l4-4 3 3 5-6",
  caixa: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  percent: "M19 5L5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  repeat: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
  megaphone: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
  receipt: "M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2zM9 7h6M9 11h6M9 15h4",
  layers: "M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14h1M14 20h1M18 18h3v3h-3z",
  dumbbell: "M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12",
  ruler: "M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2",
  funnel: "M3 4h18l-7 9v6l-4 2v-8z",
  play: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM10 8l6 4-6 4z",
  bag: "M6 7h12l1.5 14h-15zM9 10V6a3 3 0 0 1 6 0v4",
  table: "M3 9h18M5 9l-1 11M19 9l1 11M7 14h10M12 9v5",
  flame: "M12 22a7 7 0 0 0 7-7c0-5-4-6-4-11-3 1-5 4-5 7-1-1-1.500-2-1.500-3C6.500 10 5 12.500 5 15a7 7 0 0 0 7 7zM12 22a3 3 0 0 0 3-3c0-2-3-4-3-4s-3 2-3 4a3 3 0 0 0 3 3z",
  bike: "M5.500 20a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM18.500 20a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5.500 16.500L9 9h6l3.500 7.500M9 9l4 7.500h5.500M14 5h2.500L15 9",
  menubook: "M4 4h6a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h6z",
  stetho: "M5 3H4v6a5 5 0 0 0 10 0V3h-1M9 14v2a5 5 0 0 0 10 0v-3M19 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  video: "M3 6h12v12H3zM15 11l6-4v10l-6-4z",
  door: "M5 21V3h11v18M3 21h18M12 12h.01M16 6h3v15",
  chat: "M4 5h16v11H9l-5 4z",
  heart: "M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11zM8 11h2l1.500-2.500 2 5L15 11h1.500",
  box: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
};

export function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function AdminShell({
  systemName, subtitle = "Painel de gestão", logo, items, tip, search, bell, userName, userSub, light, themeToggle, bottomNav, titles, install, children,
}: {
  systemName: string; subtitle?: string; logo: React.ReactNode; items: ShellItem[]; tip?: Tip;
  search?: { action: string; placeholder: string }; bell?: { href: string; count: number };
  userName: string; userSub?: React.ReactNode; dark?: boolean; light?: boolean; themeToggle?: boolean;
  /** Atalhos fixos embaixo (ex.: Agenda e Clientes); o botão "Menu" é adicionado no fim, menos quando já são 5. "center" vira o botão redondo do meio. */
  bottomNav?: { href: string; label: string; icon: string; center?: boolean }[];
  /** Título das páginas que não estão no menu: começo do endereço e nome. */
  titles?: Record<string, string>;
  /** Botão de colocar o atalho na tela do celular (menu lateral). */
  install?: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const clean = (s: string) => (s.length > 1 ? s.replace(/\/$/, "") : s) || "/";
  const isActive = (i: ShellItem) => (i.exact ? clean(path) === clean(i.href || "/") : path.startsWith(i.href));
  const current = items.find(isActive), title = current?.label ?? Object.entries(titles ?? {}).find(([k]) => path.startsWith(k))?.[1] ?? "Painel";
  const groups = Array.from(new Set(items.map((i) => i.group)));

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g}</p>
          <ul className="space-y-1">
            {items.filter((i) => i.group === g).map((i) => {
              const on = isActive(i), Tag = i.full ? "a" : Link;
              return (
                <li key={i.href}>
                  <Tag
                    href={i.href || "/"}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${on ? "brand-grad text-white shadow-md" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
                  >
                    <Icon name={i.icon} className="h-[18px] w-[18px]" />
                    {i.label}
                  </Tag>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const side = (
    <>
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        {logo}
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">{systemName === "SistemaJá" ? <BrandMark className="text-lg" /> : systemName}</p>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
      </div>
      {nav}
      <div className="space-y-3 p-3">
        {install}
        {tip && (
          <div className="brand-soft rounded-2xl border border-white/10 p-4 text-center shadow-inner [@media(max-height:960px)]:hidden">
            <div className="brand-grad mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-lg">
              <Icon name={tip.icon ?? "site"} className="h-[18px] w-[18px]" />
            </div>
            <p className="text-sm font-bold text-slate-900">{tip.title}</p>
            <p className="mt-1 text-xs text-slate-500">{tip.text}</p>
            <a href={tip.href || "/"} target={tip.external ? "_blank" : undefined} className="brand-grad mt-3 flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-white">
              <Icon name={tip.icon ?? "site"} className="h-4 w-4" /> {tip.label}
            </a>
          </div>
        )}
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 p-2.5">
          <div className="brand-grad flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white">{userName[0]?.toUpperCase() ?? "A"}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{userName}</p>
            <div className="text-xs text-slate-500">{userSub}</div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className={`${light ? "tema-claro" : "tema-escuro"} fixed inset-0 z-50 flex bg-slate-50`}>
      <aside className="m-3 hidden w-64 shrink-0 flex-col rounded-3xl border border-slate-200 bg-white shadow-sm lg:flex">{side}</aside>
      {open && (
        <div className={`fixed inset-0 z-50 ${bottomNav ? "" : "lg:hidden"}`}>
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-xl">{side}</aside>
        </div>
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button onClick={() => setOpen(true)} className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 lg:hidden" aria-label="Abrir menu">
              <Icon name="menu" />
            </button>
            {search && (
              <form action={search.action} className="relative hidden max-w-md flex-1 sm:block">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><Icon name="search" className="h-[18px] w-[18px]" /></span>
                <input name="q" placeholder={search.placeholder} className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-sm outline-none focus:border-slate-400" />
              </form>
            )}
            <h1 className="font-display text-xl font-bold text-slate-900 sm:hidden">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
          {themeToggle && <ThemeToggle light={!!light} />}
          {bell && (
            <Link href={bell.href} className="relative rounded-full border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50" aria-label="Avisos">
              <Icon name="bell" />
              {bell.count > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">{bell.count}</span>}
            </Link>
          )}
          </div>
        </header>
        <main className={`flex-1 overflow-y-auto px-4 sm:px-8 ${bottomNav ? "pb-28" : "pb-8"}`}>
          <div className="mx-auto max-w-6xl">
            <h1 className="font-display mb-6 hidden text-3xl font-bold text-slate-900 sm:block">{title}</h1>{children}</div>
        </main>
        {bottomNav && (
          <nav aria-label="Atalhos" className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className={`pointer-events-auto grid w-full max-w-md ${bottomNav.length === 5 ? "grid-cols-5" : "grid-cols-3"} gap-1 rounded-3xl border border-slate-200 bg-white p-1.5 shadow-2xl`}>
              {bottomNav.map((b) => {
                const on = path.startsWith(b.href) && !bottomNav.some((o) => o.href.length > b.href.length && path.startsWith(o.href));
                if (b.center) return (
                  <Link key={b.href} href={b.href} aria-current={on ? "page" : undefined} className="flex flex-col items-center gap-0.5 pb-2 text-xs font-semibold text-slate-900">
                    <span className="brand-grad -mt-6 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-white"><Icon name={b.icon} className="h-7 w-7" /></span>{b.label}
                  </Link>
                );
                return (
                  <Link key={b.href} href={b.href} className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-xs font-semibold transition ${on ? "brand-grad text-white shadow-md" : "text-slate-600 hover:bg-slate-100"}`}>
                    <Icon name={b.icon} className="h-5 w-5" />{b.label}
                  </Link>
                );
              })}
              {bottomNav.length < 5 && <button type="button" onClick={() => setOpen(true)} className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 ${open ? "bg-slate-100" : ""}`}>
                <Icon name="menu" className="h-5 w-5" />Menu
              </button>}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
