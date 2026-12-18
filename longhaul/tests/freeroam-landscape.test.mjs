import assert from "node:assert/strict";
import { test } from "node:test";
import { featureClear, heightAt, roadX, roadY, setSeed, surfaceAt } from "../js/world/terrain.js";
import { freeRoamTown, hasFreeRoamLandscape, landscapePins, landscapeSurface, riverAt, setFreeRoamLandscape } from "../js/world/freeroam-layout.js";
import { scatter } from "../js/world/scatter.js";
import { CHUNK, baseRoadY, highlandPass, mountainAtmosphere } from "../js/world/base.js";
import { sitesBetween } from "../js/world/sites.js";

test("seeded landscapes connect to the existing highway and stay scoped to Free Roam", () => {
  for (const seed of [1, 73, 987654]) {
    setSeed(seed);
    setFreeRoamLandscape(false);
    const highway = () => Array.from({ length: 550 }, (_, i) => heightAt(roadX(i * 18), i * 18));
    const ungraded = highway();
    const siteLocations = () => sitesBetween(0, 3000).map(({ id, x, z, zRoad }) => [id, x, z, zRoad]);
    const originalSites = siteLocations();
    assert.deepEqual(landscapePins(1650, 1800), []);
    setFreeRoamLandscape(true);
    try {
      assert(hasFreeRoamLandscape());
      const pins = landscapePins(1650, 1800);
      const pass = pins.find(p => p.id.startsWith("pass:"));
      const river = pins.find(p => p.id.startsWith("river:"));
      const town = freeRoamTown(pins.find(p => p.id.startsWith("suburb:"))?.z);
      assert(pass && river && town);
      assert(heightAt(roadX(pass.z) + 150, pass.z) - roadY(pass.z) > 40);
      assert(heightAt(roadX(pass.z) - 150, pass.z) - roadY(pass.z) > 40);
      const passChunk = Math.floor(pass.z / CHUNK), scree = scatter(passChunk).inst.scree;
      assert(scree.length > 0 && scree.length % 6 === 0);
      for (let i = 0; i < scree.length; i += 6) {
        const [x, y, z] = scree.slice(i, i + 3);
        assert(Math.abs(x - roadX(z)) >= 19);
        assert.equal(y, heightAt(x, z));
      }
      assert.deepEqual(scree, scatter(passChunk).inst.scree);
      const channel = riverAt(river.z);
      assert(channel.y > heightAt(channel.x, river.z));
      assert.equal(surfaceAt(channel.x, river.z), "water");
      assert(!featureClear(channel.x, river.z, 1));
      const field = {};
      for (let z = river.z; z < river.z + 45; z++) {
        const r = riverAt(z);
        landscapeSurface(r.x + r.side * 72, z, field);
        if (field.field > .8) break;
      }
      assert(field.field > .8);
      for (let x = 12; x <= 175; x += 4) {
        const wx = town.junction + town.side * x;
        assert.equal(surfaceAt(wx, town.z), "asphalt");
        const step = heightAt(wx + town.side, town.z) - heightAt(wx, town.z);
        assert(Math.abs(step) < 0.15);
      }
      for (const start of [0, 14400]) {
        const rim = landscapePins(start + 3000, 600).find(p => p.id.startsWith("canyon:"));
        const below = riverAt(rim.z);
        assert(roadY(rim.z) - below.y > 65);
        assert(roadY(rim.z) - roadY(start + 1600) > 45);
        if (!highlandPass(start + 5000)) assert(roadY(rim.z) - roadY(start + 5000) > 45);
        assert(heightAt(below.x + below.side * 55, rim.z) < below.y + 6);
        assert(heightAt(roadX(rim.z) - below.side * 112, rim.z) > roadY(rim.z) + 30);
        assert(scatter(Math.floor(rim.z / CHUNK)).rails.length > 12);
        for (let z = start + 1650; z < start + 5000; z += 10) {
          assert(Math.abs(roadY(z + 10) - roadY(z)) < 1.9);
          assert.equal(heightAt(roadX(z), z), roadY(z));
          assert.equal(surfaceAt(roadX(z), z), "asphalt");
        }
        if (!highlandPass(start + 5000)) assert.equal(roadY(start + 5000), baseRoadY(start + 5000));
      }
      assert.deepEqual(siteLocations(), originalSites);
      assert.deepEqual(pins, landscapePins(1650, 1800));
    } finally {
      setFreeRoamLandscape(false);
    }
    assert.deepEqual(highway(), ungraded);
  }
});

test("uncommon highland roads cross the cloud deck and connect to a summit pullout", () => {
  for (const seed of [1, 73, 987654]) {
    setSeed(seed);
    setFreeRoamLandscape(true);
    try {
      const pass = highlandPass(8100);
      assert(pass && highlandPass(pass.z) === pass);
      assert(pass.z > 7400 && pass.z < 8600);
      assert.equal(highlandPass(3000), null);
      assert.equal(highlandPass(19000), null);
      assert(roadY(pass.z) > pass.cloudTop + 48);
      assert(roadY(pass.z - 6200) < pass.cloudBase);
      assert(roadY(pass.z + 6200) < pass.cloudBase);
      const pin = landscapePins(pass.z, 120).find(p => p.id.startsWith("summit:"));
      assert.equal(surfaceAt(pin.x, pin.z), "gravel");
      assert(Math.abs(heightAt(pin.x, pin.z) - roadY(pin.z)) < 0.7);
      const eye = heightAt(pin.x, pin.z) + 3;
      for (let i = 2; i <= 31; i++) {
        const t = i / 36, ground = heightAt(pin.x + pass.side * 650 * t, pin.z + 180 * t);
        assert(ground < eye + (pass.cloudTop + 20 - eye) * t, "The pullout has a clear view over the cloud deck");
      }
      const elevations = { inside: false, above: false };
      const flora = new Set();
      let walls = 0, markers = 0;
      for (let z = pass.z - 6250; z < pass.z + 6250; z += 10) {
        const grade = Math.abs(roadY(z + 10) - roadY(z)) / Math.hypot(10, roadX(z + 10) - roadX(z));
        assert(grade < 0.19);
        const air = mountainAtmosphere(z, roadY(z), {});
        elevations.inside ||= air.inside > 0.7;
        elevations.above ||= air.above > 0.7;
        if (Math.floor(z / CHUNK) !== Math.floor((z - 10) / CHUNK)) {
          const chunk = scatter(Math.floor(z / CHUNK));
          for (const [name, positions] of Object.entries(chunk.inst)) if (positions.length) flora.add(name);
          walls += chunk.walls.length;
          markers += chunk.markers.length;
        }
      }
      assert(elevations.inside && elevations.above);
      assert(walls > 10 && markers > 20);
      for (const name of ["pine", "juniper", "snag", "fallenLog", "wildflowers"]) assert(flora.has(name), name);
    } finally { setFreeRoamLandscape(false); }
    assert.equal(highlandPass(8100), null);
  }
});
