import type { Category, Preference, Search, Sort, Suggestion } from "./model";

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const staticPages = process.env.NEXT_PUBLIC_PAGES === "true";

export type SearchInput = {
  addresses: string[];
  category: Category;
  preference: Preference;
  limit: number;
  sort?: Sort;
  offset?: number;
};

function post(path: string, body: unknown, signal?: AbortSignal) {
  return fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal,
  });
}

export async function requestSearch(input: SearchInput): Promise<Search | {error: string; field?: number}> {
  if (staticPages) return (await import("./browser-search")).search(input);
  const res = await post("/api/search", input);
  return res.json();
}

export async function requestSuggestions(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  if (staticPages) return (await import("./browser-search")).suggest(query);
  const res = await post("/api/suggestions", { query }, signal);
  return res.ok ? res.json() : [];
}
