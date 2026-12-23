import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useEffect, useRef, useState } from "react";
import type { Point } from "../lib/model";
import { animateRoutes } from "../lib/route-animation";
import type { RouteMapProps } from "./route-panel";

const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY?.trim();
if (key && typeof window !== "undefined") setOptions({ key, language: "pt-BR", region: "BR" });

const colors = ["#6536ee", "#ee571d", "#211c3f"];

function draw(map: google.maps.Map, { origins, result, person }: Pick<RouteMapProps, "origins" | "result" | "person">) {
  const bounds = new google.maps.LatLngBounds();
  const lines = result.trips.flatMap((trip, i) => person !== null && i !== person ? [] : (trip.segments ?? []).map(({ points, mode }) => {
    points.forEach(point => bounds.extend(point));
    const line = new google.maps.Polyline({
      map, clickable: false, strokeWeight: 5, strokeColor: colors[i],
      ...(mode === "walk" && {
        strokeOpacity: 0,
        icons: [{
          icon: { path: "M 0,-3 0,3", scale: 1, strokeWeight: 4, strokeOpacity: 1 },
          offset: i ? "7px" : "0px", repeat: "14px",
        }],
      }),
    });
    return { person: i, path: points, line, draw: (visible: Point[]) => line.setPath(visible) };
  }));
  const markers = [...origins, result.place].flatMap((position, i) => {
    if (i < 2 && person !== null && i !== person) return [];
    bounds.extend(position);
    const label = i === 2 ? "Destino" : "Pessoa " + (i + 1);
    const marker = new google.maps.marker.AdvancedMarkerElement({
      map, position, title: label + " · " + position.name, zIndex: i + 1,
    });
    marker.append(new google.maps.marker.PinElement({
      background: colors[i], borderColor: "white", glyphColor: "white",
      glyphText: i === 2 ? "★" : String(i + 1), scale: 1.18,
    }));
    return marker;
  });
  const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
    const mobile = width <= 720;
    const compact = height < 520;
    map.fitBounds(bounds, {
      top: compact ? 95 : mobile ? 180 : 145,
      bottom: compact ? 80 : mobile ? 155 : 115,
      left: mobile ? 30 : 50, right: mobile ? 40 : 90,
    });
  });
  observer.observe(map.getDiv());

  // A repetição pode manter o mesmo enquadramento e não disparar tilesloaded.
  let cancel: (() => void) | undefined;
  function start() {
    loaded.remove();
    window.clearTimeout(timer);
    cancel = animateRoutes(lines);
  }
  const loaded = map.addListener("tilesloaded", start);
  const timer = window.setTimeout(start, map.getBounds() ? 200 : 1200);
  return () => {
    loaded.remove();
    window.clearTimeout(timer);
    cancel?.();
    observer.disconnect();
    lines.forEach(({ line }) => line.setMap(null));
    markers.forEach(marker => { marker.map = null; });
  };
}

export default function GoogleRouteMap({ origins, result, person, replay }: RouteMapProps) {
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const available = key && !failed && result.trips.every(trip => trip.segments?.length);

  useEffect(() => {
    if (!available) return;
    let canceled = false;
    let clear: (() => void) | undefined;
    const host = window as Window & { gm_authFailure?: () => void };
    const previous = host.gm_authFailure;
    host.gm_authFailure = () => setFailed(true);
    Promise.all([importLibrary("maps"), importLibrary("marker")]).then(([{ Map }]) => {
      if (canceled || !canvas.current) return;
      // Reutiliza o mapa ao trocar o destino, sem gerar outra carga da API.
      map.current ??= new Map(canvas.current, {
        mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID?.trim() || "DEMO_MAP_ID",
        disableDefaultUI: true, zoomControl: true, gestureHandling: "cooperative",
        zoomControlOptions: { position: google.maps.ControlPosition.INLINE_END_BLOCK_CENTER },
      });
      clear = draw(map.current, { origins, result, person });
    }).catch(() => { if (!canceled) setFailed(true); });
    return () => {
      canceled = true;
      host.gm_authFailure = previous;
      clear?.();
    };
  }, [available, origins, result, person, replay]);

  return <>
    <div className="map-canvas" ref={canvas} hidden={!available} />
    {!available && <p className="context" role="status">Mapa indisponível. Confira os detalhes em “Ver trajetos”.</p>}
  </>;
}
