import {
  categories, pageSize, type Category, type Destination, type Origin, type Preference,
  type Result, type Search, type Sort, type Trip,
} from "./model";
import { railRoutesFrom } from "./rail";

export { looksLikeStreet, stationFor, streetFor, type Streets } from "./local-address";

export class SearchError extends Error {
  constructor(message: string, public field?: 0 | 1) {
    super(message);
  }
}

export function score([a, b]: [Trip, Trip]) {
  return Math.max(a.minutes, b.minutes) + 0.45 * Math.abs(a.minutes - b.minutes)
    + 0.12 * (a.walkMinutes + b.walkMinutes);
}

function strings(input: unknown): [string, string] {
  if (!Array.isArray(input) || input.length !== 2) throw new SearchError("Informe os dois pontos de partida.");
  const validate = (i: 0 | 1) => {
    const value = input[i];
    if (typeof value !== "string" || !value.trim() || value.length > 180) {
      throw new SearchError("Informe o endereço ou a estação da pessoa " + (i + 1) + ".", i);
    }
    return value.trim();
  };
  return [validate(0), validate(1)];
}

type Query = {
  addresses: [string, string];
  category: Category;
  preference: Preference;
  sort: Sort;
  limit: number;
  offset: number;
};

export function parseQuery(data: unknown): Query {
  if (!data || typeof data !== "object") throw new SearchError("Confira os dados da busca.");
  const { addresses, category, preference, sort = "suggested", limit = 0, offset = 0 } = data as Record<string, unknown>;
  if (typeof limit !== "number" || ![0, 30, 45, 60, 90].includes(limit) ||
      typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0 ||
      (sort !== "suggested" && sort !== "gap" && sort !== "fast")) {
    throw new SearchError("Confira os filtros de tempo e ordenação.");
  }
  if (typeof category !== "string" || !Object.hasOwn(categories, category)) {
    throw new SearchError("Escolha um tipo de rolê.");
  }
  if (preference !== "prefer" && preference !== "only" && preference !== "any") {
    throw new SearchError("Escolha uma opção de transporte.");
  }
  return { addresses: strings(addresses), category: category as Category, preference, sort, limit, offset };
}

// Servidor e navegador usam a mesma classificação e o mesmo catálogo.
// A fonte de dados para geocodificação é fornecida por quem chama a busca.
export function searchLocal(
  data: unknown,
  places: readonly Destination[],
  resolve: (input: string) => Origin | undefined,
): Search {
  const { addresses, category, sort, limit, offset } = parseQuery(data);
  function origin(index: 0 | 1) {
    const location = resolve(addresses[index]);
    if (!location) {
      throw new SearchError("Não localizei a partida da pessoa " + (index + 1) +
        ". Digite a rua e o número em São Paulo ou escolha uma estação próxima.", index);
    }
    return location;
  }
  const a = origin(0), b = origin(1);
  const fromA = railRoutesFrom(a), fromB = railRoutesFrom(b);
  const ranked: { place: Destination; priority: number; score: number }[] = [];
  let available = 0;
  for (const place of places) {
    if (place.category !== category) continue;
    const t1 = fromA(place);
    if (!t1) continue;
    const t2 = fromB(place);
    if (!t2) continue;
    available++;
    const max = Math.max(t1.minutes, t2.minutes);
    if (limit && max > limit) continue;
    const priority = sort === "gap" ? Math.abs(t1.minutes - t2.minutes) : sort === "fast" ? max : 0;
    ranked.push({ place, priority, score: score([t1, t2]) });
  }
  ranked.sort((x,y) => x.priority - y.priority || x.score - y.score);
  // Reutiliza as árvores de cada partida para traçar só as viagens da página.
  // Todos os locais classificados já têm os dois trajetos disponíveis.
  const results = ranked.slice(offset, offset + pageSize).map(({ place }): Result => ({
    place, trips: [fromA(place, true)!, fromB(place, true)!],
  }));
  return { origins: [a,b], source: "local", preference: "only", partial: false, results,
    available, total: ranked.length };
}
