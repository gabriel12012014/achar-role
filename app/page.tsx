import { connection } from "next/server";
import { stations } from "../lib/rail";
import { places, timestamp } from "../lib/catalog";
import Planner from "./planner";

export default async function Home() {
  const pages = process.env.NEXT_PUBLIC_PAGES === "true";
  if (!pages) await connection();
  const google = !pages && Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
  return <Planner google={google} catalogSize={places.length} catalogDate={timestamp.slice(0,10).split("-").reverse().join("/")} suggestions={stations.map(s => ({
    label: "Estação " + s.name, kind: "station",
  }))} />;
}
