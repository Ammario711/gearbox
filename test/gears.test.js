import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, collisions, findFreeAngle, removeSubtree, encode, decode, centerDistance, torqueMultiplier } from "../src/gears.js";

const base = () => [
  { id: 0, teeth: 20, parent: null, x: 0, y: 0 },
  { id: 1, teeth: 40, parent: 0, angle: 0 },
  { id: 2, teeth: 10, parent: 1, angle: -Math.PI / 2 },
];

test("speed ratio follows tooth counts and flips direction each mesh", () => {
  const L = solve(base(), 60);
  assert.equal(L.get(1).rpm, -30);
  assert.equal(L.get(2).rpm, 120);
  assert.equal(L.get(2).ratio, 2);
  assert.equal(torqueMultiplier(L.get(1).ratio), 2);
});

test("gears sit exactly one centre distance from their parent", () => {
  const L = solve(base(), 60);
  const d = Math.hypot(L.get(1).x - L.get(0).x, L.get(1).y - L.get(0).y);
  assert.ok(Math.abs(d - centerDistance(20, 40)) < 1e-9);
});

test("teeth stay interlocked as the motor turns", () => {
  // On the line of centres, the parent's tooth phase and the child's gap phase must agree at all times.
  const g = base();
  for (const t of [0, 0.13, 1.7, 9.9]) {
    const L = solve(g, 37, t);
    const p = L.get(0), c = L.get(1), th = g[1].angle;
    const pitchP = (2 * Math.PI) / 20, pitchC = (2 * Math.PI) / 40;
    const toothOffP = (((p.phi - th) / pitchP) % 1 + 1) % 1; // fraction of a pitch from a tooth centre
    const gapOffC = (((c.phi - (th + Math.PI) + pitchC / 2) / pitchC) % 1 + 1) % 1;
    const a = Math.min(toothOffP, 1 - toothOffP), b = Math.min(gapOffC, 1 - gapOffC);
    assert.ok(Math.abs(a - b) < 1e-6, `t=${t}: ${a} vs ${b}`);
  }
});

test("detects overlapping, unmeshed gears", () => {
  const g = [...base(), { id: 3, teeth: 30, parent: 0, angle: 0.1 }];
  assert.ok(collisions(g, solve(g, 0)).length > 0);
  assert.equal(collisions(base(), solve(base(), 0)).length, 0);
});

test("findFreeAngle avoids existing gears", () => {
  const a = findFreeAngle(base(), 0, 30, 0);
  assert.notEqual(a, null);
  const g = [...base(), { id: 3, teeth: 30, parent: 0, angle: a }];
  assert.equal(collisions(g, solve(g, 0)).length, 0);
});

test("removing a gear removes what it drives, never the motor", () => {
  assert.deepEqual(removeSubtree(base(), 1).map((g) => g.id), [0]);
  assert.equal(removeSubtree(base(), 0).length, 3);
});

test("encode/decode round-trips and rejects junk", () => {
  const s = encode(base(), 45);
  const back = decode(s);
  assert.equal(back.motorRpm, 45);
  assert.deepEqual(back.gears.map((g) => g.teeth), [20, 40, 10]);
  assert.equal(decode("lol"), null);
  assert.equal(decode("60~0.20.m.0.0_1.20.7.0"), null);
});
