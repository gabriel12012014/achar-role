import type { Origin as Station, Point } from "./model";
import { services, type Service } from "./rail-data";

type Leg = Pick<Service, "line" | "color" | "mode"> & {
  from: string;
  to: string;
  minutes: number;
};
type Trip = { minutes: number; walkMinutes: number; legs: Leg[] };

// Quilômetros por grau na latitude aproximada de São Paulo, 23,5° S.
const LAT_KM = 111.2;
const LNG_KM = 102;
const WALK_RADIUS_KM = 2.5;

function distance(a: Point, b: Point) {
  return Math.hypot((a.lat - b.lat) * LAT_KM, (a.lng - b.lng) * LNG_KM);
}

function walk(a: Point, b: Point) {
  const km = distance(a, b);
  return km <= WALK_RADIUS_KM ? Math.round((km * 1.25 * 60) / 4.5) : Infinity;
}

type Platform = Station & {
  service: Service;
  edges: { to: number; minutes: number }[];
};

// Uma plataforma por serviço para contar a caminhada e a nova espera
// quando há baldeação, inclusive entre ramais da mesma linha.
const platforms: Platform[] = [];
const interchanges = new Map<string, number[]>();
const transferWalk: Record<string, number> = {
  Pinheiros: 6, Luz: 5, Brás: 5, "Santo Amaro": 5, "Palmeiras-Barra Funda": 5,
  "Paulista/Consolação": 6, "Brooklin Paulista": 2,
};
const unique = new Map<string, Station>();

for (const service of services) {
  service.stops.forEach(([name, lat, lng], index) => {
    const platform: Platform = { name, lat, lng, service, edges: [] };
    const id = platforms.push(platform) - 1;
    unique.set(name, { name, lat, lng });
    if (index > 0) {
      const last = platforms[id - 1];
      // Deslocamento entre estações, com aceleração e parada.
      const km = distance(last, platform);
      const minutes = service.mode === "train" ? 0.9 + km * 1.35 : 0.75 + km * 1.3;
      platform.edges.push({ to: id - 1, minutes });
      last.edges.push({ to: id, minutes });
    }

    const hub = name === "Paulista" || name === "Consolação" ? "Paulista/Consolação" : name;
    const others = interchanges.get(hub) ?? [];
    const crossing = transferWalk[hub] ?? 3;
    for (const other of others) {
      platform.edges.push({ to: other, minutes: crossing + platforms[other].service.wait });
      platforms[other].edges.push({ to: id, minutes: crossing + service.wait });
    }
    others.push(id);
    interchanges.set(hub, others);
  });
}

export const stations: Station[] = [...unique.values()];

// Cada célula tem o lado igual ao limite de caminhada. Uma plataforma
// só pode atender a própria célula e as oito vizinhas. O índice é público
// e estático, sem origens ou destinos de buscas.
function cell(point: Point, dx = 0, dy = 0) {
  const x = Math.floor(point.lng * LNG_KM / WALK_RADIUS_KM);
  const y = Math.floor(point.lat * LAT_KM / WALK_RADIUS_KM);
  return `${x + dx},${y + dy}`;
}

const nearbyPlatforms = new Map<string, number[]>();
platforms.forEach((platform, id) => {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const key = cell(platform, dx, dy);
      const ids = nearbyPlatforms.get(key) ?? [];
      ids.push(id);
      nearbyPlatforms.set(key, ids);
    }
  }
});

export function railRoutesFrom({ lat, lng }: Point): (to: Point) => Trip | null {
  // Dijkstra com múltiplas origens considera todas as estações acessíveis.
  // A árvore de caminhos é calculada uma vez por pessoa nesta busca.
  const from = { lat, lng };
  const costs = platforms.map(p => walk(from, p) + p.service.wait);
  if (!costs.some(Number.isFinite)) return () => null;

  const previous = new Int16Array(platforms.length).fill(-1);
  const order = new Uint16Array(platforms.length);

  for (let step = 1; step <= platforms.length; step++) {
    let current = -1;
    let candidate = Infinity;
    for (let i = 0; i < platforms.length; i++) {
      if (!order[i] && costs[i] < candidate) {
        current = i;
        candidate = costs[i];
      }
    }
    if (current < 0) break;
    order[current] = step;
    for (const edge of platforms[current].edges) {
      const next = candidate + edge.minutes;
      if (next < costs[edge.to]) {
        costs[edge.to] = next;
        previous[edge.to] = current;
      }
    }
  }

  return to => {
    const candidates = nearbyPlatforms.get(cell(to));
    if (!candidates) return null;
    let best = walk(from, to);
    let finish = -1;
    let exitMinutes = 0;
    let accessible = false;
    for (const id of candidates) {
      const exit = walk(platforms[id], to);
      if (!Number.isFinite(exit)) continue;
      accessible = true;
      if (previous[id] < 0) continue;
      const cost = costs[id] + exit;
      // Em empate, mantém a caminhada direta ou a primeira saída de Dijkstra.
      if (cost < best || (cost === best && finish >= 0 && order[id] < order[finish])) {
        best = cost;
        finish = id;
        exitMinutes = exit;
      }
    }
    if (!accessible || !Number.isFinite(best)) return null;
    if (finish < 0) return { minutes: best, walkMinutes: best, legs: [] };
    return itinerary(finish, exitMinutes, previous, costs);
  };
}

export function railRoute(from: Point, to: Point): Trip | null {
  return railRoutesFrom(from)(to);
}

function itinerary(finish: number, exitMinutes: number, previous: Int16Array, costs: number[]): Trip {
  // Agrupa as paradas seguidas no mesmo serviço. A espera entra no tempo
  // de cada trecho e as caminhadas incluem acesso, baldeações e saída.
  const legs: Leg[] = [];
  let walkMinutes = exitMinutes;
  let end = finish;
  while (end >= 0) {
    const service = platforms[end].service;
    let start = end;
    while (previous[start] >= 0 && platforms[previous[start]].service === service) {
      start = previous[start];
    }
    const before = previous[start];
    walkMinutes += Math.round(costs[start] - (before < 0 ? 0 : costs[before]) - service.wait);
    if (end !== start) {
      legs.unshift({
        line: service.line, color: service.color, mode: service.mode,
        from: platforms[start].name, to: platforms[end].name,
        minutes: Math.round(service.wait + costs[end] - costs[start]),
      });
    }
    end = before;
  }
  const minutes = legs.reduce((sum, leg) => sum + leg.minutes, walkMinutes);
  return { minutes, walkMinutes, legs };
}
