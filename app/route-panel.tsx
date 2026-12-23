import type { Ref } from "react";
import dynamic from "next/dynamic";
import { ArrowLeft, ChevronLeft, ChevronRight, List, RotateCcw } from "lucide-react";
import type { Result, Search } from "../lib/model";
import { CategoryIcon } from "./art";

export type RouteMapProps = {
  origins: Search["origins"];
  result: Result;
  person: number | null;
  replay: number;
  reset: () => void;
};

const loading = () => <div className="map-canvas map-loading" role="status">Carregando mapa…</div>;
const LocalRouteMap = dynamic(() => import("./local-route-map"), { ssr: false, loading });
const GoogleRouteMap = dynamic(() => import("./google-route-map"), { ssr: false, loading });

type Props = {
  ref: Ref<HTMLElement>;
  origins: Search["origins"];
  local: boolean;
  results: Result[];
  index: number;
  select: (index: number) => void;
  person: number | null;
  setPerson: (person: number | null) => void;
  replay: number;
  play: () => void;
  edit: () => void;
  showOptions: () => void;
};

export default function RoutePanel({ ref, origins, local, results, index, select, person, setPerson, replay, play, edit, showOptions }: Props) {
  const RouteMap = local ? LocalRouteMap : GoogleRouteMap;
  const result = results[index];
  return <section id="route-map" className="route-panel" ref={ref} tabIndex={-1} aria-label="Mapa dos trajetos">
    <div className="map-top">
      <button type="button" className="map-action map-edit" onClick={edit}><ArrowLeft size={18}/> Editar busca</button>
      <div className="map-heading">
        <CategoryIcon category={result.place.category}/>
        <div aria-live="polite" aria-atomic="true" className="map-destination">
          <span>Ponto de encontro</span>
          <h2 title={result.place.name}>{result.place.name}</h2>
        </div>
        {results.length > 1 && <div className="map-nav">
          <button type="button" className="icon-btn" aria-label="Lugar anterior" onClick={() => select((index + results.length - 1) % results.length)}>
            <ChevronLeft size={20}/>
          </button>
          <span>{index + 1} / {results.length}</span>
          <button type="button" className="icon-btn" aria-label="Próximo lugar" onClick={() => select((index + 1) % results.length)}>
            <ChevronRight size={20}/>
          </button>
        </div>}
      </div>
      <button className="map-action map-list" type="button" aria-controls="result-options" onClick={showOptions}>
        <List size={19}/> Ver opções
      </button>
    </div>
    <RouteMap origins={origins} result={result} person={person} replay={replay} reset={() => setPerson(null)}/>
    {result.trips.every(t => t.segments) && <div className="map-key">
      {result.trips.map((trip, i) => <button type="button" key={i} aria-pressed={person === i}
        title={person === i ? "Mostrar os dois trajetos" : "Ver só o trajeto da pessoa " + (i + 1)}
        onClick={() => setPerson(person === i ? null : i)}>
        <b aria-hidden>{i + 1}</b>
        <span>Pessoa {i + 1} · {trip.minutes} min<small>{origins[i].name}</small></span>
      </button>)}
      <span className="walk-key" title={local ? "A caminhada é uma estimativa em linha reta. Confira as ruas e travessias no Maps." : undefined}>
        {local ? "Caminhada estimada" : "A pé"}
      </span>
      <button className="map-replay" type="button" onClick={play}><RotateCcw size={17}/> Rever rotas</button>
    </div>}
  </section>;
}
