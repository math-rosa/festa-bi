/**
 * Temas do app. Escolha com NEXT_PUBLIC_TEMA (definido no build):
 * - "festa"  (padrão): Brindaí, preto, amarelo e rosa, para qualquer comemoração.
 * - "chopp":  festa com chopp.
 * - "drinks": bar com bebidas alcoólicas em geral (doses, drinks, vinho...).
 *
 * O tema muda apenas textos, cores e ícones. Os dados continuam iguais: o tipo de registro
 * interno "chopp" representa a bebida principal em qualquer tema.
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
  /** Item principal com artigo ("intercalou ___ com água"). */
  principalComArtigo: string;
  /** Unidade contada no resumo pessoal. */
  unidade: { um: string; varios: string };
  /** Emojis do telão: um copo e o brinde. */
  emoji: { copo: string; brinde: string };
  /** Cores em hex para imagens geradas e metadados, que não leem as variáveis do CSS. */
  cores: { fundo: string; brilho: string; areia: string; borda: string; primaria: string; texto: string; suave: string };
};

export const TEMAS: Record<IdTema, Tema> = {
  chopp: {
    id: "chopp",
    nomeApp: "CHOPP BI",
    descricao: "O placar ao vivo do chopp da festa",
    principal: "Chopp",
    principalComArtigo: "o chopp",
    unidade: { um: "brinde", varios: "brindes" },
    emoji: { copo: "🍺", brinde: "🍻" },
    cores: { fundo: "#fffbf2", brilho: "#fde7b0", areia: "#fff3d9", borda: "#eedfc0", primaria: "#b9520b", texto: "#1e2a3a", suave: "#5b6573" },
  },
  drinks: {
    id: "drinks",
    nomeApp: "DRINK BI",
    descricao: "O placar ao vivo do bar da festa",
    principal: "Dose",
    principalComArtigo: "as doses",
    unidade: { um: "brinde", varios: "brindes" },
    emoji: { copo: "🍸", brinde: "🥂" },
    cores: { fundo: "#fff7f9", brilho: "#fbc6d8", areia: "#fde8ef", borda: "#f1d2de", primaria: "#a3195b", texto: "#1e2a3a", suave: "#5b6573" },
  },
  festa: {
    id: "festa",
    nomeApp: "Brindaí",
    descricao: "Do primeiro brinde ao último",
    principal: "Drink",
    principalComArtigo: "os drinks",
    unidade: { um: "brinde", varios: "brindes" },
    emoji: { copo: "🥂", brinde: "🎉" },
    cores: { fundo: "#101010", brilho: "#3b372f", areia: "#1f1d1a", borda: "#35322c", primaria: "#ffda00", texto: "#fff9ed", suave: "#c9c2b4" },
  },
};

function temaAtual(): Tema {
  const id = process.env.NEXT_PUBLIC_TEMA as IdTema | undefined;
  return (id && TEMAS[id]) || TEMAS.festa;
}

export const TEMA: Tema = temaAtual();
