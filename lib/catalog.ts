import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Category, Destination } from "./model";

// Dados locais © colaboradores do OpenStreetMap, ODbL 1.0. Veja docs/locais.md.
// A base fica no servidor e pode ser baixada separadamente pelos usuários.
type Catalog = {
  timestamp: string;
  counts: Record<Category, number>;
  places: Destination[];
};

const file = join(process.cwd(), "public/locais-osm.json.gz");
const catalog: Catalog = JSON.parse(gunzipSync(readFileSync(file)).toString());
export const { places, counts, timestamp } = catalog;
