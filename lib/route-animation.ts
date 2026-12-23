import type { Point } from "./model";

type Segment = {
  person: number;
  path: Point[];
  draw: (visible: Point[], complete: boolean) => void;
};

const duration = 3400;

export function animateRoutes(routes: Segment[], onComplete?: () => void): () => void {
  // Cada pessoa percorre a própria distância total no mesmo intervalo.
  // As distâncias acumuladas continuam de um trecho para o seguinte.
  const totals = new Map<number, number>();
  const segments = routes.filter(r => r.path.length).map(({ person, path, draw }) => {
    let length = totals.get(person) ?? 0;
    const distances = [length];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const scale = Math.cos((a.lat + b.lat) * Math.PI / 360);
      length += Math.hypot(b.lat - a.lat, (b.lng - a.lng) * scale);
      distances.push(length);
    }
    totals.set(person, length);
    return { person, path, draw, distances, length, next: 1, done: false };
  });

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let start: number | undefined;
  let frame: number;

  function tick(time: number) {
    start ??= time;
    const t = motion.matches ? 1 : Math.min((time - start) / duration, 1);
    const progress = t * t * (3 - 2 * t);
    for (const segment of segments) {
      if (segment.done) continue;
      const { person, path, draw, distances, length } = segment;
      const position = progress * totals.get(person)!;
      if (position >= length) {
        segment.done = true;
        draw(path, true);
      } else if (position > distances[0]) {
        // Avança sobre as curvas já percorridas e interpola só a ponta da linha.
        while (distances[segment.next] <= position) segment.next++;
        const i = segment.next, a = path[i - 1], b = path[i];
        const ratio = (position - distances[i - 1]) / (distances[i] - distances[i - 1]);
        const visible = path.slice(0, i);
        visible.push({ lat: a.lat + ratio * (b.lat - a.lat), lng: a.lng + ratio * (b.lng - a.lng) });
        draw(visible, false);
      }
    }
    if (segments.every(s => s.done)) onComplete?.();
    else frame = window.requestAnimationFrame(tick);
  }

  if (motion.matches || !segments.some(s => s.length)) {
    for (const segment of segments) segment.draw(segment.path, true);
    onComplete?.();
    return () => {};
  }
  frame = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(frame);
}
