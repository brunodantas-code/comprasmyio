/** Shared search for closed dropdowns and free-entry suggestions. Never changes values. */
export const normalizeDropdownSearch = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function nearWord(query: string, word: string): boolean {
  if (query.length < 4 || !/[a-z]/.test(query) || Math.abs(query.length - word.length) > 1) return false;
  let previous = Array.from({ length: word.length + 1 }, (_, index) => index);
  for (let i = 1; i <= query.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= word.length; j += 1) {
      current[j] = Math.min(
        (previous[j] ?? j) + 1,
        (current[j - 1] ?? j) + 1,
        (previous[j - 1] ?? j - 1) + (query[i - 1] === word[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return (previous[word.length] ?? Infinity) <= 1;
}

/** Lower scores rank first; -1 means no match. Exact matches precede typos. */
export function dropdownSearchScore(label: string, query: string, extra = ""): number {
  const q = normalizeDropdownSearch(query);
  if (!q) return 0;
  const text = normalizeDropdownSearch(label);
  const extras = normalizeDropdownSearch(extra);
  const tokens = `${text} ${extras}`.split(/[\s@._\-—·/(),]+/).filter(Boolean);
  if (text.startsWith(q)) return 0;
  if (text.split(/[\s\-—·/(),.]+/).some(word => word.startsWith(q))) return 1;
  if (text.includes(q)) return 2;
  if (extras.includes(q)) return 3;
  const words = q.split(/\s+/).filter(Boolean);
  if (words.every(word => `${text} ${extras}`.includes(word))) return 4;
  if (words.every(word => tokens.some(token => token.includes(word) || nearWord(word, token)))) return 5;
  return -1;
}