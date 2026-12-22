import type { NextConfig } from "next";
import { TEMA } from "./src/lib/tema";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // A imagem de compartilhamento lê o logo do tema em tempo de execução.
  outputFileTracingIncludes: { "/opengraph-image": ["./public/temas/**/*.png"] },
  // Endereços fixos (service worker e navegadores) apontam para os ícones do tema.
  async rewrites() {
    const tema = `/temas/${TEMA.id}`;
    return [
      { source: "/icon.png", destination: `${tema}/icone-192.png` },
      { source: "/favicon.ico", destination: `${tema}/favicon.ico` },
    ];
  },
  // Endereços antigos: redirecionam para a página inicial.
  async redirects() {
    return [
      { source: "/entrar", destination: "/", permanent: false },
      { source: "/qr", destination: "/", permanent: false },
      // Feed desativado depois da festa: o endereço antigo vai para o vídeo (se houver) ou para a retrospectiva.
      ...(process.env.NEXT_PUBLIC_FEED_ATIVO === "0"
        ? [{ source: "/feed", destination: process.env.NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL ? "/video" : "/retrospectiva", permanent: false }]
        : []),
      // Sem vídeo de encerramento configurado, /video não existe.
      ...(process.env.NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL ? [] : [{ source: "/video", destination: "/inicio", permanent: false }]),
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
