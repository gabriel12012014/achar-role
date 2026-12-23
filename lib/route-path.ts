import shapes from "../data/rail-shapes.json";
import type { Point, Trip } from "./model";

const tracks: Record<string, number[][]> = shapes;
const key = (p: Point) => p.lat + "," + p.lng;

// As viagens podem percorrer a mesma via nos dois sentidos. O arquivo só
// armazena as curvas uma vez, sem os pontos das estações nas extremidades.
export function railPath(stops: Point[]) {
  const path: Point[] = [];
  stops.forEach((stop, i) => {
    if (i > 0) {
      const a = key(stops[i - 1]), b = key(stop);
      const points = tracks[a + ";" + b] ?? tracks[b + ";" + a]?.slice().reverse();
      points?.forEach(([lat, lng]) => path.push({ lat, lng }));
    }
    path.push(stop);
  });
  return path;
}

// Identifica os pares de estações em comum antes de inserir as curvas.
export function sharedTracks([a, b]: [Trip, Trip]) {
  function edges(trip: Trip) {
    return (trip.segments ?? []).flatMap(({ mode, points }) => mode === "walk" ? [] :
      points.slice(1).map((end, i) => [points[i], end]));
  }
  const first = new Set(edges(a).map(([u, v]) => key(u) + ";" + key(v)));
  return edges(b).filter(([u, v]) => first.has(key(u) + ";" + key(v))).map(railPath);
}
