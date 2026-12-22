import { TEMA } from "@/lib/tema";
import { ImageResponse } from "next/og";
import { comAcessoEvento } from "@/lib/api";
import { HORARIO_FESTA } from "@/lib/config";
import { db } from "@/lib/db";
import { MEDALHAS } from "@/lib/medalhas";
import { calcularDashboard, calcularSocial } from "@/lib/stats";

const dataFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, day: "2-digit", month: "2-digit", year: "numeric" })
  .format(new Date(HORARIO_FESTA.inicio));
const numero = (valor: number, casas = 0) =>
  valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

async function logo(req: Request) {
  try {
    const resposta = await fetch(new URL(`/temas/${TEMA.id}/logo.png`, req.url), { cache: "force-cache" });
    if (!resposta.ok) return null;
    return `data:image/png;base64,${Buffer.from(await resposta.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "28px 32px", borderRadius: 32, backgroundColor: TEMA.cores.areia, border: `3px solid ${TEMA.cores.borda}` }}>
      <div style={{ display: "flex", fontSize: 88, fontWeight: 800, lineHeight: 1, letterSpacing: -2 }}>{valor}</div>
      <div style={{ display: "flex", marginTop: 10, fontSize: 32, color: "#5b6573" }}>{rotulo}</div>
    </div>
  );
}

/** "Resumo da festa": imagem pessoal para baixar ou compartilhar (estilo retrospectiva). */
async function _GET(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Entre na festa para gerar seu resumo." }, { status: 401 });

  const [{ participantes, copos, mensagens, reacoes }, ajustes, imagemLogo] = await Promise.all([db.listarFeed(), db.ajustes(), logo(req)]);
  const painel = calcularDashboard(participantes, copos, ajustes, mensagens, ajustes.encerradaEm ? Date.parse(ajustes.encerradaEm) : undefined);
  const medalhas = calcularSocial(participantes, copos, mensagens, reacoes).medalhas[eu.id] ?? [];
  const indice = painel.ranking.findIndex((r) => r.id === eu.id);
  const linha = indice >= 0 ? painel.ranking[indice] : null;
  const posicao = linha && linha.bebidas > 0 ? indice + 1 : null;
  const aguas = mensagens.filter((m) => m.participanteId === eu.id && m.tipoPublicacao === "agua").length;
  const meusCopos = linha?.copos ?? 0;

  return new ImageResponse(
    (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: 72, gap: 36,
        backgroundColor: TEMA.cores.fundo, backgroundImage: `radial-gradient(ellipse at 20% 0%, ${TEMA.cores.brilho} 0%, ${TEMA.cores.fundo} 60%)`, color: "#1e2a3a",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {imagemLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imagemLogo} width={110} height={110} alt="" style={{ objectFit: "contain" }} />
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 60, fontWeight: 800, letterSpacing: -2 }}>{TEMA.nomeApp}</div>
            <div style={{ display: "flex", fontSize: 32, color: TEMA.cores.primaria, fontWeight: 700 }}>Resumo da festa · {dataFesta}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 24 }}>
          <div style={{ display: "flex", fontSize: 40, color: "#5b6573" }}>Participei do {TEMA.nomeApp}</div>
          <div style={{ display: "flex", fontSize: 92, fontWeight: 800, letterSpacing: -3, lineHeight: 1.05 }}>{eu.nome}</div>
          <div style={{ display: "flex", fontSize: 40, color: "#5b6573" }}>Time {eu.area}</div>
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          <Numero valor={numero(meusCopos)} rotulo={meusCopos === 1 ? TEMA.unidade.um : TEMA.unidade.varios} />
          <Numero valor={posicao ? `${posicao}º` : "—"} rotulo={`no ranking de ${numero(participantes.length)}`} />
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          <Numero valor={`${numero(linha?.litros ?? 0, 1)} L`} rotulo="no total" />
          <Numero valor={numero(aguas)} rotulo={aguas === 1 ? "copo de água" : "copos de água"} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>{medalhas.length ? "Medalhas" : "Medalhas da festa"}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {medalhas.length ? medalhas.map((id) => (
              <div key={id} style={{ display: "flex", padding: "12px 24px", borderRadius: 999, backgroundColor: "#f6b93b", fontSize: 32, fontWeight: 700 }}>
                {MEDALHAS[id].nome}
              </div>
            )) : (
              <div style={{ display: "flex", fontSize: 32, color: "#5b6573" }}>Ainda dá tempo de conquistar a primeira!</div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#5b6573" }}>
          <div style={{ display: "flex" }}>{TEMA.descricao}</div>
          <div style={{ display: "flex" }}>Beba com moderação</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = comAcessoEvento(_GET);
