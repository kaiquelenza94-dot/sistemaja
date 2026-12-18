/** Endereço público do site do assinante (vitrine dos sistemas que ele vende). */
export function lojaUrl(slug: string) {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  return root && !root.startsWith("localhost") ? `https://${root}/loja/${slug}` : `/loja/${slug}`;
}
