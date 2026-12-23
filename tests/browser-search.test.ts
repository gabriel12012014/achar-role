import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { search, suggest } from "../lib/browser-search";
import type { SearchInput } from "../lib/client";
import { findPlaces } from "../lib/search";

test("Pages resolve estações e ruas sem enviar as partidas e só baixa cada base quando precisa", async t => {
  const files: string[] = [];
  t.mock.method(globalThis, "fetch", async (path: string, init?: RequestInit) => {
    assert.equal(init, undefined);
    files.push(path);
    if (files.length === 1) return new Response(null, { status: 503 });
    if (path === "/locais-osm.json.gz") return new Response(readFileSync("public/locais-osm.json.gz"));
    if (path === "/ruas.json.gz") return new Response(gunzipSync(readFileSync("data/ruas.json.gz")));
    assert.fail("Caminho inesperado " + path);
  });
  await assert.rejects(suggest("café"), /Falha ao baixar/);
  // A próxima chamada ao catálogo deve ter sucesso, mesmo após uma falha.
  const input: SearchInput = {
    addresses: ["Vila Madalena", "São Mateus"],
    category: "shopping_mall", preference: "only", limit: 0,
  };
  const [options, result] = await Promise.all([suggest("Starbucks"), search(input)]);
  assert.ok(options.length);
  assert.deepEqual(result, await findPlaces(input));
  assert.deepEqual(files, ["/locais-osm.json.gz", "/locais-osm.json.gz"]);
  const street = { ...input, addresses: ["Av. Paulista, 1578", "Rua 25 de Março, 1000"] };
  assert.deepEqual(await search(street), await findPlaces(street));
  await search({ ...street, offset: 5 });
  assert.deepEqual(files, ["/locais-osm.json.gz", "/locais-osm.json.gz", "/ruas.json.gz"]);
  const error = await search({ ...input, addresses: ["Sé", "lugar desconhecido"] });
  assert.ok("error" in error && error.field === 1);
});
