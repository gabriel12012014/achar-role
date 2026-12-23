import { useState } from "react";
import { requestSearch } from "../lib/client";
import { ArrowLeft, ArrowUpRight, BusFront, ChevronDown, Footprints, TrainFront, TrainFrontTunnel, TramFront, Route, MapPin } from "lucide-react";
import { type Category, type Origin, type Result, type Search, type Trip, type Sort, categories } from "../lib/model";
import { CategoryIcon, Pin } from "./art";

const vehicles = {
  metro: ["Metrô", TrainFrontTunnel],
  train: ["Trem", TrainFront],
  monorail: ["Monotrilho", TramFront],
  bus: ["Ônibus", BusFront],
  other: ["Transporte público", Route],
} as const;
const difference = ({ trips: [a, b] }: Result) => Math.abs(a.minutes - b.minutes);
const slowest = ({ trips: [a, b] }: Result) => Math.max(a.minutes, b.minutes);

function routeLink(origin: Origin, destination: Origin) {
  const params = new URLSearchParams({
    api: "1", origin: origin.lat + "," + origin.lng,
    destination: destination.lat + "," + destination.lng,
    travelmode: "transit",
  });
  return "https://www.google.com/maps/dir/?" + params;
}

function Itinerary({ trip, index, origin, place }: { trip: Trip; index: number; origin: Origin; place: Origin }) {
  return <section className="itinerary">
    <h4>Pessoa {index + 1} · {trip.minutes} min</h4>
    <p>{origin.name}</p>
    {trip.legs.map(({ from, to, color, line, minutes, mode }, i) => {
      const [type, Icon] = vehicles[mode];
      return <div className="leg" key={i} style={{ borderColor: color }}>
        <strong><Icon size={16}/>{type} · {line}</strong>
        <p>{from} → {to} · {minutes} min</p>
      </div>;
    })}
    <div className="walking"><Footprints size={16}/>{trip.walkMinutes} min a pé no total</div>
    <a href={routeLink(origin, place)} target="_blank" rel="noreferrer">Ver trajeto no Maps <ArrowUpRight size={16}/></a>
  </section>;
}

function PlaceCard({ result, search, recommended }: {result: Result; search: Search; recommended: boolean}) {
  const { place, trips } = result;
  const diff = difference(result);
  const url = place.osm ? "https://www.openstreetmap.org/" + place.osm : place.url ?? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(place.name + ", " + place.address + ", São Paulo");
  return <article className="result surface">
    <div className="place">
      <CategoryIcon category={place.category}/>
      <div>
        {recommended && <span className="recommended">Nossa sugestão</span>}
        <h3><a href={url} title={place.osm ? "Abrir no OpenStreetMap" : "Abrir no Google Maps"} target="_blank" rel="noreferrer">{place.name} <ArrowUpRight size={17}/></a></h3>
        <p>{place.address}</p>
        {place.attributions?.map((attr, i) => <small key={i}> {attr.providerUri ? <a href={attr.providerUri} target="_blank" rel="noreferrer">{attr.provider}</a> : attr.provider}</small>)}
      </div>
    </div>
    <div className="times">
      {trips.map((trip, i) => <div key={i}>
        <span><Pin second={!!i}/> Pessoa {i+1}</span>
        <b>{trip.minutes} min</b>
        <small>{Array.from(new Set(trip.legs.map(leg => vehicles[leg.mode][0]))).join(" + ") || "A pé"}</small>
      </div>)}
    </div>
    <details>
      <summary>
        <span>{diff ? diff + " min de diferença" : "Mesmo tempo de viagem"}</span>
        <b><span className="closed">Ver trajetos</span><span className="opened">Ocultar trajetos</span><ChevronDown size={17}/></b>
      </summary>
      <div className="detail-grid">
        {trips.map((trip, i) => <Itinerary key={i} trip={trip} index={i} origin={search.origins[i]} place={place}/>)}
      </div>
    </details>
  </article>;
}

type Props = {
  initial: Search;
  category: Category;
  addresses: string[];
  edit: () => void;
  limit: number;
  setLimit: (n: number) => void;
};

export default function Results({ initial, category, addresses, edit, limit, setLimit }: Props) {
  const [search, setSearch] = useState(initial);
  const [sort, setSort] = useState<Sort>("suggested");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const local = search.source === "local";
  const filtered = local ? search.results : search.results.filter(r => !limit || slowest(r) <= limit);
  if (!local && sort === "gap") filtered.sort((a,b) => difference(a) - difference(b));
  if (!local && sort === "fast") filtered.sort((a,b) => slowest(a) - slowest(b));

  async function update(nextSort: Sort, nextLimit: number, more = false) {
    if (loading) return;
    if (local) {
      setLoading(true);
      setError("");
      try {
        const page = await requestSearch({
          addresses, category, preference: search.preference,
          sort: nextSort, limit: nextLimit, offset: more ? filtered.length : 0,
        });
        if ("error" in page || page.source !== "local") throw new Error();
        setSearch(more ? { ...page, results: filtered.concat(page.results) } : page);
      } catch {
        setError("Não foi possível atualizar os lugares. Tente novamente.");
        return;
      } finally {
        setLoading(false);
      }
    }
    setSort(nextSort);
    setLimit(nextLimit);
  }

  return <section className="results">
    <button className="back" onClick={edit}><ArrowLeft size={18}/> Editar busca</button>
    <div className="result-intro">
      <div>
        <h1 id="result-title" tabIndex={-1}>{categories[category]} <span>no caminho</span></h1>
        <div className="start-points">{search.origins.map((point, i) => <span key={i}><Pin second={!!i}/>{point.name}</span>)}</div>
      </div>
      {filtered.length > 0 && <select aria-label="Ordenar resultados" disabled={loading} value={sort} onChange={e => update(e.target.value as Sort, limit)}>
        <option value="suggested">Recomendados</option>
        <option value="gap">Menor diferença</option>
        <option value="fast">Menor tempo máximo</option>
      </select>}
    </div>
    <p className="context">
      {local ? "Estimativas locais com espera e caminhada. Confira os horários antes de sair." :
        <><strong>Google Maps</strong> · Tempos previstos para sair agora.</>}
      {limit > 0 && <> Até {limit} min por pessoa. <button className="inline" disabled={loading} onClick={() => update(sort, 0)}>Remover limite</button></>}
    </p>
    {search.partial && <p className="context" role="status">O Google Maps não respondeu para alguns trajetos. Mostramos os lugares com os dois tempos disponíveis.</p>}
    {local && search.total > 0 && <p role="status" className="summary-count">Mostrando {filtered.length} de {search.total.toLocaleString("pt-BR")} {search.total === 1 ? "lugar com trajeto para os dois" : "lugares com trajetos para os dois"}</p>}
    {filtered.length ? filtered.map((result, i) =>
      <PlaceCard key={result.place.osm ?? result.place.name + result.place.lat + result.place.lng} result={result} search={search} recommended={sort === "suggested" && !i}/>
    ) : <div className="surface empty">
      <MapPin size={30}/>
      <h3>Nenhum rolê encontrado</h3>
      {search.available ? <>
        <p>Os trajetos passam de {limit} min para pelo menos uma pessoa.</p>
        <button className="primary" disabled={loading} onClick={() => update(sort, 0)}>Ver sem limite de tempo</button>
      </> : <>
        <p>{local ? "Não conseguimos ligar as duas partidas aos locais dessa categoria. A busca local cobre até 2,5 km em linha reta de cada ponto até uma estação. Tente usar uma estação próxima." :
          "Nenhum local teve trajetos disponíveis para os dois. Tente outra categoria ou ajuste as opções de transporte."}</p>
        <button className="primary" onClick={edit}>Ajustar busca</button>
      </>}
    </div>}
    {error && <p role="alert" className="error">{error}</p>}
    {local && filtered.length < search.total && <button type="button" disabled={loading} className="more" onClick={() => update(sort, limit, true)}>
      {loading ? "Buscando…" : "Ver mais lugares"} <ChevronDown size={18}/>
    </button>}
  </section>;
}
