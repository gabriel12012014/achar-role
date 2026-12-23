import { normalize, type Origin, type Suggestion } from "./model";

type Place = Origin & { address: string };

function count(keys: string[]) {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

// O campo enviado na busca é o texto selecionado, limitado a 180 caracteres.
// O mesmo índice cria as sugestões e resolve cada rótulo de volta ao ponto original.
export function createOriginLookup(places: readonly Place[], isStation: (text: string) => boolean) {
  const names = places.map(place => normalize(place.name));
  const occurrences = count(names);
  const labels = places.map(({ name, address }, i) => {
    if (occurrences.get(names[i]) === 1 && !isStation(name) && name.length <= 180) return name;
    const useful = address && !/^sao paulo( sp)?( brasil)?$/.test(normalize(address));
    return useful ? name.slice(0, 85) + " — " + address.slice(0, 90) : name;
  });
  const variants = count(labels.map(normalize));
  const points = new Map<string, Origin>();
  const rows = places.map(({ lat, lng }, i) => {
    const base = labels[i];
    const key = normalize(base);
    let label = base;
    // O endereço pode ser genérico, compartilhado ou igual ao nome de outro local.
    const reserved = occurrences.has(key) && (key !== names[i] || occurrences.get(key) !== 1);
    if (variants.get(key) !== 1 || reserved || isStation(base) || base.length > 180) {
      const suffix = " (" + lat.toFixed(5) + ", " + lng.toFixed(5) + ")";
      label = base.slice(0, 140) + suffix;
      if (isStation(label)) label = "Local · " + label;
    }
    let text = normalize(label);
    if (points.has(text)) {
      label = label.slice(0, 164) + " · " + (i + 1);
      text = normalize(label);
    }
    points.set(text, { name: label, lat, lng });
    return { label, name: names[i], text };
  });

  function suggest(query: string): Suggestion[] {
    const q = normalize(query);
    if (q.length < 2) return [];
    const words = q.split(" ");
    const matches: Suggestion[][] = [[], [], [], [], []];
    for (const { name, text, label } of rows) {
      let rank: number;
      if (name === q) rank = 0;
      else if (name.startsWith(q)) rank = 1;
      else if (name.includes(" " + q)) rank = 2;
      else if (name.includes(q)) rank = 3;
      else if (words.length > 1 && name.includes(words[0]) && words.every(w => text.includes(w))) rank = 4;
      else continue;
      if (matches[rank].length < 5) matches[rank].push({ label, kind: "place" });
    }
    return matches.flat().slice(0, 5);
  }

  return { suggest, resolve: (text: string) => points.get(normalize(text)) };
}
