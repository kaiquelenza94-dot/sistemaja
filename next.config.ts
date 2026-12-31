import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: { bodySizeLimit: "3mb" },
    // A Hostinger bloqueia conexões locais durante o build
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  // Endereço curto da página de venda (usesistemaja.com.br/barbearia)
  async rewrites() {
    return [
      { source: "/barbearia", destination: "/v/barbearia" },
      // Login dentro do endereço de cada painel, para o atalho do celular não sair do aplicativo
      { source: "/painel/entrar", destination: "/entrar" },
      { source: "/admin/entrar", destination: "/entrar" },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
