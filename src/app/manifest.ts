import { TEMA } from "@/lib/tema";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: TEMA.nomeApp,
    short_name: TEMA.nomeApp,
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: TEMA.cores.fundo,
    background_color: TEMA.cores.fundo,
    icons: [
      { src: `/temas/${TEMA.id}/icone-192.png`, sizes: "192x192", type: "image/png" },
      { src: `/temas/${TEMA.id}/icone-512.png`, sizes: "512x512", type: "image/png" },
    ],
  };
}
