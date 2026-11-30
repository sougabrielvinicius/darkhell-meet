// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Gera a pasta "out" com o site pronto pra subir no Netlify
  output: "export",

  // Site estático não tem servidor de otimização de imagem
  images: {
    unoptimized: true,
  },

  // Não mostra o indicador do Next no canto da tela durante o desenvolvimento
  devIndicators: false,
};

export default nextConfig;