/**
 * Nomes muito extensos mostram somente o primeiro nome e o último sobrenome,
 * para não se sobreporem ao botão Ativo/Inativo das listas de Acessos.
 * Partículas ("de", "da", "dos"...) acompanham o último sobrenome e a
 * capitalização digitada pelo usuário é preservada.
 */
const PARTICLES = new Set(["de", "da", "do", "das", "dos", "e", "del", "di", "du", "von", "van", "der"]);

/** Acima deste tamanho o nome passa a ser exibido na forma curta. */
const LONG_NAME_LIMIT = 20;

export function shortPersonName(name: string): string {
  if (/,|\s+e\s+/.test(name ?? "")) return (name ?? "").trim(); // several people: never merge their names
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const full = parts.join(" ");
  if (parts.length < 3 || full.length <= LONG_NAME_LIMIT) return full;
  const tail = [parts[parts.length - 1]];
  for (let i = parts.length - 2; i >= 1; i -= 1) {
    if (!PARTICLES.has(parts[i].toLowerCase())) break;
    tail.unshift(parts[i]);
  }
  return [parts[0], ...tail].join(" ");
}
