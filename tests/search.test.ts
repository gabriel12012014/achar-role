import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/search/route";
import { localOrigin } from "../lib/address";
import { categories, pageSize, type Trip } from "../lib/model";
import { stations } from "../lib/rail";
import { findPlaces, score, SearchError } from "../lib/search";

const query = { addresses: ["Vila Madalena", "São Mateus"], category: "shopping_mall", preference: "only" };

test("aceita o nome de cada estação, com acentos ou prefixo", () => {
  for (const station of stations) {
    assert.equal(localOrigin("Estação " + station.name)?.lat, station.lat, station.name);
  }
  assert.equal(localOrigin("Metro Itaquera")?.name, "Estação Corinthians-Itaquera");
  assert.equal(localOrigin("Jardim São Paulo")?.name, "Estação Jardim São Paulo-Ayrton Senna");
});

test("localiza um endereço pelo trecho e rejeita numeração inexistente", () => {
  const masp = localOrigin("Av. Paulista, 1.578 - São Paulo, SP");
  assert.ok(masp && Math.abs(masp.lat + 23.5615) < .002 && Math.abs(masp.lng + 46.6559) < .002);
  assert.ok(localOrigin("R. 25 de Março, 1000"));
  assert.ok(localOrigin("Av. 9 de Julho, 3280"));
  assert.ok(localOrigin("Rua da Consolação, 1000"));
  assert.equal(localOrigin("Av. Paulista, 90000"), undefined);
  assert.equal(localOrigin("Rua que não existe, 50"), undefined);
});

test("compara os dois trajetos da categoria pedida e considera o monotrilho", async () => {
  const result = await findPlaces(query);
  assert.equal(result.source, "local");
  assert.ok(result.results.length);
  assert.equal(result.results[0].place.name, "Central Plaza Shopping");
  assert.ok(result.results[0].trips[1].legs.some(l => l.mode === "monorail"));
  const reversed = await findPlaces({ ...query, addresses: [...query.addresses].reverse() });
  assert.deepEqual(result.results.map(x => x.place), reversed.results.map(x => x.place));
  assert.deepEqual(result.results[0].trips, [...reversed.results[0].trips].reverse());
});

test("todas as categorias retornam apenas o tipo solicitado e em ordem de pontuação", async () => {
  for (const category of Object.keys(categories)) {
    const { results } = await findPlaces({ ...query, addresses: ["Av. Paulista, 1578", "Tatuapé"], category });
    assert.ok(results.length > 0);
    results.forEach((r,i) => {
      assert.equal(r.place.category, category);
      assert.ok(r.trips.every(t => Number.isFinite(t.minutes) && t.minutes >= 0));
      if (i) assert.ok(score(r.trips) >= score(results[i-1].trips));
    });
  }
});

test("a busca local pagina sem repetir lugares e filtra e ordena antes de paginar", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("A busca local deve funcionar sem rede"));
  const first = await findPlaces(query);
  const second = await findPlaces({ ...query, offset: pageSize });
  assert.ok(first.total > 2 * pageSize);
  assert.equal(first.total, second.total);
  const combined = [...first.results, ...second.results];
  assert.equal(new Set(combined.map(r => r.place.osm)).size, 2 * pageSize);
  assert.ok(score(first.results.at(-1)!.trips) <= score(second.results[0].trips));
  assert.deepEqual((await findPlaces({ ...query, offset: first.total })).results, []);

  const filtered = await findPlaces({ ...query, limit: 60, sort: "gap" });
  assert.equal(filtered.available, first.total);
  assert.ok(filtered.total > 0 && filtered.total < first.total);
  let previous = -1;
  for (const {trips: [a,b]} of filtered.results) {
    assert.ok(a.minutes <= 60 && b.minutes <= 60);
    const gap = Math.abs(a.minutes - b.minutes);
    assert.ok(gap >= previous);
    previous = gap;
  }
  for (const invalid of [{limit: -1}, {offset: -1}, {offset: 1.1}, {sort: "outro"}]) {
    await assert.rejects(findPlaces({ ...query, ...invalid }), SearchError);
  }
});

test("equilibra as duas viagens sem fazer os dois perderem tempo", () => {
  const trip = (minutes: number): Trip => ({ minutes, walkMinutes: 0, legs: [] });
  const balanced = score([trip(28),trip(31)]);
  assert.ok(balanced < score([trip(12),trip(45)]));
  assert.ok(balanced < score([trip(65),trip(65)]));
});

test("rejeita dados inválidos antes de usar qualquer cota e identifica a partida inválida", async () => {
  await assert.rejects(findPlaces({ ...query, category: "constructor" }, "test"), SearchError);
  await assert.rejects(findPlaces({ ...query, preference: "carro" }, "test"), SearchError);
  await assert.rejects(findPlaces({ ...query, addresses: ["Sé", "  "] }, "test"), { field: 1 });
  await assert.rejects(findPlaces({ ...query, addresses: ["local desconhecido", "Sé"] }), { field: 0 });
  const bad = await POST(new Request("http://localhost/api/search", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
  }));
  assert.equal(bad.status, 422);
  assert.equal(bad.headers.get("cache-control"), "no-store");
});

test("o modo Google limita as comparações e usa só as durações retornadas pela API", async t => {
  let nearby = 0, routes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("searchNearby")) {
      nearby++;
      return Response.json({ places: Array.from({length:12}, (_, i) => ({
        displayName: {text: "Shopping " + i}, location: {latitude:-23.57,longitude:-46.635 + i * .001},
        addressComponents: [{types:["administrative_area_level_2"],longText:"São Paulo"}],
      })) });
    }
    assert.match(url,/computeRoutes/);
    routes++;
    return Response.json({routes:[{ duration:"600s", legs:[{steps:[{travelMode:"WALK", staticDuration:"600s"}]}] }]});
  });
  const response = await findPlaces(query, "test");
  assert.equal(response.source, "google");
  assert.equal(nearby, 1);
  assert.equal(routes, 10);
  assert.equal(response.results.length, 5);
  assert.ok(response.results.every(r => r.trips.every(t => t.minutes === 10)));
});

test("a falha de uma rota do Google preserva os outros pares completos", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("searchNearby")) {
      return Response.json({ places: [1,2].map(i => ({
        displayName: {text: "Shopping " + i}, location: {latitude:-23.56,longitude:-46.65},
        addressComponents: [{types:["locality"],longText:"São Paulo"}],
      })) });
    }
    if (++calls === 1) return Response.json({}, {status: 500});
    return Response.json({routes:[{ duration:"300s", legs:[{steps:[{travelMode:"WALK", staticDuration:"300s"}]}] }]});
  });
  const response = await findPlaces(query, "test");
  assert.ok(response.partial);
  assert.equal(response.results.length, 1);
  assert.equal(response.results[0].place.name, "Shopping 2");
});
