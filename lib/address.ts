import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { places } from "./catalog";
import { looksLikeStreet, stationFor, streetFor, type Streets } from "./local-address";
import type { Origin } from "./model";
import { createOriginLookup } from "./origin-lookup";

export { stationFor };

let streets: Streets | undefined;
function loadStreets() {
  if (!streets) {
    const source = readFileSync(join(process.cwd(), "data/ruas.json.gz"));
    streets = JSON.parse(gunzipSync(source).toString()) as Streets;
  }
  return streets;
}

let lookup: ReturnType<typeof createOriginLookup> | undefined;
export function originLookup() {
  return lookup ??= createOriginLookup(places, text => !!stationFor(text));
}

export function localOrigin(input: string): Origin | undefined {
  return stationFor(input) ?? originLookup().resolve(input) ??
    (looksLikeStreet(input) ? streetFor(input, loadStreets()) : undefined);
}
