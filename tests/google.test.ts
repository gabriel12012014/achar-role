import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { GoogleError, googleGeocode, googlePlaces, googleRoute } from "../lib/google";

const key = "fake-key";
const origin = { lat: -23.56, lng: -46.65 };
const destination = { lat: -23.55, lng: -46.64 };
const location = { latitude: origin.lat, longitude: origin.lng };
const addressComponents = [{ types: ["administrative_area_level_2"], longText: "São Paulo" }];

function respond(t: TestContext, payload: object, status = 200) {
  const requests: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push(new Request(url, init));
    return Response.json(payload, { status });
  });
  return requests;
}

test("geocodifica no município de São Paulo, com chave só no cabeçalho", async t => {
  const requests = respond(t, { results: [
    { location, addressComponents: [{ types: ["administrative_area_level_1"], longText: "São Paulo" }] },
    { location, addressComponents, formattedAddress: "Rua A, 10" },
  ] });
  const point = await googleGeocode("Rua A 10/B", key);
  assert.deepEqual(point, { name: "Rua A, 10", ...origin });
  assert.match(requests[0].url, /\/v4\/geocode\/address\/Rua%20A%2010%2FB/);
  assert.doesNotMatch(requests[0].url, /fake-key/);
  assert.equal(requests[0].headers.get("X-Goog-Api-Key"), key);
});

test("recusa resultado impreciso que só aponta para a cidade", async t => {
  respond(t, { results: [{ location, addressComponents, types: ["locality", "political"] }] });
  await assert.rejects(googleGeocode("xxxxxx", key), { status: 422 });
});

test("busca apenas a categoria escolhida, sem campos Enterprise e sem locais fechados ou de outros municípios", async t => {
  const place = {
    location, addressComponents, displayName: { text: "Shopping de teste" },
    formattedAddress: "Rua A, 10", googleMapsUri: "https://maps.google.com/",
    attributions: [{ provider: "Exemplo", providerUri: "https://example.org/" }],
  };
  const requests = respond(t, { places: [
    place,
    { ...place, businessStatus: "CLOSED_PERMANENTLY" },
    { ...place, addressComponents: [{ types: ["administrative_area_level_2"], longText: "Osasco" }] },
  ] });
  const results = await googlePlaces(origin, 3300, "shopping_mall", key);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].attributions, place.attributions);
  assert.equal(results[0].url, place.googleMapsUri);
  const request = await requests[0].json();
  assert.deepEqual(request.includedTypes, ["shopping_mall"]);
  assert.deepEqual(request.locationRestriction, { circle: { center: location, radius: 3300 } });
  assert.doesNotMatch(requests[0].headers.get("X-Goog-FieldMask")!, /rating|[Oo]peningHours|\*/);
});

const walk = { travelMode: "WALK", staticDuration: "120s" };
function transit(type: string, name: string, times: object = {}) {
  return {
    travelMode: "TRANSIT",
    staticDuration: "300s",
    transitDetails: {
      transitLine: { vehicle: { type }, name, color: "d0c0aa" },
      stopDetails: { departureStop: { name: "A" }, arrivalStop: { name: "B" }, ...times },
    },
  };
}
function route(minutes: number, ...steps: object[]) {
  return { duration: minutes * 60 + "s", legs: [{ steps }] };
}
const bus = transit("BUS", "875A");
const metro = transit("SUBWAY", "Linha 3 • Vermelha");

test("preferência decide entre trilhos e ônibus nas alternativas da mesma consulta", async t => {
  const requests = respond(t, { routes: [route(7, bus), route(12, walk, metro)] });
  const preferred = await googleRoute(origin, destination, "prefer", key);
  const fast = await googleRoute(origin, destination, "any", key);
  assert.equal(preferred?.minutes, 12);
  assert.equal(preferred?.walkMinutes, 2);
  assert.equal(preferred?.legs[0].mode, "metro");
  assert.equal(fast?.legs[0].mode, "bus");
  const request = await requests[0].json();
  assert.equal(request.travelMode, "TRANSIT");
  assert.ok(request.computeAlternativeRoutes);
  assert.deepEqual(request.transitPreferences.allowedTravelModes, ["RAIL"]);
  assert.equal((await requests[1].json()).transitPreferences, undefined);
});

test("desenha as etapas da alternativa escolhida, em ordem e com as coordenadas do GeoJSON invertidas", async t => {
  const previous = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
    else process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY = previous;
  });
  const station = { lat: -23.558, lng: -46.649 };
  const via = { lat: -23.552, lng: -46.643 };
  const polyline = (...points: typeof origin[]) => ({
    geoJsonLinestring: { type: "LineString", coordinates: points.map(p => [p.lng, p.lat]) },
  });
  const requests = respond(t, { routes: [route(6, bus), route(10,
    { ...walk, polyline: polyline(origin, station) },
    { ...metro, polyline: polyline(station, via, destination) },
  )] });
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY = "browser-key";
  const trip = await googleRoute(origin, destination, "prefer", key);
  assert.deepEqual(trip?.segments, [
    { mode: "walk", points: [origin, station] },
    { mode: "transit", points: [station, via, destination] },
  ]);
  assert.equal(requests[0].headers.get("X-Goog-Api-Key"), key);
  assert.match(requests[0].headers.get("X-Goog-FieldMask")!, /routes\.legs\.steps\.polyline\.geoJsonLinestring/);
  assert.equal((await requests[0].json()).polylineEncoding, "GEO_JSON_LINESTRING");
  delete process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
  await googleRoute(origin, destination, "prefer", key);
  assert.doesNotMatch(requests[1].headers.get("X-Goog-FieldMask")!, /polyline/);
  assert.equal((await requests[1].json()).polylineEncoding, undefined);
});

test("uma geometria incompleta preserva o itinerário sem desenhar apenas parte dele", async t => {
  respond(t, { routes: [route(10, walk, {
    ...metro, polyline: { geoJsonLinestring: { coordinates: [[-46.64, -23.56], [-46.65, -23.55]] } },
  })] });
  const trip = await googleRoute(origin, destination, "prefer", key);
  assert.equal(trip?.segments, undefined);
  assert.equal(trip?.minutes, 10);
  assert.equal(trip?.legs[0].mode, "metro");
});

test("só trilhos descarta até trechos curtos de ônibus ou transporte desconhecido", async t => {
  respond(t, { routes: [
    route(15, metro, walk, bus), route(14, transit("OTHER", "15-Prata")), route(13, {}),
  ] });
  assert.equal(await googleRoute(origin, destination, "only", key), null);
});

test("reconhece trem e monotrilho, incluindo esperas e caminhada sem duplicar duração", async t => {
  const start = Date.now();
  t.mock.method(Date, "now", () => start);
  const time = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
  respond(t, { routes: [route(18,
    walk,
    transit("COMMUTER_TRAIN", "Linha 10", { departureTime: time(4), arrivalTime: time(9) }),
    transit("MONORAIL", "Linha 15", { departureTime: time(15), arrivalTime: time(20) }),
    walk,
  )] });
  const trip = await googleRoute(origin, destination, "only", key);
  assert.equal(trip?.minutes, 22);
  assert.equal(trip?.walkMinutes, 4);
  assert.deepEqual(trip?.legs.map(l => l.mode), ["train", "monorail"]);
  assert.equal(trip?.legs[1].color, "#d0c0aa");
});

test("ausência de itinerário não se confunde com falha do serviço", async t => {
  respond(t, {});
  assert.equal(await googleRoute(origin, destination, "prefer", key), null);
});

for (const [http, status] of [[403, 503], [429, 429], [500, 502]]) {
  test("trata HTTP " + http + " sem repassar mensagens privadas", async t => {
    respond(t, { error: { message: key } }, http);
    await assert.rejects(googleGeocode("Rua A, 10", key), error =>
      error instanceof GoogleError && error.status === status && !error.message.includes(key));
  });
}

test("transforma timeout em erro seguro", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new DOMException(key, "TimeoutError"); });
  await assert.rejects(googleRoute(origin, destination, "any", key), { status: 504 });
});
