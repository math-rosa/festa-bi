import { TEMA } from "@/lib/tema";
import type { Genero } from "./genero";

export type Participante = {
  id: string;
  nome: string;
  area: string;
  fotoPerfil?: string | null;
  fotoPerfilCopoId?: string | null;
  criadoEm: string; // ISO
};

export type ParticipanteComToken = Participante & { token: string };

export type SelfiePerfil = {
  copoId: string;
  foto: string;
  criadoEm: string;
};

export type InscricaoPush = {
  participanteId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type Copo = {
  id: string;
  participanteId: string;
  foto: string | null; // chave da foto (servida por /api/fotos/<chave>)
  fotoOculta?: boolean;
  legenda?: string | null;
  /** Início da missão relâmpago cumprida com este registro. */
  missao?: string | null;
  criadoEm: string; // ISO
};

/** Pessoa marcada num brinde em grupo. Só pontua depois de confirmar no próprio celular. */
export type Marcacao = {
  registroId: string;
  participanteId: string;
  criadoEm: string; // ISO
  confirmadaEm: string | null;
};

/** Tudo o que o placar e o feed usam, lido de uma vez do banco. */
export type DadosFesta = {
  participantes: Participante[];
  copos: Copo[];
  mensagens: MensagemFeed[];
  reacoes: Reacao[];
  marcacoes: Marcacao[];
};

export type Ajustes = {
  metaBrindes: number;
  /** Início e fim da festa (ISO). */
  inicioContagem: string;
  fimContagem: string;
  encerradaEm?: string;
  /** Missão relâmpago lançada pela organização (some sozinha depois de `fim`). */
  missao?: Missao | null;
  /** Equipes criadas pela organização no /admin (além das fixas). */
  equipesExtras?: string[];
  /** Gênero confirmado pela organização, por ID do perfil (sem registro: palpite pelo nome). */
  generos?: Record<string, Genero>;
};

export type Missao = { texto: string; inicio: string; fim: string };

export type TipoReacao = "saude" | "gelada" | "fogo" | "coroa" | "risada" | "sino" | "amei" | "foto-capa";

export type AlvoReacao = "copo" | "mensagem";

export type Reacao = {
  id: string;
  alvoTipo: AlvoReacao;
  alvoId: string;
  participanteId: string;
  emoji: TipoReacao;
  criadoEm: string; // ISO
};

export const TIPOS_PUBLICACAO = { foto: "Só foto", agua: "Água", drink: "Drink" } as const;
export type TipoPublicacao = keyof typeof TIPOS_PUBLICACAO;
export const TIPOS_REGISTRO = { chopp: TEMA.principal, agua: TIPOS_PUBLICACAO.agua, drink: TIPOS_PUBLICACAO.drink, foto: TIPOS_PUBLICACAO.foto } as const;
export type TipoRegistro = keyof typeof TIPOS_REGISTRO;
/** Sem repetir "Drink" quando ele já é o item principal do tema. */
export const TIPOS_ESCOLHA = (Object.keys(TIPOS_REGISTRO) as TipoRegistro[])
  .filter((tipo) => tipo !== "drink" || TIPOS_REGISTRO.drink !== TIPOS_REGISTRO.chopp);

export type FotoPublicada = { id: string; foto: string; criadoEm: string; tipo: TipoRegistro };

export type MensagemFeed = {
  id: string;
  participanteId: string;
  texto: string;
  copoId?: string | null;
  /** Comentário em um recado ou publicação do feed (o id da mensagem comentada). */
  mensagemId?: string | null;
  foto?: string | null;
  tipoPublicacao?: TipoPublicacao | null;
  /** Início da missão relâmpago cumprida, ou "galera" na foto da meta da festa. */
  missao?: string | null;
  criadoEm: string; // ISO
};
