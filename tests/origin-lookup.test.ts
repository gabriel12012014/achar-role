import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { POST } from "../app/api/suggestions/route";
import { localOrigin, stationFor } from "../lib/address";
import { createOriginLookup } from "../lib/origin-lookup";
import { normalize, type Suggestion } from "../lib/model";

function place(name: string, address: string, lat: number) {
  return { name, address, lat, lng: -46.65 };
}

const isStation = (name: string) => !!stationFor(name);

test("o nome sem acento resolve o local único, mas não escolhe uma filial por acaso", () => {
  const lookup = createOriginLookup([
    place("Café Azul", "Rua A, 100", -23.55),
    place("Café Ponto", "Rua B, 54 - Santana", -23.56),
    place("Cafe Ponto", "Avenida Paulista, 459", -23.57),
  ], isStation);
  assert.equal(lookup.resolve("cafe azul")?.lat, -23.55);
  assert.equal(lookup.resolve("Café Ponto"), undefined);
  const options = lookup.suggest("cafe ponto");
  assert.equal(options.length, 2);
  assert.match(options[0].label, /Santana/);
  assert.match(options[1].label, /Paulista/);
  assert.equal(lookup.resolve(options[1].label)?.lat, -23.57);
  assert.deepEqual(lookup.suggest("café ponto paulista"), [options[1]]);
});

test("nomes de estações, endereços repetidos, genéricos ou muito extensos ainda dão partidas distintas", () => {
  const points = [
    place("Pinheiros", "Rua A, 10", -23.51),
    place("Pinheiros", "Rua A, 10", -23.52),
    place("Pinheiros", "São Paulo, SP", -23.53),
    place("Pinheiros", "Rua extensa ".repeat(30), -23.54),
    place("Estação Pinheiros", "", -23.55),
  ];
  const lookup = createOriginLookup(points, isStation);
  const options = lookup.suggest("pinheiros");
  assert.equal(options.length, points.length);
  assert.equal(new Set(options.map(s => normalize(s.label))).size, points.length);
  for (const [i, { label }] of options.entries()) {
    assert.ok(label.length <= 180);
    assert.equal(stationFor(label), undefined);
    assert.equal(lookup.resolve(label)?.lat, points[i].lat);
  }
  assert.equal(localOrigin("Pinheiros")?.name, "Estação Pinheiros");
});

test("uma filial sem endereço não toma o nome da rede para si", () => {
  const lookup = createOriginLookup([
    place("Açaí Real", "São Paulo", -23.55),
    place("Açaí Real", "Rua A, 40", -23.53),
  ], isStation);
  assert.equal(lookup.resolve("Acai Real"), undefined);
  const [first, second] = lookup.suggest("real");
  assert.equal(lookup.resolve(first.label)?.lat, -23.55);
  assert.equal(lookup.resolve(second.label)?.lat, -23.53);
});

test("busca por nome prioriza correspondências exatas e prefixos antes de limitar o retorno", () => {
  const lookup = createOriginLookup([
    ...Array.from({ length: 5000 }, (_, i) => place("Parque Teste " + i, "", -23.5)),
    place("Teste Paulista", "", -23.57),
    place("Teste", "", -23.58),
  ], isStation);
  const options = lookup.suggest("teste");
  assert.equal(options.length, 5);
  assert.equal(options[0].label, "Teste");
  assert.equal(options[1].label, "Teste Paulista");
  assert.deepEqual(lookup.suggest(""), []);
});

function setGoogle(t: TestContext, key: string) {
  const original = process.env.GOOGLE_MAPS_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = key;
  t.after(() => {
    if (original === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = original;
  });
}

function request(body: unknown, type = "application/json") {
  return POST(new Request("http://localhost/api/suggestions", {
    method: "POST", headers: { "Content-Type": type }, body: JSON.stringify(body),
  }));
}

test("o endpoint só envia rótulos locais selecionáveis e não consulta outros serviços", async t => {
  setGoogle(t, "");
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Acesso externo"));
  const response = await request({ query: "shopping" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const options: Suggestion[] = await response.json();
  assert.ok(options.length > 0 && options.length <= 5);
  for (const item of options) {
    assert.deepEqual(Object.keys(item).sort(), ["kind", "label"]);
    assert.equal(item.kind, "place");
    assert.equal(localOrigin(item.label)?.name, item.label);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("valida a consulta e omite o catálogo quando o modo Google está ativo", async t => {
  setGoogle(t, "chave-ficticia");
  assert.equal((await request({}, "text/plain")).status, 415);
  for (const query of [null, 123, {}, ["shopping"], "", "?", "A", "x".repeat(181)]) {
    assert.equal((await request({ query })).status, 422);
  }
  assert.deepEqual(await (await request({ query: "Shopping" })).json(), []);
});
