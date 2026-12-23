import { createOriginLookup } from "./origin-lookup";
import { looksLikeStreet, searchLocal, SearchError, stationFor, streetFor, type Streets } from "./local-search";
import type { Destination } from "./model";
import type { SearchInput } from "./client";

async function readData<T>(name: string): Promise<T> {
  const res = await fetch((process.env.NEXT_PUBLIC_BASE_PATH || "") + "/" + name);
  if (!res.ok) throw new Error("Falha ao baixar " + name);
  const data = await res.blob();
  // Alguns servidores enviam Content-Encoding e o navegador já descompacta.
  const signature = new Uint8Array(await data.slice(0, 2).arrayBuffer());
  if (signature[0] === 0x1f && signature[1] === 0x8b) {
    return new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).json();
  }
  return JSON.parse(await data.text());
}

// Compartilha downloads simultâneos e permite tentar de novo após falhas de rede.
function cached<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
}

const streets = cached(() => readData<Streets>("ruas.json.gz"));
const catalog = cached(async () => {
  const { places } = await readData<{places: Destination[]}>("locais-osm.json.gz");
  return { places, lookup: createOriginLookup(places, text => !!stationFor(text)) };
});

export async function suggest(query: string) {
  return (await catalog()).lookup.suggest(query);
}

export async function search(input: SearchInput) {
  const { places, lookup } = await catalog();
  const named = (value: string) => stationFor(value) ?? lookup.resolve(value);
  const needsStreet = input.addresses.some(value => !named(value.trim()) && looksLikeStreet(value.trim()));
  const segments = needsStreet ? await streets() : undefined;
  try {
    return searchLocal(input, places, text => named(text) ?? (segments && streetFor(text, segments)));
  } catch (err) {
    if (err instanceof SearchError) return { error: err.message, field: err.field };
    throw err;
  }
}
