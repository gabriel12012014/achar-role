// GeoSampa, Prefeitura de São Paulo, CC BY-SA 4.0. Ver docs/trilhos.md.
import { writeFileSync } from "node:fs";
import { services } from "../lib/rail-data";

type Point = [lat: number, lng: number];
type Feature = {
  properties: { cd_identificador_linha: number };
  geometry: { type: string; coordinates: number[][] };
};
const tracks = new Map<number, Point[][]>();

async function load(layer: string) {
  const url = "https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?" +
    "request=GetFeature&service=WFS&version=2.0.0&typeNames=geoportal:linha_" +
    layer + "&outputFormat=application/json&srsName=EPSG:4326";
  const res = await fetch(url, {signal: AbortSignal.timeout(30000)});
  if (!res.ok) throw new Error("GeoSampa HTTP " + res.status);
  const data: { features: Feature[] } = await res.json();
  for (const {properties, geometry} of data.features) {
    if (geometry.type !== "LineString") throw new Error("Geometria inesperada");
    const line = properties.cd_identificador_linha;
    const paths = tracks.get(line) ?? [];
    paths.push(geometry.coordinates.map(([lng, lat]) => [lat, lng]));
    tracks.set(line, paths);
  }
}

// Projeção sobre cada segmento da via, em metros na latitude de São Paulo.
function project(p: Point, a: Point, b: Point) {
  const x = (p[1] - a[1]) * 102000, y = (p[0] - a[0]) * 111200;
  const dx = (b[1] - a[1]) * 102000, dy = (b[0] - a[0]) * 111200;
  const t = Math.min(1, Math.max(0, (x * dx + y * dy) / (dx * dx + dy * dy) || 0));
  return { t, distance: Math.hypot(x - t * dx, y - t * dy) };
}

function nearest(p: Point, path: Point[]) {
  let distance = Infinity, position = 0;
  for (let i = 1; i < path.length; i++) {
    const hit = project(p, path[i - 1], path[i]);
    if (hit.distance < distance) {
      distance = hit.distance;
      position = i - 1 + hit.t;
    }
  }
  return { distance, position };
}

function between(line: number, a: Point, b: Point) {
  let error = 200, best: Point[] = [];
  for (const path of tracks.get(line) ?? []) {
    const start = nearest(a, path), end = nearest(b, path);
    const gap = Math.max(start.distance, end.distance);
    if (gap >= error) continue;
    error = gap;
    const [lo, hi] = [start.position, end.position].sort((x, y) => x - y);
    best = path.slice(Math.floor(lo) + 1, Math.ceil(hi));
    if (start.position > end.position) best.reverse();
    // O centro de uma estação pode ficar entre as plataformas de linhas distintas.
    best = best.filter(p => project(p, a, a).distance > 70 && project(p, b, b).distance > 70);
  }
  return best;
}

// Douglas–Peucker com tolerância de 10 m. As estações já vêm no itinerário.
function simplify(a: Point, points: Point[], b: Point): Point[] {
  let furthest = -1, max = 10;
  points.forEach((p, i) => {
    const { distance } = project(p, a, b);
    if (distance > max) { furthest = i; max = distance; }
  });
  if (furthest < 0) return [];
  const p = points[furthest];
  return [...simplify(a, points.slice(0, furthest), p), p, ...simplify(p, points.slice(furthest + 1), b)];
}

async function main() {
  await load("metro");
  await load("trem");
  // O traçado da linha 13 começa na bifurcação da linha 12, após Engenheiro Goulart.
  const first = services.find(s => s.line.startsWith("Linha 13 "))!.stops[0];
  for (const path of tracks.get(13) ?? []) {
    path.unshift(...between(12, [first[1], first[2]], path[0]));
  }
  const shapes: Record<string, number[][]> = {};
  for (const {line, stops} of services) {
    const id = Number(line.split(" ")[1]);
    for (let i = 1; i < stops.length; i++) {
      const [, ...a] = stops[i - 1], [, ...b] = stops[i];
      if (shapes[a + ";" + b] || shapes[b + ";" + a]) continue;
      const points = simplify(a, between(id, a, b), b);
      if (points.length) shapes[a + ";" + b] = points.map(p => p.map(x => +x.toFixed(5)));
    }
  }
  if (Object.keys(shapes).length < 140) throw new Error("Traçados incompletos");
  writeFileSync("data/rail-shapes.json", JSON.stringify(shapes) + "\n");
  console.log(Object.keys(shapes).length, "trechos com curvas");
}

main();
