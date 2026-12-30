/** Botão verde do WhatsApp: abre a conversa com a mensagem pronta (wa.me). */
export default function WhatsAppButton({ href, label = "WhatsApp", compact = false }: { href: string | null; label?: string; compact?: boolean }) {
  if (!href) return <span className="text-xs text-slate-400">sem telefone</span>;
  return (
    <a href={href} target="_blank" rel="noopener" aria-label={`${label} no WhatsApp`} title={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-[#25d366] font-semibold text-[#052e16] shadow-sm hover:bg-[#1fb857] ${compact ? "h-10 w-10" : "px-3 py-1.5 text-xs"}`}>
      <svg viewBox="0 0 24 24" className={compact ? "h-5 w-5" : "h-4 w-4"} fill="currentColor" aria-hidden="true">
        <path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.1 1.6 5.9L0 24l6.4-1.7a11.9 11.9 0 0 0 5.6 1.4c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.4-8.3zM12 21.7c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.8 1 1-3.7-.2-.4a9.8 9.8 0 0 1-1.5-5.2C2.1 6.4 6.5 2 12 2c2.6 0 5.1 1 7 2.9a9.8 9.8 0 0 1 2.9 7c0 5.4-4.4 9.8-9.9 9.8zm5.4-7.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.3z" />
      </svg>
      {!compact && label}
    </a>
  );
}
