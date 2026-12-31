import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Documentos da ativação: até 4 MB, o que cabe num pedido na Vercel
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  turbopack: { root: __dirname },
};

export default nextConfig;
