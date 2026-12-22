import QRCode from "qrcode";
import { caminhoConvite } from "@/lib/acesso-evento";
import { comAcessoEvento } from "@/lib/api";

export const GET = comAcessoEvento(async (req) => {
  const url = new URL(caminhoConvite("/copo"), req.url);
  const png = await QRCode.toBuffer(url.href, { margin: 4, scale: 12, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
});
