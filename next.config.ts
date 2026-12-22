import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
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
