import { TEMA } from "@/lib/tema";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { MissaoRelampago } from "@/components/MissaoRelampago";
import { CapturarInstalacao } from "@/lib/instalacao-app";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

const baseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://127.0.0.1:3000";
const descricao = "Registre seu copo com uma selfie e acompanhe o ranking da festa ao vivo.";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: `${TEMA.nomeApp} — ${TEMA.descricao}`,
  description: descricao,
  icons: {
    icon: [
      { url: `/temas/${TEMA.id}/favicon.ico`, sizes: "16x16 32x32 48x48" },
      { url: `/temas/${TEMA.id}/icone-192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: { url: `/temas/${TEMA.id}/icone-apple.png`, sizes: "180x180", type: "image/png" },
  },
  openGraph: {
    title: TEMA.nomeApp,
    description: descricao,
    url: "/",
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TEMA.nomeApp,
    description: descricao,
  },
  appleWebApp: {
    capable: true,
    title: TEMA.nomeApp,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: TEMA.cores.fundo,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" data-tema={TEMA.id} className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <CapturarInstalacao />
        <MissaoRelampago />
        {children}
      </body>
    </html>
  );
}
