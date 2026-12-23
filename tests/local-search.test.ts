import assert from "node:assert/strict";
import { test } from "node:test";
import {
  looksLikeStreet, searchLocal, SearchError, stationFor, streetFor, type Streets,
} from "../lib/local-search";
import type { Destination } from "../lib/model";

test("reserva a leitura das ruas para partidas com número e usa os trechos recebidos", () => {
  const streets: Streets = { "rua exemplo": [[10, 30, -2355000, -4663000]] };
  assert.equal(looksLikeStreet("Estação Vila Madalena"), false);
  assert.equal(looksLikeStreet("Rua 25 de Março"), false);
  assert.equal(looksLikeStreet("Rua 25 de Março, 1.000"), true);
  assert.equal(looksLikeStreet("R. Exemplo, 20"), true);
  assert.deepEqual(streetFor("R. Exemplo, 20", streets), {
    name: "R. Exemplo, 20", lat: -23.55, lng: -46.63,
  });
  assert.equal(streetFor("R. Exemplo, 31", streets), undefined);
});

test("a busca portátil usa apenas o catálogo e a localização fornecidos", () => {
  const cafe: Destination = {
    name: "Café de teste", category: "cafe", address: "Rua Exemplo, 20",
    lat: -23.55, lng: -46.63,
  };
  const query = { category: "cafe", preference: "only", addresses: ["Itaquera", "Sé"] };
  const result = searchLocal(query, [cafe], stationFor);
  assert.equal(result.total, 1);
  assert.deepEqual(result.results[0].place, cafe);
  const [byRail, onFoot] = result.results[0].trips;
  assert.ok(byRail.segments?.some(s => s.mode === "transit"));
  const { lat, lng } = result.origins[1];
  const destination = { lat: cafe.lat, lng: cafe.lng };
  assert.deepEqual(byRail.segments?.at(-1)?.points.at(-1), destination);
  assert.deepEqual(onFoot.segments, [{ mode: "walk", points: [{ lat, lng }, destination] }]);
  assert.equal(searchLocal(query, [], stationFor).total, 0);
  const invalid = { ...query, addresses: ["Sé", "São Paulo"] };
  assert.throws(() => searchLocal(invalid, [cafe], stationFor),
    err => err instanceof SearchError && err.field === 1);
});
