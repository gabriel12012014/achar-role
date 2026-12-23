import { originLookup } from "../../../lib/address";
import { normalize } from "../../../lib/model";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return reply({ error: "Envie a consulta em JSON." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) {
    return reply({ error: "Consulta muito longa." }, 413);
  }
  const body = await request.json().catch(() => null);
  const query = body?.query;
  if (typeof query !== "string" || query.length > 180 || normalize(query).length < 2) {
    return reply({ error: "Digite de 2 a 180 caracteres." }, 422);
  }
  if (process.env.GOOGLE_MAPS_API_KEY?.trim()) return reply([]);
  return reply(originLookup().suggest(query));
}
