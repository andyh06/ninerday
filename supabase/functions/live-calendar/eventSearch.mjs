const ignore = new Set("a an and are at can do does find for from has i in is me near of on or please show that the there to want what which with".split(" "));
const equivalent = [
  ["coding", "code", "programming"],
  ["career", "careers", "job", "jobs", "internship", "internships", "recruiting", "recruitment"],
  ["workshop", "workshops", "training"],
  ["recital", "concert", "concerts"],
];
const aliases = new Map(equivalent.flatMap(words => words.map(word => [word, words[0]])));

function words(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function term(word) {
  return aliases.get(word) ?? (word.length > 4 && /[^sui]s$/.test(word) ? word.slice(0, -1) : word);
}

function oneEdit(a, b) {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function eventSearch(query) {
  const parsed = words(query);
  const terms = [...new Set(parsed.filter(word => !ignore.has(word)).map(term))];
  if (!terms.length) return () => 0;
  return event => {
    const title = words(event.title);
    const fields = [
      [title, 12],
      [words(event.location), 8],
      [words(event.tags?.topics?.join(" ")), 5],
      [words(event.description), 3],
    ];
    const indexes = fields.map(([tokens, weight]) => [new Set(tokens.map(term)), weight]);
    let score = 0;
    let fuzzy = 0;
    for (const keyword of terms) {
      const exact = indexes.find(([tokens]) => tokens.has(keyword));
      if (exact) {
        score += exact[1];
      } else if (fuzzy === 0 && indexes.slice(0, 2).some(([tokens]) => [...tokens].some(value => oneEdit(keyword, value)))) {
        fuzzy++;
        score += 1;
      } else {
        return -1;
      }
    }
    const phrase = parsed.join(" ");
    const exactTitle = title.join(" ");
    return score + (exactTitle === phrase ? 36 : (" " + exactTitle + " ").includes(" " + phrase + " ") ? 18 : 0);
  };
}
