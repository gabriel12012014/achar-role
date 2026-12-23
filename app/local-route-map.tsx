import { useEffect, useRef, useState } from "react";
import { Scan } from "lucide-react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Point } from "../lib/model";
import { animateRoutes } from "../lib/route-animation";
import { railPath, sharedTracks } from "../lib/route-path";
import type { RouteMapProps } from "./route-panel";

const colors = ["#6536ee", "#ee571d"];

function label(text: string) {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

type BaseMap = { map: L.Map; tiles: L.TileLayer };
function draw({ map, tiles }: BaseMap, { origins, result: { place, trips }, person }: Pick<RouteMapProps, "origins" | "result" | "person">) {
  const layers = L.layerGroup().addTo(map);
  const bounds = L.latLngBounds([place]);
  const routes = trips.flatMap((trip, i) => {
    if (person !== null && person !== i) return [];
    let legIndex = 0;
    return (trip.segments ?? []).map(({ mode, points }) => {
      const walking = mode === "walk";
      const leg = walking ? null : trip.legs[legIndex++];
      const path = walking ? points : railPath(points);
      path.forEach(p => bounds.extend(p));
      const outline = L.polyline([], { color: "#fff", weight: 10, opacity: .92, interactive: false }).addTo(layers);
      return { i, path, leg, walking, outline };
    });
  });

  const segments = routes.map(({ i, path, leg, walking, outline }) => {
    const color = colors[i];
    const line = L.polyline([], {
      color, weight: walking ? 4 : 6, dashArray: walking ? "2 12" : undefined,
      dashOffset: walking && i === 1 ? "7" : undefined,
    }).addTo(layers);
    line.bindTooltip(label("Pessoa " + (i + 1) + " · " + (leg?.line ?? "Caminhada estimada")), { sticky: true });
    const tip = L.circleMarker(path[0], {
      radius: 7, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1, interactive: false,
    });
    return { person: i, path, draw(visible: Point[], complete: boolean) {
      outline.setLatLngs(visible);
      line.setLatLngs(visible);
      if (!complete) {
        tip.setLatLng(visible[visible.length - 1]);
        if (!layers.hasLayer(tip)) tip.addTo(layers);
        return;
      }
      layers.removeLayer(tip);
      if (leg) {
        for (const [stop, name] of [[path[0], leg.from], [path[path.length - 1], leg.to]] as const) {
          L.circleMarker(stop, { radius: 5, weight: 3, color, fillColor: "white", fillOpacity: 1 })
            .bindTooltip(label(name)).addTo(layers);
        }
      }
    } };
  });

  function highlightSharedTracks() {
    if (person !== null) return;
    for (const path of sharedTracks(trips)) {
      L.polyline(path, { color: colors[0], weight: 6, dashArray: "7 17" })
        .bindTooltip(label("Trecho em comum")).addTo(layers);
    }
  }

  const pins: L.Marker[] = [];
  [...origins, place].forEach((point, i) => {
    if (i < 2 && person !== null && person !== i) return;
    bounds.extend(point);
    const title = (i === 2 ? "Destino" : "Pessoa " + (i + 1)) + " · " + point.name;
    const icon = L.divIcon({
      className: "route-pin pin-" + i,
      html: label(i === 2 ? "★" : String(i + 1)),
      iconSize: [34, 34], iconAnchor: [17, 39], popupAnchor: [0, -36],
    });
    pins.push(L.marker(point, { icon, title, zIndexOffset: i * 1000 })
      .bindPopup(label(title), { closeButton: false, maxWidth: 210 }).addTo(layers));
  });

  // Afasta os números quando há partidas vizinhas ou no próprio destino.
  function separatePins() {
    const positions = pins.map(pin => map.latLngToLayerPoint(pin.getLatLng()));
    pins.slice(0, -1).forEach((pin, i) => {
      const near = positions.some((p, j) => i !== j && p.distanceTo(positions[i]) < 38);
      pin.getElement()?.classList.toggle("pin-near", near);
    });
  }
  function fit() {
    map.invalidateSize({ pan: false });
    const { x: width, y: height } = map.getSize();
    const compact = height < 520;
    const mobile = width <= 720;
    map.fitBounds(bounds, {
      paddingTopLeft: [mobile ? 36 : 65, compact ? 105 : mobile ? 192 : 158],
      paddingBottomRight: [mobile ? 60 : 95, compact ? 88 : mobile ? 168 : 140],
      maxZoom: 16, animate: false,
    });
  }
  const resize = new ResizeObserver(fit);
  resize.observe(map.getContainer());
  fit();
  separatePins();
  map.on("zoomend", separatePins);

  // Espera o fundo aparecer, com um limite para redes lentas ou sem conexão.
  let cancel: (() => void) | undefined;
  function start() {
    tiles.off("load", start);
    window.clearTimeout(timer);
    cancel = animateRoutes(segments, highlightSharedTracks);
  }
  const timer = window.setTimeout(start, 1000);
  if (tiles.isLoading() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) tiles.once("load", start);
  else start();
  return { fit, clear() {
    tiles.off("load", start);
    window.clearTimeout(timer);
    cancel?.();
    map.off("zoomend", separatePins);
    resize.disconnect();
    layers.remove();
  } };
}

export default function LocalRouteMap({ origins, result, person, reset, replay }: RouteMapProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<BaseMap | null>(null);
  const routes = useRef<ReturnType<typeof draw> | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    const instance = L.map(canvas.current!, {
      scrollWheelZoom: false, zoomControl: false, zoomSnap: .25, minZoom: 8, maxZoom: 19,
    });
    instance.attributionControl.setPrefix(false);
    L.control.zoom({ position: "topright", zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(instance);
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      maxZoom: 19,
    }).on("loading", () => setTileError(false))
      .on("tileerror", () => setTileError(true))
      .addTo(instance);
    map.current = { map: instance, tiles };
    return () => { instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    const drawing = draw(map.current, { origins, result, person });
    routes.current = drawing;
    return () => { drawing.clear(); routes.current = null; };
  }, [origins, result, person, replay]);

  return <div className="local-map">
    <div className="map-canvas" ref={canvas} aria-label={"Trajetos em São Paulo até " + result.place.name}/>
    <button type="button" className="map-fit" aria-label="Enquadrar os dois trajetos" title="Enquadrar os dois trajetos"
      onClick={() => person === null ? routes.current?.fit() : reset()}><Scan size={19}/></button>
    {tileError && <p role="status">O mapa de fundo não carregou por completo.</p>}
  </div>;
}
