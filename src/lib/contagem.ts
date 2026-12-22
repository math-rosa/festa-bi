import { HORARIO_FESTA } from "./config";

// Horários da contagem no fuso da festa. Brasília não tem horário de verão
// desde 2019, então o deslocamento fixo de -03:00 é seguro.
const DESLOCAMENTO = "-03:00";

const partes = new Intl.DateTimeFormat("en-CA", {
  timeZone: HORARIO_FESTA.fuso,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** ISO → valor de `<input type="datetime-local">` no horário da festa. */
export function paraCampoLocal(iso: string) {
  const p = Object.fromEntries(partes.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Valor de `<input type="datetime-local">` (horário da festa) → ISO. */
export function deCampoLocal(valor: string) {
  return new Date(`${valor}:00${DESLOCAMENTO}`).toISOString();
}

/**
 * Litros que *deveriam* restar agora: o estoque esvazia em linha reta do início
 * ao fim da contagem. Antes do início fica cheio; depois do fim, vazio.
 */
export function litrosEsperados(totalL: number, inicioIso: string, fimIso: string, agora: number) {
  const inicio = Date.parse(inicioIso);
  const fim = Date.parse(fimIso);
  if (!(fim > inicio)) return totalL;
  const restante = Math.min(1, Math.max(0, (fim - agora) / (fim - inicio)));
  return totalL * restante;
}
