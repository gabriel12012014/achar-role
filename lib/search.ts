import { localOrigin, stationFor } from "./address";
import { places } from "./catalog";
import { GoogleError, googleGeocode, googlePlaces, googleRoute } from "./google";
import { parseQuery, score, searchLocal, SearchError } from "./local-search";
import type { Category, Origin, Point, Result, Search } from "./model";
import { railRoutesFrom } from "./rail";

export { score, SearchError };

function distance(a: Point, b: Point) {
  return Math.hypot((a.lat - b.lat) * 111200, (a.lng - b.lng) * 102000);
}

async function origin(input: string, index: 0 | 1, key: string): Promise<Origin> {
  try {
    return stationFor(input) ?? await googleGeocode(input, key);
  } catch (error) {
    if (error instanceof GoogleError && error.status === 422) {
      throw new SearchError("Pessoa " + (index + 1) + " • " + error.message, index);
    }
    throw error;
  }
}

async function shortlist(a: Origin, b: Origin, category: Category, key: string) {
  const center = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  const radius = Math.min(35000, Math.max(5000, distance(a, b) * 0.6));
  const nearby = await googlePlaces(center, radius, category, key);
  // Custo limitado a dez consultas de rota. Usa a rede local para estimar quais
  // candidatos valem a consulta, sem misturar as estimativas aos resultados.
  const fromA = railRoutesFrom(a), fromB = railRoutesFrom(b);
  const estimates = nearby.map(place => {
    const t1 = fromA(place);
    const t2 = fromB(place);
    const estimate = t1 && t2 ? score([t1, t2]) : 45 + distance(place, center) / 450;
    return { place, estimate };
  });
  return estimates.sort((x, y) => x.estimate - y.estimate).slice(0, 5).map(x => x.place);
}

export async function findPlaces(data: unknown, key?: string): Promise<Search> {
  if (!key) return searchLocal(data, places, localOrigin);
  const { addresses: [first, second], category, preference: mode } = parseQuery(data);
  const [a, b] = await Promise.all([origin(first, 0, key), origin(second, 1, key)]);

  // No modo Google há no máximo cinco opções, reordenadas no navegador
  // para não consumir mais cota quando a pessoa troca os filtros.
  const candidates = await shortlist(a, b, category, key);
  const options = await Promise.allSettled(candidates.map(async (place): Promise<Result | null> => {
    const [t1, t2] = await Promise.all([googleRoute(a, place, mode, key), googleRoute(b, place, mode, key)]);
    return t1 && t2 ? { place, trips: [t1, t2] } : null;
  }));
  // Cada sugestão precisa das duas viagens. Uma falha isolada na API não
  // invalida os pares de trajetos que chegaram completos.
  const results: Result[] = [];
  let failure: GoogleError | undefined;
  for (const option of options) {
    if (option.status === "fulfilled") {
      if (option.value) results.push(option.value);
    } else if (option.reason instanceof GoogleError) {
      failure ??= option.reason;
    } else {
      throw option.reason;
    }
  }
  if (!results.length && failure) throw failure;
  results.sort((x, y) => score(x.trips) - score(y.trips));
  return { origins: [a, b], results, source: "google", preference: mode, partial: !!failure, total: results.length, available: results.length };
}
