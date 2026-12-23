import type { Point, RouteSegment, Trip } from "./model";

// Cliente de servidor. A chave fica fora de URLs e mensagens públicas.
type LatLng = { latitude: number; longitude: number };
type Attribution = { provider: string; providerUri?: string };
type LocationResult = {
  location?: LatLng;
  formattedAddress?: string;
  addressComponents?: { types: string[]; longText: string }[];
  types?: string[];
};
type PlaceResult = LocationResult & {
  displayName?: { text?: string };
  businessStatus?: string;
  googleMapsUri?: string;
  attributions?: Attribution[];
};

export class GoogleError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GoogleError";
    this.status = status;
  }
}

async function request<T>(url: string, key: string, fields: string, body?: object): Promise<T> {
  const signal = AbortSignal.timeout(10_000);
  try {
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": fields,
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal,
    });
    if (!res.ok) {
      const error = (await res.json().catch(() => null))?.error;
      if (res.status === 429 || error?.status === "RESOURCE_EXHAUSTED") {
        throw new GoogleError(429, "A cota de consultas do Google Maps acabou. Tente novamente mais tarde.");
      }
      if (res.status === 401 || res.status === 403 ||
          error?.details?.some((d: { reason?: string }) => d.reason?.startsWith("API_KEY_"))) {
        throw new GoogleError(503, "O Google Maps recusou o acesso. Confira a chave e as APIs ativadas.");
      }
      throw new GoogleError(502, "O Google Maps não conseguiu processar a consulta. Tente novamente.");
    }
    return await res.json();
  } catch (error) {
    if (error instanceof GoogleError) throw error;
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
      throw new GoogleError(504, "O Google Maps demorou para responder. Tente novamente.");
    }
    throw new GoogleError(502, "Não foi possível consultar o Google Maps. Tente novamente.");
  }
}

function coordinates({ lat, lng }: Point): LatLng {
  return { latitude: lat, longitude: lng };
}

// O estado também se chama São Paulo. Só o componente municipal confirma a cidade.
function inCity<T extends LocationResult>(result: T): result is T & { location: LatLng } {
  const { location, addressComponents } = result;
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) return false;
  const city = addressComponents?.find(c => c.types.includes("administrative_area_level_2"))
    ?? addressComponents?.find(c => c.types.includes("locality"));
  return !!city && /^s[ãa]o paulo$/i.test(city.longText)
    && location.latitude >= -24.02 && location.latitude <= -23.34
    && location.longitude >= -46.84 && location.longitude <= -46.35;
}

export async function googleGeocode(input: string, key: string) {
  const address = input.trim();
  const qualified = /\bs[ãa]o paulo\b/i.test(address) ? address : address + ", São Paulo, SP";
  const response = await request<{ results?: LocationResult[] }>(
    "https://geocode.googleapis.com/v4/geocode/address/" + encodeURIComponent(qualified) +
      "?languageCode=pt-BR&regionCode=BR",
    key, "results.location,results.formattedAddress,results.addressComponents,results.types",
  );
  for (const result of response.results ?? []) {
    if (!inCity(result)) continue;
    if (result.types?.some(t => ["country", "administrative_area_level_1", "administrative_area_level_2", "locality"].includes(t))) continue;
    return { name: result.formattedAddress || address, lat: result.location.latitude, lng: result.location.longitude };
  }
  throw new GoogleError(422, "Não encontrei esse endereço na cidade de São Paulo. Confira a rua, o número e o bairro.");
}

function link(url?: string) {
  return url && /^https?:\/\//i.test(url) ? url : undefined;
}

export async function googlePlaces<T extends string>(center: Point, radius: number, category: T, key: string) {
  const data = await request<{ places?: PlaceResult[] }>(
    "https://places.googleapis.com/v1/places:searchNearby", key,
    "places.displayName,places.formattedAddress,places.location,places.addressComponents," +
      "places.businessStatus,places.googleMapsUri,places.attributions",
    {
      languageCode: "pt-BR",
      regionCode: "BR",
      includedTypes: [category],
      maxResultCount: 20,
      locationRestriction: { circle: { center: coordinates(center), radius } },
    },
  );
  return (data.places ?? []).flatMap(p => {
    if (!inCity(p) || !p.displayName?.text || (p.businessStatus && p.businessStatus !== "OPERATIONAL")) return [];
    return [{
      name: p.displayName.text,
      address: p.formattedAddress ?? "",
      lat: p.location.latitude,
      lng: p.location.longitude,
      category,
      url: link(p.googleMapsUri),
      attributions: p.attributions?.map(a => ({ provider: a.provider, providerUri: link(a.providerUri) })),
    }];
  });
}

type Mode = Trip["legs"][number]["mode"];
type Step = {
  travelMode?: string;
  staticDuration?: string;
  polyline?: { geoJsonLinestring?: { coordinates?: [number, number][] } };
  transitDetails?: {
    transitLine?: { name?: string; nameShort?: string; color?: string; vehicle?: { type?: string } };
    stopDetails?: {
      departureStop?: { name?: string };
      arrivalStop?: { name?: string };
      departureTime?: string;
      arrivalTime?: string;
    };
  };
};
type Route = { duration?: string; legs?: { steps?: Step[] }[] };

function modeFor(vehicle: string, name: string): Mode {
  if (["BUS", "INTERCITY_BUS", "TROLLEYBUS", "SHARE_TAXI"].includes(vehicle)) return "bus";
  if (vehicle === "MONORAIL") return "monorail";
  const subway = ["SUBWAY", "METRO_RAIL"].includes(vehicle);
  const train = ["RAIL", "COMMUTER_TRAIN", "HEAVY_RAIL", "TRAM", "LONG_DISTANCE_TRAIN", "HIGH_SPEED_TRAIN"].includes(vehicle);
  if (!subway && !train) return "other";
  // A Linha 15 pode aparecer na categoria geral de metrô da operadora.
  if (/monotrilho|\b15[\s•–-]*prata\b|\b17[\s•–-]*ouro\b/i.test(name)) return "monorail";
  return subway ? "metro" : "train";
}

function lineName(mode: Mode, short?: string, full?: string) {
  if (mode === "bus" && short) return short;
  if (!short || full?.includes(short)) return full || "Transporte público";
  const label = /^\d+$/.test(short) ? "Linha " + short : short;
  return full ? label + " • " + full : label;
}

function seconds(duration?: string) {
  return duration && /^\d+(?:\.\d+)?s$/.test(duration) ? Number.parseFloat(duration) : 0;
}

function parseRoute(route: Route, start: number): Trip | null {
  const steps = route.legs?.flatMap(leg => leg.steps ?? []);
  const duration = seconds(route.duration);
  if (!duration || !steps?.length) return null;
  const legs: Trip["legs"] = [];
  const segments: RouteSegment[] = [];
  let walking = 0;
  let elapsed = 0;

  for (const step of steps) {
    const path = step.polyline?.geoJsonLinestring?.coordinates;
    if (Array.isArray(path) && path.length >= 2 && path.every(p => Array.isArray(p)
      && Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 && Number.isFinite(p[1]) && Math.abs(p[1]) <= 90)) {
      segments.push({
        mode: step.travelMode === "WALK" ? "walk" : "transit",
        points: path.map(([lng, lat]) => ({ lat, lng })),
      });
    }
    const time = seconds(step.staticDuration);
    if (step.travelMode === "WALK") {
      walking += time;
      elapsed += time;
      continue;
    }
    if (step.travelMode !== "TRANSIT") return null;
    const line = step.transitDetails?.transitLine;
    const stops = step.transitDetails?.stopDetails;
    if (!line || !stops) return null;
    const mode = modeFor(line.vehicle?.type ?? "", [line.nameShort, line.name].join(" "));
    const color = line.color?.replace(/^#/, "");
    const departure = Date.parse(stops.departureTime ?? "");
    const arrival = Date.parse(stops.arrivalTime ?? "");
    const ride = arrival > departure ? (arrival - departure) / 1000 : time;
    if (Number.isFinite(departure)) elapsed = Math.max(elapsed, (departure - start) / 1000);
    elapsed += ride;

    legs.push({
      mode,
      line: lineName(mode, line.nameShort, line.name),
      color: color && /^[a-f\d]{6}$/i.test(color) ? "#" + color : "#514574",
      from: stops.departureStop?.name ?? "Embarque",
      to: stops.arrivalStop?.name ?? "Desembarque",
      minutes: Math.round(ride / 60),
    });
  }

  // A duração do itinerário pode começar depois de agora. Horários absolutos
  // incluem a espera inicial e as baldeações sem somá-las em duplicidade.
  return {
    minutes: Math.ceil(Math.max(duration, elapsed) / 60),
    walkMinutes: Math.round(walking / 60),
    legs,
    // Se faltar o desenho de uma etapa, preserve os tempos sem exibir uma rota incompleta.
    ...(segments.length === steps.length && { segments }),
  };
}

function priority(trip: Trip) {
  const railCount = trip.legs.filter(l => l.mode !== "bus" && l.mode !== "other").length;
  if (railCount === trip.legs.length) return 0;
  return railCount ? 1 : 2;
}

export async function googleRoute(
  from: Point, to: Point, preference: "prefer" | "only" | "any", key: string,
): Promise<Trip | null> {
  const start = Date.now();
  const withMap = !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY?.trim();
  const data = await request<{ routes?: Route[] }>(
    "https://routes.googleapis.com/directions/v2:computeRoutes", key,
    "routes.duration,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.transitDetails" +
      (withMap ? ",routes.legs.steps.polyline.geoJsonLinestring" : ""),
    {
      origin: { location: { latLng: coordinates(from) } },
      destination: { location: { latLng: coordinates(to) } },
      travelMode: "TRANSIT",
      ...(withMap && { polylineEncoding: "GEO_JSON_LINESTRING" }),
      languageCode: "pt-BR",
      computeAlternativeRoutes: true,
      ...(preference !== "any" && { transitPreferences: { allowedTravelModes: ["RAIL"] } }),
    },
  );
  // O filtro do Google é uma preferência. Mesmo com RAIL podem vir trechos de ônibus.
  const routes = (data.routes ?? []).map(route => parseRoute(route, start))
    .filter((trip): trip is Trip => !!trip && (preference !== "only" || priority(trip) === 0));
  routes.sort((a, b) => (preference === "prefer" ? priority(a) - priority(b) : 0) || a.minutes - b.minutes);
  return routes[0] ?? null;
}
