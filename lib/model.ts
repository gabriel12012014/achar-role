export const categories = {
  shopping_mall: "Shopping",
  park: "Parque",
  cafe: "Café",
  restaurant: "Restaurante",
  bar: "Bar",
  movie_theater: "Cinema",
  museum: "Museu",
  plaza: "Praça",
} as const;

export type Category = keyof typeof categories;
export type Preference = "only" | "prefer" | "any";
export type Point = { lat: number; lng: number };
export type RouteSegment = { mode: "walk" | "transit"; points: Point[] };
export type Origin = Point & { name: string };
export type Destination = Origin & {
  address: string;
  category: Category;
  url?: string;
  osm?: string;
  attributions?: { provider: string; providerUri?: string }[];
};
export type Trip = {
  minutes: number;
  walkMinutes: number;
  segments?: RouteSegment[];
  legs: {
    line: string;
    mode: "metro" | "monorail" | "train" | "bus" | "other";
    color: string;
    from: string;
    to: string;
    minutes: number;
  }[];
};
export type Result = { place: Destination; trips: [Trip, Trip] };
export type Sort = "suggested" | "fast" | "gap";
export const pageSize = 5;
export type Search = {
  total: number;
  available: number;
  origins: [Origin, Origin];
  results: Result[];
  source: "google" | "local";
  preference: Preference;
  partial: boolean;
};
export type Suggestion = { label: string; kind: "station" | "place" };
export function normalize(input: string) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}
