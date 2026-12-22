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
    theme_color: "#fffbf2",
    background_color: "#fffbf2",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-app-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
