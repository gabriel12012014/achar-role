import { GoogleError } from "../../../lib/google";
import { findPlaces, SearchError } from "../../../lib/search";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return reply({ error: "Envie uma busca em JSON." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) {
    return reply({ error: "A busca está muito longa." }, 413);
  }
  const body: unknown = await request.json().catch(() => null);
  try {
    return reply(await findPlaces(body, process.env.GOOGLE_MAPS_API_KEY?.trim()));
  } catch (err) {
    if (err instanceof SearchError) return reply({ error: err.message, field: err.field }, 422);
    if (err instanceof GoogleError) return reply({ error: err.message }, err.status);
    return reply({ error: "Ocorreu um erro ao calcular os trajetos. Tente de novo." }, 500);
  }
}
