"use client";
import Link, { useLinkStatus } from "next/link";

function Label({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "animate-pulse opacity-60" : ""}>{children}{pending && <span role="status" className="sr-only">Abrindo</span>}</span>;
}

/** Link da barra da agenda: pisca de leve assim que é tocado, para não parecer travado em internet lenta. */
export default function NavLink({ children, ...props }: React.ComponentProps<typeof Link>) {
  return <Link {...props}><Label>{children}</Label></Link>;
}
