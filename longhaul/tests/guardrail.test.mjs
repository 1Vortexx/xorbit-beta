// Guardrails (js/world/guardrail.js): panels that follow the road and break away when hit hard. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/guardrail.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { setSeed } from "../js/world/terrain.js";
import { scatter } from "../js/world/scatter.js";
import { setFreeRoamLandscape } from "../js/world/freeroam-layout.js";
import { buildRails, resetRails } from "../js/world/guardrail.js";

setSeed(73);
setFreeRoamLandscape(true);
function chunkWithRails() {
  for (let k = 5; k < 400; k++) {
    const sc = scatter(k);
    if (sc.rails.length >= 6) {
      const chunk = { k, group: new THREE.Group(), colliders: [...sc.colliders], instanced: [] };
      chunk.group.position.set(sc.rails[0][0].x, 0, k * 200);
      new THREE.Group().add(chunk.group);
      buildRails(sc, chunk);
      return { sc, chunk };
    }
  }
  throw Error("no rails found");
}
const car = (mass) => ({ def: { mass }, pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 20) });

test("panels join end to end: each one starts where the last ended, so a run climbs without steps", () => {
  resetRails();
  const { sc } = chunkWithRails();
  for (let i = 1; i < sc.rails.length; i++) {
    const [pa, pb] = sc.rails[i - 1], [a] = sc.rails[i];
    if (Math.hypot(pb.x - a.x, pb.z - a.z) < 0.5) assert.ok(Math.abs(pb.y - a.y) < 1e-6, "same height at the splice");
  }
});

test("a scrape or a slow bump holds; a hard crash tears the panel off and it stays off", () => {
  resetRails();
  const { chunk, sc } = chunkWithRails();
  const rails = chunk.colliders.filter((c) => c.rail !== undefined);
  assert.equal(rails.length, sc.rails.length);
  const c = rails[2];
  assert.equal(c.hit(car(1400), 4), 1, "a 4 m/s bump just bounces off");
  assert.notEqual(c.solid, false);
  const r = c.hit(car(1400), 14);
  assert.ok(r > 0 && r < 1, "a hard hit goes through, slowed");
  assert.equal(c.solid, false, "the panel no longer holds");
  assert.equal(c.hit(car(1400), 14), 0);
  const beams = chunk.instanced.find((m) => m.name === "Guardrail panels"), m = new THREE.Matrix4();
  beams.getMatrixAt(2, m);
  assert.equal(new THREE.Vector3().setFromMatrixScale(m).length(), 0, "its panel is gone from the run");
  beams.getMatrixAt(3, m);
  assert.ok(new THREE.Vector3().setFromMatrixScale(m).length() > 1, "its neighbour is still there");
  // The chunk is rebuilt (drive away and back): still broken
  const again = chunkWithRails().chunk.colliders.filter((x) => x.rail !== undefined);
  assert.equal(again[2].solid, false);
  assert.notEqual(again[3].solid, false);
  // A semi breaks through at a lower speed than a car; a huge hit takes the neighbours too
  resetRails();
  const fresh = chunkWithRails().chunk.colliders.filter((x) => x.rail !== undefined);
  assert.equal(fresh[1].hit(car(1400), 6), 1);
  assert.ok(fresh[1].hit(car(16000), 6) < 1, "a loaded semi at 6 m/s tears it off");
  fresh[4].hit(car(16000), 20);
  assert.equal(fresh[3].solid, false); assert.equal(fresh[5].solid, false);
});
