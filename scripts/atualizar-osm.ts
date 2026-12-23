import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { buildCatalog, queries, type Extract } from "./osm";

const target = resolve("public/locais-osm.json.gz");

async function download(query: string): Promise<Extract> {
  const url = new URL("https://overpass-api.de/api/interpreter");
  url.searchParams.set("data", query);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      headers: { "User-Agent": "AcharRole/1.0 (Sao Paulo local catalog)" },
      signal: AbortSignal.timeout(150_000),
    });
    if (res.ok) return res.json();
    if (![429, 502, 503, 504].includes(res.status) || attempt === 2) {
      throw new Error("Overpass HTTP " + res.status);
    }
    const seconds = Math.max(15 * (attempt + 1), Number(res.headers.get("retry-after")) || 0);
    await new Promise(resolve => setTimeout(resolve, seconds * 1000));
  }
  throw new Error("Servidor indisponível.");
}

async function update() {
  const old = existsSync(target) ? JSON.parse(gunzipSync(readFileSync(target)).toString()) : null;
  if (old && process.argv.includes("--se-necessario") && Date.now() - Date.parse(old.timestamp) < 30 * 86400000) {
    console.log("A base foi atualizada há menos de 30 dias.");
    return;
  }
  console.log("Consultando os lugares e distritos de São Paulo no OpenStreetMap…");
  const raw = await download(queries.places);
  const borders = await download(queries.districts);
  const catalog = buildCatalog(raw, borders);
  if (old && (Date.parse(catalog.timestamp) < Date.parse(old.timestamp) ||
      Object.entries(catalog.counts).some(([key, n]) => n < old.counts[key] * 0.75))) {
    throw new Error("Dados antigos ou queda inesperada na cobertura de uma categoria. Confira a consulta.");
  }
  const temp = target + "." + process.pid + ".tmp";
  writeFileSync(temp, gzipSync(JSON.stringify(catalog), {level: 9}));
  renameSync(temp, target);
  console.table(catalog.counts);
  console.log(catalog.places.length, "locais. Base em", catalog.timestamp);
}

update().catch(err => {
  console.error("Falha na atualização. Nenhum catálogo foi substituído.", err);
  process.exitCode = 1;
});
