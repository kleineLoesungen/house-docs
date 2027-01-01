import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, Ray, Raycaster, SphereGeometry, Vector3 } from "three";
import { bestAimed, narrowlyMissed } from "./picking.ts";

const TOUCH_RADIUS_M = 0.16;

/** What a click straight ahead at this x position means. The viewer stands 2 m in front. */
function clickAt(x: number, devices: Mesh[]): string | undefined {
  const raycaster = new Raycaster(new Vector3(x, 0, 2), new Vector3(0, 0, -1));
  return bestAimed(raycaster, raycaster.intersectObjects(devices, false))?.object.name;
}

function device(name: string, x: number, z = 0): Mesh {
  const mesh = new Mesh(new SphereGeometry(TOUCH_RADIUS_M, 8, 6));
  mesh.name = name;
  mesh.position.set(x, 0, z);
  mesh.updateMatrixWorld();
  return mesh;
}

test("each half of a double socket can be clicked, whatever their order", () => {
  const left = device("left", 0);
  const right = device("right", 0.071);
  for (const devices of [
    [left, right],
    [right, left],
  ]) {
    assert.equal(clickAt(0.02, devices), "left");
    assert.equal(clickAt(0.05, devices), "right");
  }
});

test("a device in front wins over a better aimed one far behind it", () => {
  assert.equal(clickAt(0.1, [device("front", 0), device("behind", 0.1, -3)]), "front");
});

test("a click beside everything means nothing", () => {
  assert.equal(clickAt(1, [device("only", 0)]), undefined);
});

test("a click next to a small device still finds the closest one, but not one far off", () => {
  const ray = new Ray(new Vector3(0, 10, 0), new Vector3(0, -1, 0));
  const things = [
    { id: "near", position: new Vector3(0.2, 0, 0) },
    { id: "nearer", position: new Vector3(0.1, 0, 0) },
  ];
  assert.equal(narrowlyMissed(ray, things, 0.03)?.id, "nearer");
  assert.equal(narrowlyMissed(ray, things, 0.005), undefined);
});
