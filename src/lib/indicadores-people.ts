// Historical OKR imports store free-text owner names (nicknames, initials, several people).
// Display resolves them to the ERP people they refer to, never changing the stored payload.
const ALIASES: Record<string, string> = {
  jp: 'João Paulo Couto', 'joao couto': 'João Paulo Couto', 'joao paulo couto': 'João Paulo Couto',
  bruno: 'Bruno Dantas', 'bruno dantas': 'Bruno Dantas', 'bruno dantas costa': 'Bruno Dantas',
  alexandre: 'Alexandre Ribeiro', 'alexandre ribeiro': 'Alexandre Ribeiro', 'alexandre da costa ramalho ribeiro': 'Alexandre Ribeiro',
  rodrigo: 'Rodrigo Lago', 'rodrigo lago': 'Rodrigo Lago',
  andre: 'André Abadesso', 'andre abadesso': 'André Abadesso',
  leandro: 'Leandro Gadioli', 'leandro gadioli': 'Leandro Gadioli', 'leandro gadioli rodrigues': 'Leandro Gadioli',
  leonardo: 'Leonardo Roedel', 'leonardo roedel': 'Leonardo Roedel',
  'rodrigo dantas': 'Rodrigo Lago', 'andre lago': 'Rodrigo Lago', 'bruno lago': 'Rodrigo Lago',
  'rodrigo gadioli': 'Leandro Gadioli', 'alexandre couto': 'Alexandre Ribeiro', 'alexandre roedel': 'Leonardo Roedel',
  'rodrigo couto': 'João Paulo Couto', 'joao gadioli': 'João Paulo Couto', 'leonardo couto': 'João Paulo Couto',
  rodolfo: 'Rodolfo Junger', 'rodolfo junger': 'Rodolfo Junger',
};
const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

export function indicadoresPeople(raw: string | readonly string[]): string[] {
  const parts = (typeof raw === 'string' ? [raw] : raw).flatMap(s => (s ?? '').split(/\s*(?:,|\/|\s+e\s+)\s*/i));
  const out: string[] = [];
  for (const p of parts) {
    const t = p.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const name = ALIASES[key(t)] ?? t;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export function joinPeople(raw: string | readonly string[]): string {
  const p = indicadoresPeople(raw);
  return p.length < 2 ? (p[0] ?? '') : `${p.slice(0, -1).join(', ')} e ${p[p.length - 1]}`;
}

/** Order groups by their first owner, with sole ownership before shared ownership. */
export function compareIndicadoresOwnerGroups(a: string, b: string): number {
  const left = indicadoresPeople(a);
  const right = indicadoresPeople(b);
  const alphabetical = (x: string, y: string) => x.localeCompare(y, 'pt-BR', { sensitivity: 'base' });
  return alphabetical(left[0] ?? '', right[0] ?? '')
    || Number(left.length > 1) - Number(right.length > 1)
    || alphabetical(joinPeople(left.slice(1)), joinPeople(right.slice(1)));
}
