/** Marca do SistemaJá: o nome escrito, com o acento do "Já" em forma de raio. */
export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-baseline font-extrabold tracking-tight ${className}`} aria-label="SistemaJá">
      <span aria-hidden="true">Sistema</span>
      <span aria-hidden="true" className="relative text-[#8b5cf6]">
        J<span className="relative">a<svg viewBox="0 0 20 26" className="absolute left-[0.16em] top-[-0.2em] h-[0.5em] w-[0.38em]"><path d="M12 0L2 15h7l-3 11 12-16h-7z" fill="currentColor" /></svg></span>
      </span>
    </span>
  );
}
