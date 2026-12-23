import { strict as assert } from "node:assert";
import test, { type TestContext } from "node:test";
import type { Point } from "../lib/model";
import { animateRoutes } from "../lib/route-animation";

function clock(t: TestContext, reduced = false) {
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    matchMedia: () => ({ matches: reduced }),
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(++id, callback);
      return id;
    },
    cancelAnimationFrame(key: number) { frames.delete(key); },
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  return (time: number) => {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(time);
    return pending.length;
  };
}

function segment(person: number, ...positions: number[]) {
  const updates: { visible: Point[]; complete: boolean }[] = [];
  return {
    person, updates, path: positions.map(lat => ({ lat, lng: -46.6 })),
    draw(visible: Point[], complete: boolean) { updates.push({ visible, complete }); },
  };
}

test("desenha as duas viagens em paralelo por distância, sem antecipar ou repetir etapas", t => {
  const frame = clock(t);
  const first = segment(0, -23.5, -23.625);
  const second = segment(0, -23.625, -23.6875, -23.6875, -24.5);
  const other = segment(1, -23.5, -23);
  let finishes = 0;
  animateRoutes([first, other, second], () => finishes++);
  frame(10);
  frame(350);
  assert.equal(first.updates.length, 1);
  assert.equal(second.updates.length, 0);
  assert.equal(other.updates.length, 1);
  frame(1710);
  assert.deepEqual(first.updates.at(-1), { visible: first.path, complete: true });
  assert.equal(second.updates[0].complete, false);
  assert.deepEqual(second.updates[0].visible.slice(0, -1), second.path.slice(0, -1));
  assert.equal(second.updates[0].visible.at(-1)?.lat, -24);
  assert.equal(other.updates.at(-1)?.visible.at(-1)?.lat, -23.25);
  assert.equal(finishes, 0);
  frame(3500);
  assert.equal(first.updates.length, 2);
  assert.deepEqual(second.updates.at(-1), { visible: second.path, complete: true });
  assert.deepEqual(other.updates.at(-1), { visible: other.path, complete: true });
  assert.equal(finishes, 1);
  assert.equal(frame(3800), 0);
});

test("ao cancelar o desenho, não chama a conclusão nem continua a rota anterior", t => {
  const frame = clock(t);
  const route = segment(1, -23.5, -23.4);
  const cancel = animateRoutes([route], () => assert.fail("rota cancelada"));
  frame(0);
  frame(100);
  cancel();
  assert.equal(frame(4000), 0);
  assert.equal(route.updates.length, 1);
});

test("respeita a preferência de reduzir movimento e entrega a rota de imediato", t => {
  const frame = clock(t, true);
  const route = segment(0, -23.5, -23.4);
  let finished = false;
  animateRoutes([route], () => { finished = true; });
  assert.deepEqual(route.updates, [{ visible: route.path, complete: true }]);
  assert.ok(finished);
  assert.equal(frame(0), 0);
});

test("conclui sem esperar por quadros quando já estão no destino", t => {
  const frame = clock(t);
  let finishes = 0;
  animateRoutes([], () => finishes++);
  const route = segment(1, -23.5, -23.5);
  animateRoutes([route], () => finishes++);
  assert.equal(finishes, 2);
  assert.equal(frame(0), 0);
  assert.deepEqual(route.updates, [{ visible: route.path, complete: true }]);
});
