/**
 * Mural de fotos do telão: uma foto grande + várias pequenas. A cada passo uma foto
 * pequena é trocada por outra que não está na tela; a cada 3 passos a foto grande muda.
 * Foto que acabou de chegar no feed vai direto para o destaque.
 */
export type EstadoMural = {
  principal: string | null;
  quadros: string[];
  passo: number;
  cursor: number;
  /** Fotos que já apareceram no mural (para saber quais são novas). */
  vistas: string[];
  /** Foto nova que está no destaque agora (mostra o selo "Nova foto!"). */
  nova: string | null;
};

export const MURAL_VAZIO: EstadoMural = { principal: null, quadros: [], passo: 0, cursor: 0, vistas: [], nova: null };

/** Quantas fotos pequenas cabem (o resto do feed entra em rodízio). */
export const quadrosPara = (total: number) => Math.max(0, Math.min(6, total - 1));

/** O que está na tela, descartando fotos que saíram do feed e completando os espaços vazios. */
export function resolverMural(estado: EstadoMural, ids: string[]) {
  const existe = new Set(ids);
  const qtd = quadrosPara(ids.length);
  let principal = estado.principal && existe.has(estado.principal) ? estado.principal : null;
  const quadros = estado.quadros.filter((id) => existe.has(id) && id !== principal).slice(0, qtd);
  for (const id of ids) {
    if (!principal) {
      if (!quadros.includes(id)) principal = id;
    } else if (quadros.length < qtd && id !== principal && !quadros.includes(id)) {
      quadros.push(id);
    }
  }
  return { principal, quadros };
}

export function avancarMural(estado: EstadoMural, ids: string[]): EstadoMural {
  const atual = resolverMural(estado, ids);
  if (!atual.principal) return estado;
  const passo = estado.passo + 1;
  const naTela = new Set([atual.principal, ...atual.quadros]);
  // No primeiro passo, tudo que já estava no feed conta como visto: só o que chegar depois é "novo".
  const vistas = estado.vistas.length ? estado.vistas : [...ids];
  const qtd = quadrosPara(ids.length);

  // Foto que acabou de chegar: vai para o destaque e a antiga desce para o primeiro quadro.
  const nova = ids.find((id) => !vistas.includes(id) && !naTela.has(id));
  if (nova) {
    return {
      principal: nova,
      quadros: [atual.principal, ...atual.quadros].slice(0, qtd),
      passo, cursor: estado.cursor, vistas: [...vistas, nova], nova,
    };
  }

  // Próxima foto fora da tela, em rodízio pelo feed.
  let proxima: string | null = null;
  let cursor = estado.cursor;
  for (let i = 0; i < ids.length; i++) {
    const indice = (estado.cursor + i) % ids.length;
    if (!naTela.has(ids[indice])) {
      proxima = ids[indice];
      cursor = indice + 1;
      break;
    }
  }

  let { principal, quadros } = atual;
  quadros = [...quadros];
  if (passo % 3 === 0) {
    if (proxima) {
      principal = proxima;
    } else if (quadros.length) {
      // Todas as fotos já estão na tela: troca o destaque com um dos quadros.
      const vaga = Math.floor(passo / 3) % quadros.length;
      [principal, quadros[vaga]] = [quadros[vaga], principal];
    }
  } else if (proxima && quadros.length) {
    quadros[passo % quadros.length] = proxima;
  }
  return { principal, quadros, passo, cursor, vistas, nova: null };
}
