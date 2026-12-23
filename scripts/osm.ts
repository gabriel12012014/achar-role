// Importação local. Dados © colaboradores do OpenStreetMap, ODbL 1.0.
import { categories, normalize, type Category, type Destination } from "../lib/model";
import curated from "./curadoria.json";

type Position = { lat: number; lon: number };
type Tags = Record<string, string>;
type Element = Partial<Position> & {
  type: string;
  id: number;
  tags: Tags;
  center?: Position;
  bounds?: { minlat: number; maxlat: number; minlon: number; maxlon: number };
  members?: { role: string; geometry?: Position[] }[];
};
export type Extract = {
  osm3s: { timestamp_osm_base: string };
  elements: Element[];
  remark?: string;
};

// A área corresponde à relação 298285, município de São Paulo.
const area = "[out:json][timeout:120];area(3600298285)->.sp;";
export const queries = {
  places: area + `(
    nwr["shop"~"^(mall|shopping_centre)$"]["name"](area.sp);
    nwr["leisure"="park"]["name"](area.sp);
    nwr["place"="square"]["name"](area.sp);
    nwr["tourism"="museum"]["name"](area.sp);
    nwr["amenity"~"^(cinema|cafe|restaurant|bar|pub|biergarten)$"]["name"](area.sp);
  );out center qt;out count;`,
  districts: area + 'rel["boundary"="administrative"]["admin_level"="9"](area.sp);out geom;out count;',
};

export function checked(input: Extract) {
  const count = input?.elements?.at(-1);
  if (input?.remark || !Number.isFinite(Date.parse(input?.osm3s?.timestamp_osm_base)) ||
      count?.type !== "count" || Number(count.tags.total) !== input.elements.length - 1) {
    throw new Error("O Overpass devolveu uma resposta incompleta. O catálogo anterior foi mantido.");
  }
  return input.elements.slice(0, -1);
}

// A regra par/ímpar permite avaliar os trechos do contorno em qualquer ordem,
// inclusive se o distrito tiver áreas internas excluídas.
export function districtOf(point: Position, districts: Element[]) {
  const { lat, lon } = point;
  for (const d of districts) {
    const b = d.bounds;
    if (!b || lat < b.minlat || lat > b.maxlat || lon < b.minlon || lon > b.maxlon) continue;
    let inside = false;
    for (const member of d.members ?? []) {
      if (!member.geometry || !["outer", "inner", ""].includes(member.role)) continue;
      for (let i = 1; i < member.geometry.length; i++) {
        const a = member.geometry[i-1], b = member.geometry[i];
        if ((a.lat > lat) !== (b.lat > lat) &&
            lon < a.lon + (b.lon - a.lon) * (lat - a.lat) / (b.lat - a.lat)) inside = !inside;
      }
    }
    if (inside) return d.tags.name;
  }
}

const amenities = new Map<string, Category>([
  ["cinema","movie_theater"], ["cafe","cafe"], ["restaurant","restaurant"],
  ["bar","bar"], ["pub","bar"], ["biergarten","bar"],
]);

export function classify(t: Tags): Category | undefined {
  const name = normalize(t.name || "");
  if (name.length < 2 || /^(shopping|restaurante|cafe|bar|praca|pracinha|parque|centro comercial|bosque|lazer|sem nome)$/.test(name) ||
      /\b(fechad[oa]|desativad[oa]|em obras|docas carga e descarga)\b/.test(name)) return;
  if (["no","private","forestry","permit"].includes(t.access) || t.disused === "yes" ||
      t.abandoned === "yes" || t.construction === "yes" || t.delivery === "only" ||
      t.takeaway === "only" || t.opening_hours === "closed") return;
  if (t.shop === "mall" || t.shop === "shopping_centre") return "shopping_mall";
  if (t.tourism === "museum") return "museum";
  if (amenities.has(t.amenity)) return amenities.get(t.amenity);
  if (t.place === "square" || (t.leisure === "park" && /^(praca|pracinha|largo|prac) /.test(name))) return "plaza";
  if (t.leisure === "park" && /^(parque|park|pq|bosque|jardim|parcao|mirante|horta) /.test(name)) return "park";
}

function clean(value?: string) {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function address(t: Tags, district: string) {
  const street = clean(t["addr:street"] || t["addr:place"]);
  const number = clean(t["addr:housenumber"]);
  const region = clean(t["addr:suburb"] || t["addr:neighbourhood"] || t["addr:district"]) || district;
  if (!street) return region + " · São Paulo";
  return street + (number ? ", " + number : "") + " - " + region;
}

const labels = new Map(Object.entries(curated.labels));
function identity(p: Destination) {
  let name = normalize(p.name);
  if (p.category === "shopping_mall") {
    name = name.replace(/\b(shopping|mall)\b/g,"").trim().split(/ +/).sort().join(" ");
  }
  return p.category + "/" + name.replaceAll(" ", "");
}

function deduplicate(entries: Destination[]) {
  // Há pontos e contornos separados para um mesmo lugar. Prefira a ficha
  // revisada, depois o endereço mais completo, mantendo filiais distantes.
  const quality = (p: Destination) => (labels.has(p.osm ?? "") ? 8 : 0)
    + (p.address.includes(",") ? 4 : 0) + (p.address.includes(" - ") ? 2 : 0) + (p.osm ? 1 : 0);
  const groups = new Map<string, Destination[]>();
  for (const p of entries.sort((a,b) => quality(b) - quality(a))) {
    const key = identity(p);
    const group = groups.get(key) ?? [];
    const radius = { plaza: 350, park: 500, shopping_mall: 220, museum: 120,
      movie_theater: 100, restaurant: 45, bar: 45, cafe: 45 }[p.category];
    if (group.some(q => Math.hypot((q.lat-p.lat)*111200, (q.lng-p.lng)*102000) < radius)) continue;
    group.push(p);
    groups.set(key, group);
  }
  return [...groups.values()].flat().sort((a,b) => a.name.localeCompare(b.name,"pt-BR") || a.lat - b.lat);
}

export function buildCatalog(raw: Extract, borders: Extract) {
  const districts = checked(borders);
  if (districts.length !== 96 || districts.some(d => !d.bounds || !d.members?.length || !d.tags.name)) {
    throw new Error("Faltam limites dos distritos de São Paulo.");
  }
  const entries: Destination[] = [];
  for (const e of checked(raw)) {
    const t = e.tags;
    const category = classify(t);
    const { lat, lon } = e.center ?? e;
    if (!category || !["node","way","relation"].includes(e.type) || !Number.isSafeInteger(e.id) ||
        !lat || !lon || lat < -24.02 || lat > -23.34 || lon < -46.84 || lon > -46.35) continue;
    const district = districtOf({lat, lon}, districts);
    if (!district) continue;
    const osm = e.type + "/" + e.id;
    const label = labels.get(osm);
    entries.push({
      osm, category, lat: Number(lat.toFixed(6)), lng: Number(lon.toFixed(6)),
      name: label?.name ?? clean(t.name), address: label?.address ?? address(t, district),
    });
  }
  for (const extra of curated.extra) {
    if (entries.some(p => p.category === extra.category &&
      Math.hypot((p.lat-extra.lat)*111200, (p.lng-extra.lng)*102000) < 120 &&
      normalize(p.name).split(" ")[0] === normalize(extra.name).split(" ")[0])) continue;
    entries.push({ ...extra, category: extra.category as Category });
  }
  const places = deduplicate(entries);
  const counts = Object.fromEntries(Object.keys(categories).map(c => [c,places.filter(p => p.category === c).length]));
  if (places.length < 3000 || Object.values(counts).some(n => n < 10)) {
    throw new Error("Cobertura insuficiente. O catálogo anterior foi mantido.");
  }
  return {
    attribution: "© colaboradores do OpenStreetMap • https://www.openstreetmap.org/copyright",
    license: "ODbL 1.0 • https://opendatacommons.org/licenses/odbl/1-0/",
    timestamp: raw.osm3s.timestamp_osm_base, counts, places,
  };
}
