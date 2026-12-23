import { strict as assert } from "node:assert";
import test from "node:test";
import { railRoute, railRoutesFrom, stations } from "../lib/rail";
import { services } from "../lib/rail-data";
import { railPath, sharedTracks } from "../lib/route-path";

function station(name: string) {
  const match = stations.find(item => item.name === name);
  assert.ok(match, name);
  return match;
}

function route(a: string, b: string) {
  const trip = railRoute(station(a), station(b));
  assert.ok(trip);
  return trip;
}

test("cada estação é única e está conectada à rede", () => {
  assert.equal(stations.length, new Set(stations.map(s => s.name)).size);
  assert.equal(stations.length, new Set(stations.map(s => [s.lat, s.lng].join())).size);
  for (const service of services) {
    for (const [name, lat, lng] of service.stops) {
      assert.deepEqual(station(name), {name, lat, lng});
    }
  }
  for (const { name } of stations) {
    const { minutes, walkMinutes, legs } = route(name, "Sé");
    assert.ok(Number.isInteger(minutes) && walkMinutes >= 0);
    assert.equal(minutes, walkMinutes + legs.reduce((sum, leg) => sum + leg.minutes, 0));
    assert.ok(legs.every(leg => leg.from !== leg.to && leg.minutes > 0));
  }
});

test("passa pelo monotrilho Prata e faz a baldeação em Vila Prudente", () => {
  const trip = route("Jardim Colonial", "Tamanduateí");
  assert.deepEqual(trip.legs.map(l => l.mode), ["monorail", "metro"]);
  assert.equal(trip.legs[0].to, "Vila Prudente");
  assert.equal(trip.legs[1].from, "Vila Prudente");
  assert.ok(trip.walkMinutes > 0);
});

test("distingue o ramal de Washington Luís do trecho até Congonhas", () => {
  const { legs } = route("Washington Luís", "Aeroporto de Congonhas");
  assert.equal(legs.length, 2);
  assert.equal(legs[0].to, "Brooklin Paulista");
  assert.equal(legs[1].from, "Brooklin Paulista");
  assert.ok(legs.every(l => l.mode === "monorail"));
});

test("liga as estações Paulista e Consolação apesar dos nomes diferentes", () => {
  const { legs } = route("Vila Madalena", "Vila Sônia");
  assert.equal(legs[0].to, "Consolação");
  assert.equal(legs[1].from, "Paulista");
});

test("traça as paradas na ordem da viagem, com acesso, baldeação e saída a pé", () => {
  function point(name: string) {
    const { lat, lng } = station(name);
    return { lat, lng };
  }
  const from = point("Vila Madalena"), to = point("Vila Sônia");
  from.lat += .001;
  to.lat -= .001;
  const lookup = railRoutesFrom(from);
  const trip = lookup(to, true);
  assert.ok(trip?.segments);
  const { segments, ...times } = trip;
  assert.deepEqual(times, lookup(to));
  assert.deepEqual(segments.map(s => s.mode), ["walk", "transit", "walk", "transit", "walk"]);
  assert.deepEqual(segments[0].points, [from, point("Vila Madalena")]);
  assert.deepEqual(segments[1].points, ["Vila Madalena", "Sumaré", "Clínicas", "Consolação"].map(point));
  assert.deepEqual(segments[2].points, ["Consolação", "Paulista"].map(point));
  assert.deepEqual(segments[4].points, [point("Vila Sônia"), to]);
  assert.deepEqual(railRoutesFrom(to)(from, true)?.segments,
    segments.toReversed().map(s => ({ mode: s.mode, points: s.points.toReversed() })));
});

test("omite deslocamentos nulos no mapa, inclusive nas trocas na mesma estação", () => {
  const from = station("Jardim Colonial");
  const lookup = railRoutesFrom(from);
  assert.deepEqual(lookup(from, true)?.segments, []);
  const trip = lookup(station("Tamanduateí"), true);
  assert.deepEqual(trip?.segments?.map(s => s.mode), ["transit", "transit"]);
});

test("o traçado segue as curvas das vias nos dois sentidos e mantém cada estação", () => {
  const stops = ["Vila Madalena", "Sumaré", "Clínicas"].map(station);
  const path = railPath(stops);
  assert.ok(path.length > stops.length);
  assert.equal(path[0], stops[0]);
  assert.ok(path.includes(stops[1]));
  assert.equal(path.at(-1), stops[2]);
  assert.deepEqual(railPath(stops.toReversed()), path.toReversed());
  assert.deepEqual(railPath(stops), path);
  const unknown = [station("Sé"), station("Jundiaí")];
  assert.deepEqual(railPath(unknown), unknown);
});

test("as cores se alternam somente no trecho em trilhos compartilhado", () => {
  const to = station("Consolação");
  const a = railRoutesFrom(station("Vila Madalena"))(to, true)!;
  const b = railRoutesFrom(station("Sumaré"))(to, true)!;
  assert.equal(sharedTracks([a, b]).length, 2);
  const c = railRoutesFrom(station("Paraíso"))(to, true)!;
  assert.deepEqual(sharedTracks([a, c]), []);
});

test("leva em conta trens tanto na zona leste quanto na zona oeste", () => {
  const trip = route("Corinthians-Itaquera", "Pinheiros");
  assert.deepEqual(trip.legs.map(l => l.mode), ["train", "metro"]);
  assert.equal(trip.legs[0].to, "Luz");
  assert.equal(trip.minutes, route("Pinheiros", "Corinthians-Itaquera").minutes);
  assert.equal(route("Osasco", "Pinheiros").legs[0].line, "Linha 9 • Esmeralda");
});

test("inclui acesso e saída a pé e dispensa o embarque em distâncias curtas", () => {
  const a = station("Tucuruvi");
  const b = station("Jabaquara");
  const nearA = { ...a, lat: a.lat + 0.001 };
  const nearB = { ...b, lat: b.lat - 0.001 };
  assert.deepEqual(railRoute(a, a), { minutes: 0, walkMinutes: 0, legs: [] });
  assert.deepEqual(railRoute(a, nearA), { minutes: 2, walkMinutes: 2, legs: [] });
  const full = railRoute(nearA, nearB);
  assert.equal(full?.walkMinutes, 4);
  assert.equal(full?.minutes, route(a.name, b.name).minutes + 4);
});

test("rejeita pontos sem acesso a estações ou coordenadas inválidas", () => {
  const outside = { lat: -23.86, lng: -46.65 };
  const city = station("Santana");
  assert.equal(railRoute(outside, city), null);
  assert.equal(railRoute(city, outside), null);
  assert.equal(railRoute(city, {lat: NaN, lng: 0}), null);
});

test("reutiliza a rede por partida e mantém os roteiros de cada destino independentes", () => {
  const east = railRoutesFrom(station("Corinthians-Itaquera"));
  const west = railRoutesFrom(station("Pinheiros"));
  const center = station("Luz");
  const toCenter = east(center);
  assert.ok(toCenter);
  assert.equal(toCenter.legs[0].mode, "train");
  assert.equal(west(center)?.legs[0].mode, "metro");
  assert.equal(east(station("Pinheiros"))?.legs.length, 2);
  assert.equal(east(station("Corinthians-Itaquera"))?.minutes, 0);
  assert.deepEqual(east(center), toCenter);
  assert.notEqual(east(center)?.legs, toCenter.legs);
});

test("filtra o raio de caminhada exato mesmo em células vizinhas", () => {
  const { lat, lng } = station("Jundiaí");
  const near = { lat: lat + 2.49 / 111.2, lng };
  const far = { lat: lat + 2.51 / 111.2, lng };
  const fromCity = railRoutesFrom(station("Palmeiras-Barra Funda"));
  assert.equal(fromCity(near)?.legs.at(-1)?.to, "Jundiaí");
  assert.equal(fromCity(far), null);
  assert.equal(railRoutesFrom(near)(far), null);
  assert.equal(railRoutesFrom(far)(near), null);
});
