import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { neon } from "@neondatabase/serverless";
import { COOLDOWN_SEGUNDOS, DEFAULTS } from "./config";
import { ehGenero, type Genero } from "./genero";
import { chaveArea, chaveNome, podioAtual } from "./stats";
import type {
  Ajustes,
  AlvoReacao,
  Copo,
  DadosFesta,
  InscricaoPush,
  Marcacao,
  MensagemFeed,
  Participante,
  ParticipanteComToken,
  Reacao,
  TipoReacao,
  TipoRegistro,
} from "./types";

/**
 * Camada de dados. Usa Postgres (Neon) quando DATABASE_URL/POSTGRES_URL existe;
 * caso contrário grava num arquivo JSON local em .data/ (bom para desenvolvimento).
 */
export type EstadoFoto = "visivel" | "oculta" | "ausente";
type EdicaoPerfil = Pick<Participante, "nome" | "area" | "fotoPerfil" | "fotoPerfilCopoId">;
/** Resposta de quem foi marcado num brinde em grupo. */
export type RespostaMarcacao = "confirmada" | "recusada" | "ausente" | "encerrada";
type ResultadoEdicao = "conflito" | "ausente" | "selfieIndisponivel" | { participante: Participante; fotoAnterior: string | null };
type IdentidadeParticipante = Pick<Participante, "id" | "nome" | "area">;

interface Banco {
  criarParticipante(nome: string, area: string, token?: string): Promise<ParticipanteComToken | null>;
  participantePorToken(token: string): Promise<Participante | null>;
  participantePorNomeArea(nome: string, area: string): Promise<ParticipanteComToken | null>;
  salvarRecuperacao(id: string, hash: string, expiraEm: string): Promise<boolean>;
  recuperarCadastro(perfil: IdentidadeParticipante, hash: string, novoToken: string): Promise<Participante | null>;
  atualizarPerfil(id: string, perfil: EdicaoPerfil): Promise<ResultadoEdicao>;
  listarInscricoesPush(): Promise<InscricaoPush[]>;
  salvarInscricaoPush(inscricao: InscricaoPush): Promise<void>;
  apagarInscricaoPush(endpoint: string, participanteId: string, auth?: string): Promise<void>;
  /** Grava o pódio atual (IDs do top 3) e devolve o anterior e o novo quando ele mudou. */
  registrarPodioPush(somenteInicializar?: boolean): Promise<{ antes: string[]; depois: string[] } | null>;
  /** Marca o lembrete da hora `slot` (epoch ms) como enviado; devolve false se outro processo já enviou. */
  reivindicarLembretePush(slot: number): Promise<boolean>;
  ultimoCopo(participanteId: string): Promise<Copo | null>;
  copoPorId(id: string): Promise<Copo | null>;
  ocultarFotoCopo(id: string, ocultar: boolean): Promise<Copo | null>;
  /** Situação de uma foto no banco: ainda publicada, oculta pela organização ou excluída. */
  estadoFoto(chave: string): Promise<EstadoFoto>;
  registrarCopo(copo: Pick<Copo, "id" | "participanteId" | "foto" | "legenda" | "missao">, marcados?: string[]): Promise<Copo | null>;
  editarTipoFoto(id: string, participanteId: string, tipo: TipoRegistro): Promise<"ausente" | "encerrada" | "atualizada" | "mudouChopp">;
  tudo(): Promise<{ participantes: Participante[]; copos: Copo[] }>;
  listarFeed(): Promise<DadosFesta>;
  criarMensagem(mensagem: Omit<MensagemFeed, "criadoEm">, marcados?: string[]): Promise<MensagemFeed | null>;
  responderMarcacao(registroId: string, participanteId: string, aceitar: boolean): Promise<RespostaMarcacao>;
  mensagemPorId(id: string): Promise<MensagemFeed | null>;
  ultimaMensagem(participanteId: string): Promise<MensagemFeed | null>;
  alternarReacao(
    alvoTipo: AlvoReacao,
    alvoId: string,
    participanteId: string,
    emoji: TipoReacao,
  ): Promise<{ ativo: boolean } | null>;
  reacoesDoAlvo(alvoTipo: AlvoReacao, alvoId: string): Promise<Reacao[]>;
  existeAlvo(alvoTipo: AlvoReacao, alvoId: string): Promise<boolean>;
  apagarCopo(id: string): Promise<Copo | null>;
  apagarMensagem(id: string): Promise<MensagemFeed | null>;
  /** O próprio participante remove a selfie de um copo; o copo continua contando. Devolve a chave apagada. */
  removerFotoCopo(id: string, participanteId: string): Promise<string | null>;
  unificarParticipantes(origem: string, destino: string): Promise<boolean>;
  apagarParticipante(id: string): Promise<string[] | null>;
  limparDados(manterPerfis: boolean): Promise<string[]>; // devolve as chaves das fotos apagadas
  encerrarFesta(): Promise<{ encerradaEm: string; novo: boolean }>;
  ajustes(): Promise<Ajustes>;
  salvarAjustes(a: Partial<Ajustes>): Promise<Ajustes>;
}

function lerLista(valor: string): string[] {
  try {
    const lista = JSON.parse(valor) as unknown;
    return Array.isArray(lista) ? lista.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function lerGeneros(valor: string): Ajustes["generos"] {
  try {
    const mapa = JSON.parse(valor) as unknown;
    if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) return {};
    return Object.fromEntries(Object.entries(mapa).filter((par): par is [string, Genero] => ehGenero(par[1])));
  } catch {
    return {};
  }
}

function lerMissao(valor: string): Ajustes["missao"] {
  try {
    const missao = JSON.parse(valor) as Ajustes["missao"];
    return missao && typeof missao.texto === "string" && typeof missao.fim === "string" ? missao : null;
  } catch {
    return null;
  }
}

const novoToken = () => randomBytes(24).toString("base64url");
const TRAVA_FESTA = 1820461561;
const identidade = (nome: string, area: string) => JSON.stringify([chaveNome(nome), chaveArea(area)]);

// ---------------------------------------------------------------- Postgres

function bancoPostgres(url: string): Banco {
  const sql = neon(url);
  let pronto: Promise<unknown> | null = null;

  const migrar = () =>
    (pronto ??= (async () => {
      await sql`CREATE TABLE IF NOT EXISTS participantes (
        id TEXT PRIMARY KEY,
        token TEXT UNIQUE NOT NULL,
        nome TEXT NOT NULL,
        area TEXT NOT NULL,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`ALTER TABLE participantes ADD COLUMN IF NOT EXISTS identidade TEXT`;
      await sql`ALTER TABLE participantes ADD COLUMN IF NOT EXISTS foto_perfil TEXT`;
      await sql`ALTER TABLE participantes ADD COLUMN IF NOT EXISTS recuperacao_hash TEXT, ADD COLUMN IF NOT EXISTS recuperacao_expira_em TIMESTAMPTZ`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS participantes_identidade ON participantes(identidade)`;
      await sql`CREATE TABLE IF NOT EXISTS copos (
        id TEXT PRIMARY KEY,
        participante_id TEXT NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
        foto TEXT,
        legenda TEXT,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`ALTER TABLE copos ADD COLUMN IF NOT EXISTS legenda TEXT`;
      await sql`ALTER TABLE copos ADD COLUMN IF NOT EXISTS missao TEXT`;
      await sql`ALTER TABLE copos ADD COLUMN IF NOT EXISTS foto_oculta BOOLEAN NOT NULL DEFAULT FALSE`;
      await sql`ALTER TABLE participantes ADD COLUMN IF NOT EXISTS foto_perfil_copo_id TEXT REFERENCES copos(id) ON DELETE SET NULL`;
      await sql`CREATE INDEX IF NOT EXISTS copos_selfie_oculta ON copos(foto) WHERE foto_oculta`;
      await sql`CREATE INDEX IF NOT EXISTS copos_participante ON copos(participante_id, criado_em)`;
      await sql`CREATE TABLE IF NOT EXISTS mensagens_feed (
        id TEXT PRIMARY KEY,
        participante_id TEXT NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
        copo_id TEXT REFERENCES copos(id) ON DELETE CASCADE,
        texto TEXT NOT NULL,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS mensagens_feed_criado ON mensagens_feed(criado_em)`;
      await sql`ALTER TABLE mensagens_feed ADD COLUMN IF NOT EXISTS foto TEXT, ADD COLUMN IF NOT EXISTS tipo_publicacao TEXT`;
      await sql`ALTER TABLE mensagens_feed ADD COLUMN IF NOT EXISTS missao TEXT`;
      await sql`ALTER TABLE mensagens_feed ADD COLUMN IF NOT EXISTS mensagem_id TEXT REFERENCES mensagens_feed(id) ON DELETE CASCADE`;
      await sql`CREATE TABLE IF NOT EXISTS reacoes (
        id TEXT PRIMARY KEY,
        alvo_tipo TEXT NOT NULL,
        alvo_id TEXT NOT NULL,
        participante_id TEXT NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
        emoji TEXT NOT NULL,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(alvo_tipo, alvo_id, participante_id, emoji)
      )`;
      await sql`CREATE INDEX IF NOT EXISTS reacoes_alvo ON reacoes(alvo_tipo, alvo_id)`;
      // `registro_id` aponta para copos ou mensagens_feed: o registro pode trocar de tabela mantendo o id.
      await sql`CREATE TABLE IF NOT EXISTS marcacoes (
        registro_id TEXT NOT NULL,
        participante_id TEXT NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
        confirmada_em TIMESTAMPTZ,
        PRIMARY KEY (registro_id, participante_id)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)`;
      await sql`CREATE TABLE IF NOT EXISTS inscricoes_push (
        endpoint TEXT PRIMARY KEY,
        participante_id TEXT NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL
      )`;
    })().catch((e) => {
      pronto = null;
      throw e;
    }));

  type LinhaP = {
    id: string;
    nome: string;
    area: string;
    criado_em: string | Date;
    foto_perfil?: string | null;
    foto_perfil_copo_id?: string | null;
  };
  type LinhaC = {
    id: string;
    participante_id: string;
    foto: string | null;
    foto_oculta: boolean;
    legenda?: string | null;
    missao?: string | null;
    criado_em: string | Date;
  };
  type LinhaM = {
    id: string;
    participante_id: string;
    copo_id: string | null;
    mensagem_id?: string | null;
    texto: string;
    foto: string | null;
    tipo_publicacao: MensagemFeed["tipoPublicacao"];
    missao?: string | null;
    criado_em: string | Date;
  };
  type LinhaR = {
    id: string;
    alvo_tipo: AlvoReacao;
    alvo_id: string;
    participante_id: string;
    emoji: TipoReacao;
    criado_em: string | Date;
  };
  const iso = (d: string | Date) => new Date(d).toISOString();
  const toP = (r: LinhaP): Participante => ({
    id: r.id, nome: r.nome, area: r.area, criadoEm: iso(r.criado_em), fotoPerfil: r.foto_perfil ?? null,
    fotoPerfilCopoId: r.foto_perfil_copo_id ?? null,
  });
  const toC = (r: LinhaC): Copo => ({
    id: r.id,
    participanteId: r.participante_id,
    foto: r.foto,
    fotoOculta: r.foto_oculta,
    legenda: r.legenda ?? null,
    missao: r.missao ?? null,
    criadoEm: iso(r.criado_em),
  });
  const toM = (r: LinhaM): MensagemFeed => ({
    id: r.id,
    participanteId: r.participante_id,
    copoId: r.copo_id ?? null,
    mensagemId: r.mensagem_id ?? null,
    texto: r.texto,
    foto: r.foto ?? null,
    tipoPublicacao: r.tipo_publicacao ?? null,
    missao: r.missao ?? null,
    criadoEm: iso(r.criado_em),
  });
  const toR = (r: LinhaR): Reacao => ({
    id: r.id,
    alvoTipo: r.alvo_tipo,
    alvoId: r.alvo_id,
    participanteId: r.participante_id,
    emoji: r.emoji,
    criadoEm: iso(r.criado_em),
  });

  type LinhaMarcacao = { registro_id: string; participante_id: string; criado_em: string | Date; confirmada_em: string | Date | null };
  const toMarcacao = (r: LinhaMarcacao): Marcacao => ({
    registroId: r.registro_id, participanteId: r.participante_id, criadoEm: iso(r.criado_em),
    confirmadaEm: r.confirmada_em ? iso(r.confirmada_em) : null,
  });
  /** Marca as pessoas na mesma transação do registro; um reenvio não duplica nem reabre a marcação. */
  const marcar = (tabela: "copos" | "mensagens_feed", id: string, autor: string, marcados: string[]) => marcados.length === 0 ? [] : [
    tabela === "copos"
      ? sql`INSERT INTO marcacoes (registro_id, participante_id) SELECT ${id}, p.id FROM participantes p
          WHERE p.id = ANY(${marcados}::text[]) AND p.id <> ${autor}
            AND EXISTS (SELECT 1 FROM copos WHERE id = ${id} AND participante_id = ${autor}) ON CONFLICT DO NOTHING`
      : sql`INSERT INTO marcacoes (registro_id, participante_id) SELECT ${id}, p.id FROM participantes p
          WHERE p.id = ANY(${marcados}::text[]) AND p.id <> ${autor}
            AND EXISTS (SELECT 1 FROM mensagens_feed WHERE id = ${id} AND participante_id = ${autor}) ON CONFLICT DO NOTHING`,
  ];

  return {
    async criarParticipante(nome, area, token = novoToken()) {
      await migrar();
      const id = randomUUID();
      const [, rows] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`INSERT INTO participantes (id, token, nome, area, identidade)
          SELECT ${id}, ${token}, ${nome}, ${area}, ${identidade(nome, area)}
          WHERE NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm')
          ON CONFLICT DO NOTHING RETURNING id, nome, area, criado_em`,
      ]);
      return rows[0] ? { ...toP(rows[0] as LinhaP), token } : null;
    },
    async participantePorToken(token) {
      await migrar();
      const rows = (await sql`SELECT id, nome, area, criado_em, foto_perfil, foto_perfil_copo_id
        FROM participantes WHERE token = ${token}`) as LinhaP[];
      return rows[0] ? toP(rows[0]) : null;
    },
    async participantePorNomeArea(nome, area) {
      await migrar();
      const alvoNome = chaveNome(nome);
      const alvoArea = chaveArea(area);
      const rows = (await sql`SELECT id, token, nome, area, criado_em FROM participantes ORDER BY criado_em`) as (LinhaP & { token: string })[];
      const match = rows.find((r) => chaveNome(r.nome) === alvoNome && chaveArea(r.area) === alvoArea);
      return match ? { ...toP(match), token: match.token } : null;
    },
    async salvarRecuperacao(id, hash, expiraEm) {
      await migrar();
      const rows = await sql`UPDATE participantes SET recuperacao_hash = ${hash}, recuperacao_expira_em = ${expiraEm}
        WHERE id = ${id} RETURNING id`;
      return rows.length > 0;
    },
    async recuperarCadastro({ id, nome, area }, hash, novoToken) {
      await migrar();
      const [row] = await sql`UPDATE participantes SET token = ${novoToken},
          recuperacao_hash = CASE WHEN token = ${novoToken} THEN recuperacao_hash END,
          recuperacao_expira_em = CASE WHEN token = ${novoToken} THEN recuperacao_expira_em END
        WHERE id = ${id} AND nome = ${nome} AND area = ${area} AND (
          token = ${novoToken} OR (recuperacao_hash = ${hash} AND recuperacao_expira_em > clock_timestamp())
        )
        RETURNING id, nome, area, criado_em, foto_perfil, foto_perfil_copo_id`;
      return row ? toP(row as LinhaP) : null;
    },
    async atualizarPerfil(id, { nome, area, fotoPerfil, fotoPerfilCopoId }) {
      await migrar();
      const chave = identidade(nome, area);
      const trocarFoto = fotoPerfil !== undefined || fotoPerfilCopoId !== undefined;
      // Os cadastros feitos antes do índice ainda podem ter a identidade nula.
      const legados = (await sql`SELECT id, nome, area FROM participantes WHERE identidade IS NULL AND id <> ${id}`) as LinhaP[];
      if (legados.some((p) => identidade(p.nome, p.area) === chave)) return "conflito";
      try {
        const [anteriores, atualizados] = await sql.transaction([
          sql`SELECT foto_perfil FROM participantes WHERE id = ${id} FOR UPDATE`,
          sql`UPDATE participantes SET nome = ${nome}, area = ${area}, identidade = ${chave},
            foto_perfil = CASE WHEN ${trocarFoto} THEN ${fotoPerfil ?? null} ELSE foto_perfil END,
            foto_perfil_copo_id = CASE WHEN ${trocarFoto} THEN ${fotoPerfilCopoId ?? null} ELSE foto_perfil_copo_id END
            WHERE id = ${id} AND (${fotoPerfilCopoId ?? null}::text IS NULL OR EXISTS (
              SELECT 1 FROM copos WHERE id = ${fotoPerfilCopoId ?? null} AND participante_id = ${id}
              AND foto IS NOT NULL AND NOT foto_oculta
            )) RETURNING id, nome, area, criado_em, foto_perfil, foto_perfil_copo_id`,
        ]);
        const atualizado = (atualizados as LinhaP[])[0];
        const anterior = (anteriores as { foto_perfil: string | null }[])[0];
        if (!atualizado) return anterior ? "selfieIndisponivel" : "ausente";
        return { participante: toP(atualizado), fotoAnterior: anterior?.foto_perfil ?? null };
      } catch (erro) {
        if ((erro as { code?: string }).code === "23505") return "conflito";
        if (fotoPerfilCopoId && (erro as { code?: string }).code === "23503") return "selfieIndisponivel";
        throw erro;
      }
    },
    async ultimoCopo(participanteId) {
      await migrar();
      const rows = (await sql`SELECT * FROM copos WHERE participante_id = ${participanteId}
        ORDER BY criado_em DESC LIMIT 1`) as LinhaC[];
      return rows[0] ? toC(rows[0]) : null;
    },
    async listarInscricoesPush() {
      await migrar();
      const linhas = (await sql`SELECT endpoint, participante_id, p256dh, auth FROM inscricoes_push`) as {
        endpoint: string; participante_id: string; p256dh: string; auth: string;
      }[];
      return linhas.map((r) => ({
        endpoint: r.endpoint, participanteId: r.participante_id, keys: { p256dh: r.p256dh, auth: r.auth },
      }));
    },
    async salvarInscricaoPush({ endpoint, participanteId, keys }) {
      await migrar();
      await sql`INSERT INTO inscricoes_push (endpoint, participante_id, p256dh, auth)
        VALUES (${endpoint}, ${participanteId}, ${keys.p256dh}, ${keys.auth})
        ON CONFLICT (endpoint) DO UPDATE
        SET participante_id = EXCLUDED.participante_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`;
    },
    async apagarInscricaoPush(endpoint, participanteId, auth) {
      await migrar();
      await sql`DELETE FROM inscricoes_push WHERE endpoint = ${endpoint} AND participante_id = ${participanteId}
        AND (${auth ?? null}::text IS NULL OR auth = ${auth ?? null})`;
    },
    async registrarPodioPush(somenteInicializar = false) {
      // O placar tem regras próprias (pausa para água, missão, grupo): o pódio vem do mesmo cálculo do painel.
      const depois = podioAtual(await this.listarFeed()).join();
      const [, anteriores] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(1697062191)`,
        sql`SELECT valor FROM ajustes WHERE chave = 'podioPush'`,
        sql`INSERT INTO ajustes (chave, valor) VALUES ('podioPush', ${depois})
          ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor WHERE NOT ${somenteInicializar}::boolean`,
      ]);
      const antes = (anteriores as { valor: string }[])[0]?.valor;
      if (somenteInicializar || antes === undefined || antes === depois) return null;
      const lista = (valor: string) => valor.split(",").filter(Boolean);
      return { antes: lista(antes), depois: lista(depois) };
    },
    async reivindicarLembretePush(slot) {
      await migrar();
      const rows = await sql`INSERT INTO ajustes (chave, valor) VALUES ('lembretePush', ${String(slot)})
        ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor
        WHERE ajustes.valor::bigint < EXCLUDED.valor::bigint
        RETURNING valor`;
      return rows.length > 0;
    },
    async copoPorId(id) {
      await migrar();
      const rows = (await sql`SELECT * FROM copos WHERE id = ${id}`) as LinhaC[];
      return rows[0] ? toC(rows[0]) : null;
    },
    async ocultarFotoCopo(id, ocultar) {
      await migrar();
      const rows = (await sql`UPDATE copos SET foto_oculta = foto IS NOT NULL AND ${ocultar}::boolean
        WHERE id = ${id} RETURNING *`) as LinhaC[];
      return rows[0] ? toC(rows[0]) : null;
    },
    async estadoFoto(chave) {
      await migrar();
      const [linha] = await sql`SELECT CASE
          WHEN EXISTS (SELECT 1 FROM copos WHERE foto = ${chave} AND NOT foto_oculta)
            OR EXISTS (SELECT 1 FROM mensagens_feed WHERE foto = ${chave})
            OR EXISTS (SELECT 1 FROM participantes WHERE foto_perfil = ${chave}) THEN 'visivel'
          WHEN EXISTS (SELECT 1 FROM copos WHERE foto = ${chave}) THEN 'oculta'
          ELSE 'ausente' END AS estado`;
      return linha.estado as EstadoFoto;
    },
    async registrarCopo({ id, participanteId, foto, legenda = null, missao = null }, marcados = []) {
      await migrar();
      // A segunda instrução vê os registros confirmados enquanto a primeira aguardava a trava.
      const [, , inseridos, existentes] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`SELECT id FROM participantes WHERE id = ${participanteId} FOR UPDATE`,
        sql`INSERT INTO copos (id, participante_id, foto, legenda, missao, criado_em)
          SELECT ${id}, p.id, ${foto}, ${legenda}, ${missao}, clock_timestamp()
          FROM participantes p WHERE p.id = ${participanteId}
            AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm') AND NOT EXISTS (
            SELECT 1 FROM copos WHERE participante_id = p.id
              AND criado_em > clock_timestamp() - (${COOLDOWN_SEGUNDOS}::int * interval '1 second')
          )
          ON CONFLICT (id) DO NOTHING RETURNING *`,
        sql`SELECT * FROM copos WHERE id = ${id}`,
        ...marcar("copos", id, participanteId, marcados),
      ]);
      const row = ((inseridos.length ? inseridos : existentes) as LinhaC[])[0];
      return row ? toC(row) : null;
    },
    async editarTipoFoto(id, participanteId, tipo) {
      await migrar();
      // A mesma publicação muda de tabela junto com seus comentários e reações.
      const converter = tipo === "chopp"
        ? sql`WITH transferida AS (
            INSERT INTO copos (id, participante_id, foto, legenda, missao, criado_em)
            SELECT id, participante_id, foto, NULLIF(texto, ''), missao, criado_em
            FROM mensagens_feed
            WHERE id = ${id} AND participante_id = ${participanteId} AND foto IS NOT NULL
              AND copo_id IS NULL AND mensagem_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm')
            ON CONFLICT (id) DO NOTHING RETURNING id
          ), comentarios AS (
            UPDATE mensagens_feed SET copo_id = transferida.id, mensagem_id = NULL
            FROM transferida WHERE mensagem_id = transferida.id
          ), reacoes_movidas AS (
            UPDATE reacoes SET alvo_tipo = 'copo' FROM transferida WHERE alvo_tipo = 'mensagem' AND alvo_id = transferida.id
          )
          DELETE FROM mensagens_feed m USING transferida WHERE m.id = transferida.id RETURNING m.id`
        : sql`WITH transferida AS (
            INSERT INTO mensagens_feed (id, participante_id, foto, texto, tipo_publicacao, missao, criado_em)
            SELECT id, participante_id, foto, COALESCE(legenda, ''), ${tipo}, missao, criado_em
            FROM copos WHERE id = ${id} AND participante_id = ${participanteId} AND foto IS NOT NULL AND NOT foto_oculta
              AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm')
            ON CONFLICT (id) DO NOTHING RETURNING id
          ), comentarios AS (
            UPDATE mensagens_feed SET mensagem_id = transferida.id, copo_id = NULL
            FROM transferida WHERE copo_id = transferida.id
          ), reacoes_movidas AS (
            UPDATE reacoes SET alvo_tipo = 'mensagem' FROM transferida WHERE alvo_tipo = 'copo' AND alvo_id = transferida.id
          )
          DELETE FROM copos c USING transferida WHERE c.id = transferida.id RETURNING c.id`;
      const [, , , , transferidas, resultado, encerrada] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(${TRAVA_FESTA}::bigint)`,
        sql`SELECT id FROM participantes WHERE id = ${participanteId} FOR UPDATE`,
        sql`SELECT id FROM copos WHERE id = ${id} AND participante_id = ${participanteId} FOR UPDATE`,
        sql`SELECT id FROM mensagens_feed WHERE id = ${id} AND participante_id = ${participanteId} FOR UPDATE`,
        converter,
        tipo === "chopp"
          ? sql`SELECT id FROM copos WHERE id = ${id} AND participante_id = ${participanteId} AND foto IS NOT NULL AND NOT foto_oculta`
          : sql`UPDATE mensagens_feed SET tipo_publicacao = ${tipo}
            WHERE id = ${id} AND participante_id = ${participanteId} AND foto IS NOT NULL
              AND copo_id IS NULL AND mensagem_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm') RETURNING id`,
        sql`SELECT chave FROM ajustes WHERE chave = 'encerradaEm'`,
      ]);
      if (encerrada.length) return "encerrada";
      if (transferidas.length) return "mudouChopp";
      return resultado.length ? "atualizada" : "ausente";
    },
    async tudo() {
      await migrar();
      const [p, c] = await sql.transaction([
        sql`SELECT id, nome, area, criado_em, foto_perfil, foto_perfil_copo_id FROM participantes ORDER BY criado_em`,
        sql`SELECT * FROM copos ORDER BY criado_em`,
      ], { isolationLevel: "RepeatableRead", readOnly: true });
      return { participantes: (p as LinhaP[]).map(toP), copos: (c as LinhaC[]).map(toC) };
    },
    async listarFeed() {
      await migrar();
      const [p, c, m, r, g] = await sql.transaction([
        sql`SELECT id, nome, area, criado_em, foto_perfil, foto_perfil_copo_id FROM participantes ORDER BY criado_em`,
        sql`SELECT * FROM copos ORDER BY criado_em`,
        sql`SELECT * FROM mensagens_feed ORDER BY criado_em`,
        sql`SELECT * FROM reacoes ORDER BY criado_em`,
        sql`SELECT * FROM marcacoes ORDER BY criado_em`,
      ], { isolationLevel: "RepeatableRead", readOnly: true });
      return {
        participantes: (p as LinhaP[]).map(toP),
        copos: (c as LinhaC[]).map(toC),
        mensagens: (m as LinhaM[]).map(toM),
        reacoes: (r as LinhaR[]).map(toR),
        marcacoes: (g as LinhaMarcacao[]).map(toMarcacao),
      };
    },
    async criarMensagem({ id, participanteId, texto, copoId = null, mensagemId = null, foto = null, tipoPublicacao = null, missao = null }, marcados = []) {
      await migrar();
      const [, rows] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`INSERT INTO mensagens_feed (id, participante_id, copo_id, mensagem_id, texto, foto, tipo_publicacao, missao)
          SELECT ${id}, ${participanteId}, ${copoId}, ${mensagemId}, ${texto}, ${foto}, ${tipoPublicacao}, ${missao}
          WHERE NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm')
            AND (${mensagemId}::text IS NULL OR EXISTS (SELECT 1 FROM mensagens_feed WHERE id = ${mensagemId}))
          ON CONFLICT (id) DO NOTHING RETURNING *`,
        ...marcar("mensagens_feed", id, participanteId, marcados),
      ]);
      return rows[0] ? toM(rows[0] as LinhaM) : null;
    },
    async responderMarcacao(registroId, participanteId, aceitar) {
      await migrar();
      const [, encerrada, respondidas] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`SELECT chave FROM ajustes WHERE chave = 'encerradaEm'`,
        aceitar
          ? sql`UPDATE marcacoes SET confirmada_em = COALESCE(confirmada_em, clock_timestamp())
              WHERE registro_id = ${registroId} AND participante_id = ${participanteId}
                AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm') RETURNING registro_id`
          : sql`DELETE FROM marcacoes WHERE registro_id = ${registroId} AND participante_id = ${participanteId}
              AND confirmada_em IS NULL AND NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm') RETURNING registro_id`,
      ]);
      if (encerrada.length) return "encerrada";
      if (!respondidas.length) return "ausente";
      return aceitar ? "confirmada" : "recusada";
    },
    async mensagemPorId(id) {
      await migrar();
      const [row] = (await sql`SELECT * FROM mensagens_feed WHERE id = ${id}`) as LinhaM[];
      return row ? toM(row) : null;
    },
    async ultimaMensagem(participanteId) {
      await migrar();
      const rows = (await sql`SELECT * FROM mensagens_feed WHERE participante_id = ${participanteId}
        ORDER BY criado_em DESC LIMIT 1`) as LinhaM[];
      return rows[0] ? toM(rows[0]) : null;
    },
    async alternarReacao(alvoTipo, alvoId, participanteId, emoji) {
      await migrar();
      const [, rows] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`WITH aberta AS (
            SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM ajustes WHERE chave = 'encerradaEm')
              AND CASE WHEN ${alvoTipo} = 'copo' THEN EXISTS (SELECT 1 FROM copos WHERE id = ${alvoId})
                ELSE EXISTS (SELECT 1 FROM mensagens_feed WHERE id = ${alvoId}) END
          ),
          removidas AS (
            DELETE FROM reacoes WHERE alvo_tipo = ${alvoTipo} AND alvo_id = ${alvoId}
              AND participante_id = ${participanteId} AND emoji = ${emoji}
              AND EXISTS (SELECT 1 FROM aberta) RETURNING id
          ), adicionadas AS (
            INSERT INTO reacoes (id, alvo_tipo, alvo_id, participante_id, emoji)
            SELECT ${randomUUID()}, ${alvoTipo}, ${alvoId}, ${participanteId}, ${emoji}
            FROM aberta WHERE NOT EXISTS (SELECT 1 FROM removidas)
            ON CONFLICT (alvo_tipo, alvo_id, participante_id, emoji) DO NOTHING
          )
          SELECT NOT EXISTS (SELECT 1 FROM removidas) AS ativo FROM aberta`,
      ]);
      return (rows as { ativo: boolean }[])[0] ?? null;
    },
    async reacoesDoAlvo(alvoTipo, alvoId) {
      await migrar();
      const rows = (await sql`SELECT * FROM reacoes
        WHERE alvo_tipo = ${alvoTipo} AND alvo_id = ${alvoId}`) as LinhaR[];
      return rows.map(toR);
    },
    async existeAlvo(alvoTipo, alvoId) {
      await migrar();
      const rows =
        alvoTipo === "copo"
          ? ((await sql`SELECT id FROM copos WHERE id = ${alvoId} LIMIT 1`) as { id: string }[])
          : ((await sql`SELECT id FROM mensagens_feed WHERE id = ${alvoId} LIMIT 1`) as { id: string }[]);
      return rows.length > 0;
    },
    async apagarCopo(id) {
      await migrar();
      const [, , rows] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`DELETE FROM reacoes WHERE (alvo_tipo = 'copo' AND alvo_id = ${id})
          OR (alvo_tipo = 'mensagem' AND alvo_id IN (SELECT id FROM mensagens_feed WHERE copo_id = ${id}))`,
        sql`DELETE FROM copos WHERE id = ${id} RETURNING *`,
        sql`DELETE FROM marcacoes WHERE registro_id = ${id}`,
      ]);
      return rows[0] ? toC(rows[0] as LinhaC) : null;
    },
    async apagarMensagem(id) {
      await migrar();
      const [, , removidas] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`DELETE FROM reacoes WHERE alvo_tipo = 'mensagem' AND (alvo_id = ${id} OR alvo_id IN (SELECT id FROM mensagens_feed WHERE mensagem_id = ${id}))`,
        sql`DELETE FROM mensagens_feed WHERE id = ${id} RETURNING *`,
        sql`DELETE FROM marcacoes WHERE registro_id = ${id}`,
      ]);
      return removidas[0] ? toM(removidas[0] as LinhaM) : null;
    },
    async removerFotoCopo(id, participanteId) {
      await migrar();
      const [, , removidas] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock_shared(${TRAVA_FESTA}::bigint)`,
        sql`UPDATE participantes SET foto_perfil_copo_id = NULL WHERE id = ${participanteId} AND foto_perfil_copo_id = ${id}`,
        sql`UPDATE copos c SET foto = NULL, foto_oculta = FALSE
          FROM (SELECT id, foto FROM copos WHERE id = ${id} AND participante_id = ${participanteId} AND foto IS NOT NULL FOR UPDATE) antigo
          WHERE c.id = antigo.id RETURNING antigo.foto`,
      ]);
      return (removidas as { foto: string }[])[0]?.foto ?? null;
    },
    async unificarParticipantes(origem, destino) {
      await migrar();
      const resultado = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(${TRAVA_FESTA}::bigint)`,
        sql`SELECT id FROM participantes WHERE id IN (${origem}, ${destino}) ORDER BY id FOR UPDATE`,
        sql`UPDATE copos SET participante_id = ${destino} WHERE participante_id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino})`,
        sql`UPDATE mensagens_feed SET participante_id = ${destino} WHERE participante_id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino})`,
        sql`DELETE FROM reacoes r USING reacoes d
          WHERE r.participante_id = ${origem} AND d.participante_id = ${destino}
            AND (r.alvo_tipo, r.alvo_id, r.emoji) = (d.alvo_tipo, d.alvo_id, d.emoji)`,
        sql`UPDATE reacoes SET participante_id = ${destino} WHERE participante_id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino})`,
        sql`DELETE FROM marcacoes o USING marcacoes d WHERE o.participante_id = ${origem}
          AND d.participante_id = ${destino} AND d.registro_id = o.registro_id`,
        sql`UPDATE marcacoes SET participante_id = ${destino} WHERE participante_id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino})`,
        sql`UPDATE inscricoes_push SET participante_id = ${destino} WHERE participante_id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino})`,
        sql`UPDATE participantes d
          SET foto_perfil = CASE WHEN d.foto_perfil_copo_id IS NULL THEN COALESCE(d.foto_perfil, o.foto_perfil) ELSE d.foto_perfil END,
              foto_perfil_copo_id = CASE WHEN d.foto_perfil IS NULL AND d.foto_perfil_copo_id IS NULL THEN o.foto_perfil_copo_id ELSE d.foto_perfil_copo_id END
          FROM participantes o WHERE d.id = ${destino} AND o.id = ${origem}`,
        sql`DELETE FROM participantes WHERE id = ${origem}
          AND EXISTS (SELECT 1 FROM participantes WHERE id = ${destino}) RETURNING id`,
      ]);
      return resultado.at(-1)!.length > 0;
    },
    async apagarParticipante(id) {
      await migrar();
      const [, , , registros, publicacoes, perfis] = await sql.transaction([
        sql`SELECT id FROM participantes WHERE id = ${id} FOR UPDATE`,
        sql`DELETE FROM marcacoes WHERE registro_id IN (
          SELECT id FROM copos WHERE participante_id = ${id} UNION ALL SELECT id FROM mensagens_feed WHERE participante_id = ${id}
        )`,
        sql`DELETE FROM reacoes WHERE participante_id = ${id}
          OR (alvo_tipo = 'copo' AND alvo_id IN (
            SELECT id FROM copos WHERE participante_id = ${id}
          ))
          OR (alvo_tipo = 'mensagem' AND alvo_id IN (
            SELECT m.id FROM mensagens_feed m LEFT JOIN copos c ON c.id = m.copo_id
              LEFT JOIN mensagens_feed alvo ON alvo.id = m.mensagem_id
            WHERE m.participante_id = ${id} OR c.participante_id = ${id} OR alvo.participante_id = ${id}
          ))`,
        sql`DELETE FROM copos WHERE participante_id = ${id} RETURNING foto`,
        sql`DELETE FROM mensagens_feed WHERE participante_id = ${id} RETURNING foto`,
        sql`DELETE FROM participantes WHERE id = ${id} RETURNING foto_perfil AS foto`,
      ]);
      if (!perfis.length) return null;
      const fotos = [...registros, ...publicacoes, ...perfis] as { foto: string | null }[];
      return fotos.map((r) => r.foto).filter((f): f is string => !!f);
    },
    async limparDados(manterPerfis) {
      await migrar();
      const [, , , publicacoes, , registros, , perfis = []] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(${TRAVA_FESTA}::bigint)`,
        sql`DELETE FROM reacoes`,
        sql`DELETE FROM marcacoes`,
        sql`DELETE FROM mensagens_feed RETURNING foto`,
        sql`UPDATE participantes p SET foto_perfil = c.foto, foto_perfil_copo_id = NULL
          FROM copos c WHERE ${manterPerfis} AND p.foto_perfil_copo_id = c.id
          AND c.participante_id = p.id AND c.foto IS NOT NULL AND NOT c.foto_oculta`,
        sql`DELETE FROM copos c RETURNING CASE WHEN ${manterPerfis} AND EXISTS (
          SELECT 1 FROM participantes p WHERE p.foto_perfil = c.foto
        ) THEN NULL ELSE c.foto END AS foto`,
        sql`DELETE FROM ajustes WHERE chave IN ('reservaLiberada', 'liderPush', 'podioPush', 'lembretePush', 'encerradaEm', 'missao')`,
        ...(manterPerfis ? [] : [sql`DELETE FROM participantes RETURNING foto_perfil AS foto`]),
      ]);
      const rows = [...registros, ...publicacoes, ...perfis] as { foto: string | null }[];
      return rows.map((r) => r.foto).filter((f): f is string => !!f);
    },
    async encerrarFesta() {
      await migrar();
      const [, novos, atuais] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(${TRAVA_FESTA}::bigint)`,
        sql`INSERT INTO ajustes (chave, valor) VALUES ('encerradaEm', clock_timestamp()::text)
          ON CONFLICT (chave) DO NOTHING RETURNING valor`,
        sql`SELECT valor FROM ajustes WHERE chave = 'encerradaEm'`,
      ]);
      return { encerradaEm: iso((atuais as { valor: string }[])[0].valor), novo: novos.length > 0 };
    },
    async ajustes() {
      await migrar();
      const rows = (await sql`SELECT chave, valor FROM ajustes`) as { chave: string; valor: string }[];
      const a: Ajustes = { ...DEFAULTS };
      for (const r of rows) {
        if (r.chave === "encerradaEm") a.encerradaEm = iso(r.valor);
        if (r.chave === "metaBrindes") a.metaBrindes = Number(r.valor);
        if (r.chave === "inicioContagem" || r.chave === "fimContagem") a[r.chave] = r.valor;
        if (r.chave === "missao") a.missao = lerMissao(r.valor);
        if (r.chave === "equipesExtras") a.equipesExtras = lerLista(r.valor);
        if (r.chave === "generos") a.generos = lerGeneros(r.valor);
      }
      return a;
    },
    async salvarAjustes(novos) {
      await migrar();
      await sql.transaction([
        ...Object.entries(novos).map(([chave, valor]) => sql`
          INSERT INTO ajustes (chave, valor) VALUES (${chave}, ${typeof valor === "object" ? JSON.stringify(valor) : String(valor)})
          ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`),
      ]);
      return this.ajustes();
    },
  };
}

// ---------------------------------------------------------------- Arquivo local

type Arquivo = {
  participantes: (ParticipanteComToken & { recuperacao?: { hash: string; expiraEm: string } })[];
  copos: Copo[];
  mensagens: MensagemFeed[];
  reacoes: Reacao[];
  marcacoes: Marcacao[];
  ajustes: Partial<Ajustes>;
  inscricoesPush: InscricaoPush[];
  podioPush?: string[];
  lembretePush?: number;
};

function bancoLocal(): Banco {
  const dir = process.env.CHOPP_DATA_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.CHOPP_DATA_DIR)
    : path.join(process.cwd(), ".data");
  const arquivo = path.join(dir, "db.json");
  let fila: Promise<unknown> = Promise.resolve();

  async function ler(): Promise<Arquivo> {
    try {
      const bruto = JSON.parse(await fs.readFile(arquivo, "utf8")) as Partial<Arquivo>;
      return {
        participantes: Array.isArray(bruto.participantes) ? bruto.participantes : [],
        copos: Array.isArray(bruto.copos) ? bruto.copos : [],
        mensagens: Array.isArray(bruto.mensagens) ? bruto.mensagens : [],
        reacoes: Array.isArray(bruto.reacoes) ? bruto.reacoes : [],
        marcacoes: Array.isArray(bruto.marcacoes) ? bruto.marcacoes : [],
        ajustes: bruto.ajustes ?? {},
        inscricoesPush: bruto.inscricoesPush ?? [],
        podioPush: bruto.podioPush,
        lembretePush: bruto.lembretePush,
      };
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
      return { participantes: [], copos: [], mensagens: [], reacoes: [], marcacoes: [], ajustes: {}, inscricoesPush: [] };
    }
  }
  // Serializa as escritas para não perder registros simultâneos.
  function alterar<T>(fn: (d: Arquivo) => T): Promise<T> {
    const p = fila.then(async () => {
      const d = await ler();
      const r = fn(d);
      await fs.mkdir(dir, { recursive: true });
      const temporario = `${arquivo}.${randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporario, JSON.stringify(d, null, 2));
        for (let tentativa = 0; ; tentativa++) {
          try {
            await fs.rename(temporario, arquivo);
            break;
          } catch (erro) {
            const codigo = (erro as NodeJS.ErrnoException).code;
            if (process.platform !== "win32" || tentativa === 3 || (codigo !== "EPERM" && codigo !== "EBUSY")) throw erro;
            // Leituras e verificações do Windows podem bloquear brevemente a troca do arquivo.
            await esperar(25 * 2 ** tentativa);
          }
        }
      } finally {
        await fs.rm(temporario, { force: true }).catch(() => {});
      }
      return r;
    });
    fila = p.catch(() => {});
    return p;
  }
  function marcar(d: Arquivo, registroId: string, autor: string, marcados: string[]) {
    for (const participanteId of new Set(marcados)) {
      if (participanteId === autor || !d.participantes.some((p) => p.id === participanteId)) continue;
      d.marcacoes.push({ registroId, participanteId, criadoEm: new Date().toISOString(), confirmadaEm: null });
    }
  }
  const semToken = ({ id, nome, area, criadoEm, fotoPerfil, fotoPerfilCopoId }: ParticipanteComToken): Participante => ({
    id, nome, area, criadoEm, fotoPerfil: fotoPerfil ?? null, fotoPerfilCopoId: fotoPerfilCopoId ?? null,
  });

  return {
    criarParticipante: (nome, area, token = novoToken()) =>
      alterar((d) => {
        if (d.ajustes.encerradaEm) return null;
        const chave = identidade(nome, area);
        if (d.participantes.some((p) => p.token === token || identidade(p.nome, p.area) === chave)) return null;
        const p = { id: randomUUID(), token, nome, area, criadoEm: new Date().toISOString() };
        d.participantes.push(p);
        return p;
      }),
    async participantePorToken(token) {
      const p = (await ler()).participantes.find((x) => x.token === token);
      return p ? semToken(p) : null;
    },
    async participantePorNomeArea(nome, area) {
      const alvoNome = chaveNome(nome);
      const alvoArea = chaveArea(area);
      return (
        (await ler()).participantes.find(
          (p) => chaveNome(p.nome) === alvoNome && chaveArea(p.area) === alvoArea,
        ) ?? null
      );
    },
    salvarRecuperacao: (id, hash, expiraEm) => alterar((d) => {
      const perfil = d.participantes.find((p) => p.id === id);
      if (!perfil) return false;
      perfil.recuperacao = { hash, expiraEm };
      return true;
    }),
    recuperarCadastro: ({ id, nome, area }, hash, novoToken) => alterar((d) => {
      const perfil = d.participantes.find((p) => p.id === id && p.nome === nome && p.area === area);
      if (!perfil) return null;
      if (perfil.token === novoToken) return semToken(perfil);
      if (!perfil.recuperacao || perfil.recuperacao.hash !== hash || !(Date.parse(perfil.recuperacao.expiraEm) > Date.now())) return null;
      perfil.token = novoToken;
      delete perfil.recuperacao;
      return semToken(perfil);
    }),
    atualizarPerfil: (id, { nome, area, fotoPerfil, fotoPerfilCopoId }) =>
      alterar((d): ResultadoEdicao => {
        const participante = d.participantes.find((p) => p.id === id);
        if (!participante) return "ausente";
        const chave = identidade(nome, area);
        if (d.participantes.some((p) => p.id !== id && identidade(p.nome, p.area) === chave)) return "conflito";
        if (fotoPerfilCopoId && !d.copos.some((c) => c.id === fotoPerfilCopoId && c.participanteId === id && c.foto && !c.fotoOculta)) {
          return "selfieIndisponivel";
        }
        const fotoAnterior = participante.fotoPerfil ?? null;
        participante.nome = nome;
        participante.area = area;
        if (fotoPerfil !== undefined || fotoPerfilCopoId !== undefined) {
          participante.fotoPerfil = fotoPerfil ?? null;
          participante.fotoPerfilCopoId = fotoPerfilCopoId ?? null;
        }
        return { participante: semToken(participante), fotoAnterior };
      }),
    async ultimoCopo(participanteId) {
      const meus = (await ler()).copos.filter((c) => c.participanteId === participanteId);
      return meus.at(-1) ?? null;
    },
    async listarInscricoesPush() {
      return (await ler()).inscricoesPush;
    },
    salvarInscricaoPush: (inscricao) => alterar((d) => {
      d.inscricoesPush = d.inscricoesPush.filter((i) => i.endpoint !== inscricao.endpoint);
      d.inscricoesPush.push(inscricao);
    }),
    apagarInscricaoPush: (endpoint, participanteId, auth) => alterar((d) => {
      d.inscricoesPush = d.inscricoesPush.filter((i) =>
        !(i.endpoint === endpoint && i.participanteId === participanteId && (auth === undefined || i.keys.auth === auth)));
    }),
    registrarPodioPush: (somenteInicializar = false) => alterar((d) => {
      if (somenteInicializar && d.podioPush !== undefined) return null;
      const depois = podioAtual(d);
      const antes = d.podioPush;
      d.podioPush = depois;
      if (somenteInicializar || antes === undefined || antes.join() === depois.join()) return null;
      return { antes, depois };
    }),
    reivindicarLembretePush: (slot) => alterar((d) => {
      if ((d.lembretePush ?? 0) >= slot) return false;
      d.lembretePush = slot;
      return true;
    }),
    async copoPorId(id) {
      return (await ler()).copos.find((c) => c.id === id) ?? null;
    },
    ocultarFotoCopo: (id, ocultar) =>
      alterar((d) => {
        const copo = d.copos.find((c) => c.id === id);
        if (!copo) return null;
        if (copo.foto) copo.fotoOculta = ocultar;
        return copo;
      }),
    async estadoFoto(chave) {
      const d = await ler();
      const copos = d.copos.filter((c) => c.foto === chave);
      if (copos.some((c) => !c.fotoOculta) || d.mensagens.some((m) => m.foto === chave) ||
        d.participantes.some((p) => p.fotoPerfil === chave)) return "visivel";
      return copos.length ? "oculta" : "ausente";
    },
    registrarCopo: (dados, marcados = []) =>
      alterar((d) => {
        const existente = d.copos.find((c) => c.id === dados.id);
        if (existente) return existente;
        if (d.ajustes.encerradaEm) return null;
        if (!d.participantes.some((p) => p.id === dados.participanteId)) return null;
        const ultimo = d.copos.findLast((c) => c.participanteId === dados.participanteId);
        const agora = Date.now();
        if (ultimo && agora - Date.parse(ultimo.criadoEm) < COOLDOWN_SEGUNDOS * 1000) return null;
        const c: Copo = { ...dados, criadoEm: new Date(agora).toISOString() };
        d.copos.push(c);
        marcar(d, c.id, c.participanteId, marcados);
        return c;
      }),
    editarTipoFoto: (id, participanteId, tipo) =>
      alterar((d) => {
        if (d.ajustes.encerradaEm) return "encerrada";
        const copo = d.copos.find((c) => c.id === id && c.participanteId === participanteId && c.foto && !c.fotoOculta);
        const mensagem = d.mensagens.find((m) => m.id === id && m.participanteId === participanteId && m.foto && !m.copoId && !m.mensagemId);
        if (!copo && !mensagem) return "ausente";
        if (tipo === "chopp" && copo) return "atualizada";
        if (tipo !== "chopp" && mensagem) {
          mensagem.tipoPublicacao = tipo;
          return "atualizada";
        }
        if (tipo === "chopp" && mensagem) {
          d.copos.push({
            id, participanteId, foto: mensagem.foto ?? null, legenda: mensagem.texto || null,
            criadoEm: mensagem.criadoEm, missao: mensagem.missao ?? null,
          });
          d.copos.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
          d.mensagens = d.mensagens.filter((m) => m !== mensagem);
        } else if (tipo !== "chopp" && copo) {
          d.mensagens.push({
            id, participanteId, foto: copo.foto, texto: copo.legenda ?? "", tipoPublicacao: tipo,
            criadoEm: copo.criadoEm, missao: copo.missao ?? null,
          });
          d.mensagens.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
          d.copos = d.copos.filter((c) => c !== copo);
          const perfil = d.participantes.find((p) => p.id === participanteId);
          if (perfil?.fotoPerfilCopoId === id) perfil.fotoPerfilCopoId = null;
        }
        for (const comentario of d.mensagens) {
          if (tipo === "chopp" && comentario.mensagemId === id) {
            comentario.copoId = id;
            comentario.mensagemId = null;
          } else if (tipo !== "chopp" && comentario.copoId === id) {
            comentario.mensagemId = id;
            comentario.copoId = null;
          }
        }
        for (const reacao of d.reacoes) {
          if (reacao.alvoId === id) reacao.alvoTipo = tipo === "chopp" ? "copo" : "mensagem";
        }
        return "mudouChopp";
      }),
    async tudo() {
      const d = await ler();
      return { participantes: d.participantes.map(semToken), copos: d.copos };
    },
    async listarFeed() {
      const d = await ler();
      return {
        participantes: d.participantes.map(semToken),
        copos: d.copos,
        mensagens: d.mensagens,
        reacoes: d.reacoes,
        marcacoes: d.marcacoes,
      };
    },
    criarMensagem: (mensagem, marcados = []) =>
      alterar((d) => {
        if (d.ajustes.encerradaEm || d.mensagens.some((m) => m.id === mensagem.id)) return null;
        if (mensagem.mensagemId && !d.mensagens.some((m) => m.id === mensagem.mensagemId)) return null;
        const m: MensagemFeed = {
          ...mensagem,
          criadoEm: new Date().toISOString(),
        };
        d.mensagens.push(m);
        marcar(d, m.id, m.participanteId, marcados);
        return m;
      }),
    responderMarcacao: (registroId, participanteId, aceitar) =>
      alterar((d): RespostaMarcacao => {
        if (d.ajustes.encerradaEm) return "encerrada";
        const marcacao = d.marcacoes.find((m) => m.registroId === registroId && m.participanteId === participanteId);
        if (!marcacao || (!aceitar && marcacao.confirmadaEm)) return "ausente";
        if (aceitar) {
          marcacao.confirmadaEm ??= new Date().toISOString();
          return "confirmada";
        }
        d.marcacoes = d.marcacoes.filter((m) => m !== marcacao);
        return "recusada";
      }),
    async mensagemPorId(id) {
      return (await ler()).mensagens.find((m) => m.id === id) ?? null;
    },
    async ultimaMensagem(participanteId) {
      const minhas = (await ler()).mensagens.filter((m) => m.participanteId === participanteId);
      return minhas.at(-1) ?? null;
    },
    alternarReacao: (alvoTipo, alvoId, participanteId, emoji) =>
      alterar((d) => {
        if (d.ajustes.encerradaEm) return null;
        const alvos = alvoTipo === "copo" ? d.copos : d.mensagens;
        if (!alvos.some((alvo) => alvo.id === alvoId)) return null;
        const idx = d.reacoes.findIndex(
          (r) =>
            r.alvoTipo === alvoTipo &&
            r.alvoId === alvoId &&
            r.participanteId === participanteId &&
            r.emoji === emoji,
        );
        if (idx >= 0) {
          d.reacoes.splice(idx, 1);
          return { ativo: false };
        }
        d.reacoes.push({
          id: randomUUID(),
          alvoTipo,
          alvoId,
          participanteId,
          emoji,
          criadoEm: new Date().toISOString(),
        });
        return { ativo: true };
      }),
    async reacoesDoAlvo(alvoTipo, alvoId) {
      return (await ler()).reacoes.filter((r) => r.alvoTipo === alvoTipo && r.alvoId === alvoId);
    },
    async existeAlvo(alvoTipo, alvoId) {
      const d = await ler();
      return alvoTipo === "copo"
        ? d.copos.some((c) => c.id === alvoId)
        : d.mensagens.some((m) => m.id === alvoId);
    },
    apagarCopo: (id) =>
      alterar((d) => {
        const i = d.copos.findIndex((c) => c.id === id);
        if (i < 0) return null;
        const [removido] = d.copos.splice(i, 1);
        const perfil = d.participantes.find((p) => p.id === removido.participanteId);
        if (perfil?.fotoPerfilCopoId === id) perfil.fotoPerfilCopoId = null;
        const comentariosIds = new Set(d.mensagens.filter((m) => m.copoId === id).map((m) => m.id));
        d.mensagens = d.mensagens.filter((m) => m.copoId !== id);
        d.marcacoes = d.marcacoes.filter((m) => m.registroId !== id);
        d.reacoes = d.reacoes.filter(
          (r) =>
            !(r.alvoTipo === "copo" && r.alvoId === id) &&
            !(r.alvoTipo === "mensagem" && comentariosIds.has(r.alvoId)),
        );
        return removido;
      }),
    apagarMensagem: (id) =>
      alterar((d) => {
        const indice = d.mensagens.findIndex((m) => m.id === id);
        if (indice < 0) return null;
        const [mensagem] = d.mensagens.splice(indice, 1);
        const removidas = new Set([id, ...d.mensagens.filter((m) => m.mensagemId === id).map((m) => m.id)]);
        d.mensagens = d.mensagens.filter((m) => !removidas.has(m.id));
        d.marcacoes = d.marcacoes.filter((m) => m.registroId !== id);
        d.reacoes = d.reacoes.filter((r) => r.alvoTipo !== "mensagem" || !removidas.has(r.alvoId));
        return mensagem;
      }),
    removerFotoCopo: (id, participanteId) =>
      alterar((d) => {
        const copo = d.copos.find((c) => c.id === id && c.participanteId === participanteId && c.foto);
        if (!copo?.foto) return null;
        const chave = copo.foto;
        copo.foto = null;
        copo.fotoOculta = false;
        const perfil = d.participantes.find((p) => p.id === participanteId);
        if (perfil?.fotoPerfilCopoId === id) perfil.fotoPerfilCopoId = null;
        return chave;
      }),
    unificarParticipantes: (origem, destino) => alterar((d) => {
      const anterior = d.participantes.find((p) => p.id === origem);
      const mantido = d.participantes.find((p) => p.id === destino);
      if (!anterior || !mantido) return false;
      if (!mantido.fotoPerfil && !mantido.fotoPerfilCopoId) {
        mantido.fotoPerfil = anterior.fotoPerfil;
        mantido.fotoPerfilCopoId = anterior.fotoPerfilCopoId;
      }
      for (const copo of d.copos) {
        if (copo.participanteId === origem) copo.participanteId = destino;
      }
      for (const mensagem of d.mensagens) {
        if (mensagem.participanteId === origem) mensagem.participanteId = destino;
      }
      const chaveReacao = (r: Reacao) => JSON.stringify([r.alvoTipo, r.alvoId, r.emoji]);
      const reacoesDoDestino = new Set(d.reacoes.filter((r) => r.participanteId === destino).map(chaveReacao));
      d.reacoes = d.reacoes.filter((r) => r.participanteId !== origem || !reacoesDoDestino.has(chaveReacao(r)));
      for (const reacao of d.reacoes) {
        if (reacao.participanteId === origem) reacao.participanteId = destino;
      }
      const marcadosDoDestino = new Set(d.marcacoes.filter((m) => m.participanteId === destino).map((m) => m.registroId));
      d.marcacoes = d.marcacoes.filter((m) => m.participanteId !== origem || !marcadosDoDestino.has(m.registroId));
      for (const marcacao of d.marcacoes) {
        if (marcacao.participanteId === origem) marcacao.participanteId = destino;
      }
      for (const inscricao of d.inscricoesPush) {
        if (inscricao.participanteId === origem) inscricao.participanteId = destino;
      }
      d.participantes = d.participantes.filter((p) => p.id !== origem);
      return true;
    }),
    apagarParticipante: (id) =>
      alterar((d) => {
        const perfil = d.participantes.find((p) => p.id === id);
        if (!perfil) return null;
        const copos = d.copos.filter((c) => c.participanteId === id);
        const coposIds = new Set(copos.map((c) => c.id));
        const proprias = new Set(d.mensagens.filter((m) => m.participanteId === id).map((m) => m.id));
        const mensagens = d.mensagens.filter((m) => proprias.has(m.id) || (m.copoId && coposIds.has(m.copoId)) ||
          (m.mensagemId && proprias.has(m.mensagemId)));
        const mensagensIds = new Set(mensagens.map((m) => m.id));
        d.participantes = d.participantes.filter((p) => p.id !== id);
        d.copos = d.copos.filter((c) => !coposIds.has(c.id));
        d.mensagens = d.mensagens.filter((m) => !mensagensIds.has(m.id));
        d.reacoes = d.reacoes.filter((r) => r.participanteId !== id &&
          !(r.alvoTipo === "copo" ? coposIds : mensagensIds).has(r.alvoId));
        d.marcacoes = d.marcacoes.filter((m) => m.participanteId !== id && !coposIds.has(m.registroId) && !mensagensIds.has(m.registroId));
        d.inscricoesPush = d.inscricoesPush.filter((i) => i.participanteId !== id);
        return [perfil.fotoPerfil, ...copos.map((c) => c.foto), ...mensagens.map((m) => m.foto)].filter((f): f is string => !!f);
      }),
    limparDados: (manterPerfis) =>
      alterar((d) => {
        const fotos = [...d.copos.map((c) => c.foto), ...d.mensagens.map((m) => m.foto)];
        const preservadas = new Set<string>();
        if (!manterPerfis) {
          fotos.push(...d.participantes.map((p) => p.fotoPerfil ?? null));
          d.participantes = [];
          d.inscricoesPush = [];
        } else {
          const copoPorId = new Map(d.copos.map((c) => [c.id, c]));
          for (const perfil of d.participantes) {
            const copo = perfil.fotoPerfilCopoId ? copoPorId.get(perfil.fotoPerfilCopoId) : undefined;
            if (copo?.foto && copo.participanteId === perfil.id && !copo.fotoOculta) perfil.fotoPerfil = copo.foto;
            if (perfil.fotoPerfil) preservadas.add(perfil.fotoPerfil);
            perfil.fotoPerfilCopoId = null;
          }
        }
        d.copos = [];
        d.mensagens = [];
        d.reacoes = [];
        d.marcacoes = [];
        delete d.podioPush;
        delete d.lembretePush;
        delete d.ajustes.encerradaEm;
        delete d.ajustes.missao;
        return fotos.filter((f): f is string => !!f && !preservadas.has(f));
      }),
    encerrarFesta: () =>
      alterar((d) => {
        if (d.ajustes.encerradaEm) return { encerradaEm: d.ajustes.encerradaEm, novo: false };
        const encerradaEm = new Date().toISOString();
        d.ajustes.encerradaEm = encerradaEm;
        return { encerradaEm, novo: true };
      }),
    async ajustes() {
      return { ...DEFAULTS, ...(await ler()).ajustes };
    },
    salvarAjustes: (novos) =>
      alterar((d) => {
        d.ajustes = { ...d.ajustes, ...novos };
        return { ...DEFAULTS, ...d.ajustes };
      }),
  };
}

// ----------------------------------------------------------------

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

/**
 * Leituras pesadas (feed completo e ajustes) ficam memorizadas por um instante em cada
 * instância. Dezenas de celulares atualizam o painel e o feed a cada poucos segundos: as
 * requisições simultâneas passam a compartilhar a mesma consulta. Qualquer escrita nesta
 * instância descarta a memória, então quem acabou de registrar vê o próprio registro.
 * 5 s (os celulares atualizam a cada 8 s) mantém a transferência do banco bem abaixo da
 * cota mensal do Neon gratuito (5 GB): cada leitura do feed traz todos os registros da festa.
 */
const MEMORIA_MS = 5000;
const LEITURAS_MEMORIZADAS = new Set(["listarFeed", "ajustes", "tudo"]);
const SOMENTE_LEITURA = new Set([
  "participantePorToken", "participantePorNomeArea", "listarInscricoesPush", "ultimoCopo", "copoPorId",
  "estadoFoto", "mensagemPorId", "ultimaMensagem", "reacoesDoAlvo", "existeAlvo",
]);
function comMemoria(banco: Banco): Banco {
  const memoria = new Map<string, { ate: number; valor: Promise<unknown> }>();
  return new Proxy(banco, {
    get(alvo, nome, receptor) {
      const original = Reflect.get(alvo, nome, receptor);
      if (typeof nome !== "string" || typeof original !== "function") return original;
      if (LEITURAS_MEMORIZADAS.has(nome)) {
        return () => {
          const atual = memoria.get(nome);
          if (atual && atual.ate > Date.now()) return atual.valor;
          const valor = (original as () => Promise<unknown>).call(alvo);
          memoria.set(nome, { ate: Date.now() + MEMORIA_MS, valor });
          valor.catch(() => memoria.delete(nome));
          return valor;
        };
      }
      if (SOMENTE_LEITURA.has(nome)) return original.bind(alvo);
      return async (...args: unknown[]) => {
        memoria.clear();
        try {
          return await original.apply(alvo, args);
        } finally {
          memoria.clear();
        }
      };
    },
  });
}

export const db: Banco = comMemoria(url ? bancoPostgres(url) : bancoLocal());
export const usandoPostgres = !!url;
/** Na Vercel o disco é somente leitura: sem Postgres, nada consegue ser gravado. */
export const bancoConfigurado = usandoPostgres || !process.env.VERCEL;
