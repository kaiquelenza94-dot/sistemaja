import "server-only";

/** Endereço público, sem barra no fim. Na Vercel, sem nada configurado, usa o endereço que ela dá ao projeto. */
export function enderecoDoSite() {
  const v = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return v.replace(/\/$/, "");
}
