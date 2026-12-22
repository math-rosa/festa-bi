import { TEMA } from "@/lib/tema";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { HORARIO_FESTA } from "@/lib/config";

const dataFesta = new Intl.DateTimeFormat("pt-BR", {
  timeZone: HORARIO_FESTA.fuso,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
}).format(new Date(HORARIO_FESTA.inicio));
const formatarHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: HORARIO_FESTA.fuso,
  hour: "2-digit",
  minute: "2-digit",
});
const horaFesta = (iso: string) => formatarHora.format(new Date(iso)).replace(/:00$/, "h").replace(":", "h");
const horario = `${dataFesta[0].toUpperCase()}${dataFesta.slice(1)} · ${horaFesta(HORARIO_FESTA.inicio)} às ${horaFesta(HORARIO_FESTA.fim)}`;

export const alt = `${TEMA.nomeApp}. ${horario}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logoBuffer = await readFile(join(process.cwd(), "public", "temas", TEMA.id, "logo.png"));
  const logoDataUri = `data:image/png;base64,${logoBuffer.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 48,
          backgroundColor: TEMA.cores.fundo,
          backgroundImage: `radial-gradient(ellipse at 22% 50%, ${TEMA.cores.brilho} 0%, ${TEMA.cores.fundo} 62%)`,
          color: "#1e2a3a",
          padding: 56,
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 320,
            height: 320,
            flexShrink: 0,
            borderRadius: 56,
            backgroundColor: TEMA.cores.areia,
            border: `3px solid ${TEMA.cores.borda}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoDataUri}
            width={286}
            height={286}
            alt=""
            style={{ objectFit: "contain" }}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 124,
              fontWeight: 800,
              letterSpacing: -4,
              lineHeight: 1,
              color: "#1e2a3a",
            }}
          >
            {TEMA.nomeApp}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 42,
              lineHeight: 1.2,
              fontWeight: 700,
              color: TEMA.cores.primaria,
            }}
          >
            {horario}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
