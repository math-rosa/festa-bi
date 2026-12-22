/**
 * Temas do app. Escolha com NEXT_PUBLIC_TEMA (definido no build):
 * - "chopp"  (padrão): festa com barril de chopp.
 * - "drinks": bar com bebidas alcoólicas em geral (doses, drinks, vinho...).
 * - "festa":  comemorações em geral (aniversário, formatura, confraternização).
 *
 * O tema muda apenas textos, cores e ícones. Os dados continuam iguais: o tipo de registro
 * interno "chopp" representa o item principal que desconta do estoque em qualquer tema.
 */

export type IdTema = "chopp" | "drinks" | "festa";

export type Tema = {
  id: IdTema;
  /** Nome curto do app (aparece no topo, no ícone instalado e nas notificações). */
  nomeApp: string;
  /** Descrição usada no título e no compartilhamento. */
  descricao: string;
  /** Rótulo do item principal (botão e listas). */
  principal: string;
  /** Item principal em minúsculas, sem artigo ("registro de ___"). */
  principalMin: string;
  /** Item principal com artigo ("intercalou ___ com água"). */
  principalComArtigo: string;
  /** Unidade contada no resumo pessoal. */
  unidade: { um: string; varios: string };
  /** O que acaba quando o estoque termina, com preposição ("metade ___ já foi"). */
  doEstoque: string;
  estoque: string;
  restante: string;
  previsao: string;
  acabou: string;
  acabaAs: string;
  duraAteOFim: string;
  bomRitmo: string;
  /** "Ninguém registrou ___ ainda." */
  registros: string;
  /** Emojis do telão: um copo, o brinde e o estoque. */
  emoji: { copo: string; brinde: string; estoque: string };
  /** Cores em hex para imagens geradas e metadados, que não leem as variáveis do CSS. */
  cores: { fundo: string; brilho: string; areia: string; borda: string; primaria: string };
};

export const TEMAS: Record<IdTema, Tema> = {
  chopp: {
    id: "chopp",
    nomeApp: "CHOPP BI",
    descricao: "O placar ao vivo do chopp da festa",
    principal: "Chopp",
    principalMin: "chopp",
    principalComArtigo: "o chopp",
    unidade: { um: "copo de chopp", varios: "copos de chopp" },
    doEstoque: "do barril",
    estoque: "Estoque de chopp",
    restante: "Chopp restante",
    previsao: "Previsão do barril",
    acabou: "O barril secou!",
    acabaAs: "Nesse ritmo, o chopp acaba às",
    duraAteOFim: "Nesse ritmo, o chopp dura até o fim da festa",
    bomRitmo: "Bom ritmo, tem chopp para todo mundo",
    registros: "chopp ou drink",
    emoji: { copo: "🍺", brinde: "🍻", estoque: "🛢️" },
    cores: { fundo: "#fffbf2", brilho: "#fde7b0", areia: "#fff3d9", borda: "#eedfc0", primaria: "#b9520b" },
  },
  drinks: {
    id: "drinks",
    nomeApp: "DRINK BI",
    descricao: "O placar ao vivo do bar da festa",
    principal: "Dose",
    principalMin: "dose",
    principalComArtigo: "as doses",
    unidade: { um: "dose", varios: "doses" },
    doEstoque: "do bar",
    estoque: "Estoque do bar",
    restante: "Bar restante",
    previsao: "Previsão do bar",
    acabou: "O bar secou!",
    acabaAs: "Nesse ritmo, o bar fecha às",
    duraAteOFim: "Nesse ritmo, o bar aguenta até o fim da festa",
    bomRitmo: "Bom ritmo, tem dose para todo mundo",
    registros: "dose ou drink",
    emoji: { copo: "🍸", brinde: "🥂", estoque: "🍾" },
    cores: { fundo: "#fff7f9", brilho: "#fbc6d8", areia: "#fde8ef", borda: "#f1d2de", primaria: "#a3195b" },
  },
  festa: {
    id: "festa",
    nomeApp: "FESTA BI",
    descricao: "O placar ao vivo da comemoração",
    principal: "Brinde",
    principalMin: "brinde",
    principalComArtigo: "os brindes",
    unidade: { um: "brinde", varios: "brindes" },
    doEstoque: "do estoque",
    estoque: "Estoque de bebida",
    restante: "Bebida restante",
    previsao: "Previsão do estoque",
    acabou: "O estoque acabou!",
    acabaAs: "Nesse ritmo, a bebida acaba às",
    duraAteOFim: "Nesse ritmo, a bebida dura até o fim da festa",
    bomRitmo: "Bom ritmo, tem bebida para todo mundo",
    registros: "brinde ou drink",
    emoji: { copo: "🥂", brinde: "🎉", estoque: "🍾" },
    cores: { fundo: "#f9f7ff", brilho: "#d9ccff", areia: "#eee9ff", borda: "#ddd4f7", primaria: "#6d28d9" },
  },
};

function temaAtual(): Tema {
  const id = process.env.NEXT_PUBLIC_TEMA as IdTema | undefined;
  return (id && TEMAS[id]) || TEMAS.chopp;
}

export const TEMA: Tema = temaAtual();
