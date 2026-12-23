import assert from "node:assert/strict";
import { test } from "node:test";
import { places, counts, timestamp } from "../lib/catalog";
import { categories, type Category } from "../lib/model";
import { checked, classify, districtOf, type Extract } from "../scripts/osm";

test("só aceita uma consulta completa do Overpass, inclusive se falhar com HTTP 200", () => {
  const sample: Extract = {
    osm3s: { timestamp_osm_base: "2026-01-01T00:00:00Z" },
    elements: [
      { type: "node", id: 1, tags: { name: "Café da Estação", amenity: "cafe" } },
      { type: "count", id: 0, tags: { total: "1" } },
    ],
  };
  assert.deepEqual(checked(sample), [sample.elements[0]]);
  assert.throws(() => checked({ ...sample, remark: "runtime error" }), /incompleta/);
  assert.throws(() => checked({ ...sample, elements: sample.elements.slice(1) }), /incompleta/);
  assert.throws(() => checked({ ...sample, elements: sample.elements.slice(0, 1) }), /incompleta/);
});

test("distingue praças de parques e descarta estabelecimentos sem acesso ou sem atendimento local", () => {
  assert.equal(classify({ leisure: "park", name: "Praça das Flores" }), "plaza");
  assert.equal(classify({ place: "square", name: "Largo da Estação" }), "plaza");
  assert.equal(classify({ leisure: "park", name: "Parque das Flores" }), "park");
  assert.equal(classify({ shop: "mall", name: "Shopping da Estação" }), "shopping_mall");
  const cafe = { amenity: "cafe", name: "Café da Estação" };
  for (const reason of ["access=private", "opening_hours=closed", "delivery=only", "name=", "disused=yes"]) {
    const [key, value] = reason.split("=");
    assert.equal(classify({ ...cafe, [key]: value }), undefined);
  }
});

test("o limite de distrito considera contornos externos e exclusões internas", () => {
  const square = (n: number) => [
    {lat: n, lon: n}, {lat: n, lon: -n}, {lat: -n, lon: -n},
    {lat: -n, lon: n}, {lat: n, lon: n},
  ];
  const borders = [{
    type: "relation", id: 1, tags: {name: "Distrito"},
    bounds: {minlat: -2, maxlat: 2, minlon: -2, maxlon: 2},
    members: [{role: "inner", geometry: square(1)}, {role: "outer", geometry: square(2)}],
  }];
  assert.equal(districtOf({lat: 1.5, lon: 0}, borders), "Distrito");
  assert.equal(districtOf({lat: 0, lon: 0}, borders), undefined);
  assert.equal(districtOf({lat: 0, lon: 3}, borders), undefined);
});

test("o catálogo instalado tem referências únicas e contagens coerentes por categoria", () => {
  assert.ok(Number.isFinite(Date.parse(timestamp)));
  const ids = new Set<string>();
  for (const p of places) {
    assert.ok(p.name && p.address && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    assert.ok(Object.hasOwn(categories, p.category));
    if (!p.osm) continue;
    assert.match(p.osm, /^(node|way|relation)\/[1-9]\d*$/);
    assert.ok(!ids.has(p.osm));
    ids.add(p.osm);
  }
  assert.ok(ids.size > 3000);
  for (const category of Object.keys(categories) as Category[]) {
    assert.equal(counts[category], places.filter(p => p.category === category).length);
    assert.ok(counts[category] > 0);
  }
});
