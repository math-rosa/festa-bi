export const TAMANHOS_MINIATURA = {
  avatar: 128,
  feed: 480,
} as const;

export function miniaturaFoto(url: string, tamanho: keyof typeof TAMANHOS_MINIATURA) {
  return `${url}?tamanho=${tamanho}`;
}
