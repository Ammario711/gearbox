// Pure gear-train math. No DOM here so it can be unit tested with `node --test`.

export const MODULE = 6; // world units per tooth of pitch diameter (gear "module")
export const MIN_TEETH = 8;
export const MAX_TEETH = 60;

export const pitchRadius = (n) => (MODULE * n) / 2;
export const outerRadius = (n) => pitchRadius(n) + MODULE;
export const rootRadius = (n) => pitchRadius(n) - 1.25 * MODULE;
export const centerDistance = (a, b) => pitchRadius(a) + pitchRadius(b);

export const clampTeeth = (n) => Math.max(MIN_TEETH, Math.min(MAX_TEETH, Math.round(n)));

/**
 * A machine is a tree of gears. The root (parent === null) is the motor and has x/y.
 * Every other gear meshes with its parent at `angle` (radians, direction from parent centre).
 * @typedef {{id:number, teeth:number, parent:number|null, angle?:number, x?:number, y?:number}} Gear
 */

/** Children lookup: parent id -> child gears. */
export function childrenOf(gears) {
  const map = new Map();
  for (const g of gears) {
    if (g.parent === null) continue;
    if (!map.has(g.parent)) map.set(g.parent, []);
    map.get(g.parent).push(g);
  }
  return map;
}

/**
 * Lay out every gear and compute its motion at time t (seconds).
 * Speeds follow the ideal external-mesh rule: w_child = -w_parent * N_parent / N_child.
 * The phase keeps teeth interlocked: a tooth of the parent sits in a gap of the child on the line of centres.
 * @returns {Map<number,{x:number,y:number,phi:number,rpm:number,ratio:number,depth:number}>}
 */
export function solve(gears, motorRpm, t = 0) {
  const out = new Map();
  const root = gears.find((g) => g.parent === null);
  if (!root) return out;
  const kids = childrenOf(gears);
  const omega = (motorRpm * 2 * Math.PI) / 60;
  out.set(root.id, { x: root.x ?? 0, y: root.y ?? 0, phi: omega * t, rpm: motorRpm, ratio: 1, depth: 0 });
  const queue = [root];
  while (queue.length) {
    const p = queue.shift();
    const ps = out.get(p.id);
    for (const c of kids.get(p.id) ?? []) {
      const th = c.angle ?? 0;
      const d = centerDistance(p.teeth, c.teeth);
      const k = p.teeth / c.teeth;
      out.set(c.id, {
        x: ps.x + d * Math.cos(th),
        y: ps.y + d * Math.sin(th),
        phi: th + Math.PI + Math.PI / c.teeth - k * (ps.phi - th),
        rpm: -ps.rpm * k,
        ratio: motorRpm === 0 ? 0 : (-ps.rpm * k) / motorRpm,
        depth: ps.depth + 1,
      });
      queue.push(c);
    }
  }
  return out;
}

/** Ideal (lossless) torque multiplier at a gear relative to the motor: |w_motor / w_gear|. */
export const torqueMultiplier = (ratio) => (ratio === 0 ? 0 : Math.abs(1 / ratio));

/** Pairs of gears whose outer circles overlap but which are not meshed with each other. */
export function collisions(gears, layout) {
  const hits = [];
  for (let i = 0; i < gears.length; i++) {
    for (let j = i + 1; j < gears.length; j++) {
      const a = gears[i], b = gears[j];
      if (a.parent === b.id || b.parent === a.id) continue;
      const la = layout.get(a.id), lb = layout.get(b.id);
      if (!la || !lb) continue;
      const dist = Math.hypot(la.x - lb.x, la.y - lb.y);
      if (dist < outerRadius(a.teeth) + outerRadius(b.teeth) - 0.5) hits.push([a.id, b.id]);
    }
  }
  return hits;
}

export const isValid = (gears) => collisions(gears, solve(gears, 0)).length === 0;

/** Find a free mesh angle around `parentId` for a new gear, preferring `prefer` (radians). */
export function findFreeAngle(gears, parentId, teeth, prefer = 0) {
  const steps = 36;
  for (let i = 0; i < steps; i++) {
    const off = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * ((2 * Math.PI) / steps);
    const angle = prefer + off;
    const trial = [...gears, { id: -1, teeth, parent: parentId, angle }];
    if (isValid(trial)) return angle;
  }
  return null;
}

export const nextId = (gears) => gears.reduce((m, g) => Math.max(m, g.id), -1) + 1;

/** Remove a gear and everything driven by it. The motor cannot be removed. */
export function removeSubtree(gears, id) {
  if (gears.find((g) => g.id === id)?.parent === null) return gears;
  const kids = childrenOf(gears);
  const doomed = new Set();
  const stack = [id];
  while (stack.length) {
    const g = stack.pop();
    doomed.add(g);
    for (const c of kids.get(g) ?? []) stack.push(c.id);
  }
  return gears.filter((g) => g.parent === null || !doomed.has(g.id));
}

/** Compact, URL-safe text form: "rpm~id.teeth.parent.angleDeg_..." */
export function encode(gears, motorRpm) {
  const parts = gears.map((g) =>
    g.parent === null
      ? [g.id, g.teeth, "m", Math.round(g.x ?? 0), Math.round(g.y ?? 0)].join(".")
      : [g.id, g.teeth, g.parent, Math.round(((g.angle ?? 0) * 180) / Math.PI)].join(".")
  );
  return `${motorRpm}~${parts.join("_")}`;
}

export function decode(text) {
  try {
    const [rpmStr, body] = String(text).split("~");
    const motorRpm = Number(rpmStr);
    if (!Number.isFinite(motorRpm) || !body) return null;
    const gears = body.split("_").map((p) => {
      const f = p.split(".");
      const id = Number(f[0]), teeth = clampTeeth(Number(f[1]));
      if (f[2] === "m") return { id, teeth, parent: null, x: Number(f[3]) || 0, y: Number(f[4]) || 0 };
      return { id, teeth, parent: Number(f[2]), angle: (Number(f[3]) * Math.PI) / 180 };
    });
    const ids = new Set(gears.map((g) => g.id));
    const roots = gears.filter((g) => g.parent === null);
    if (roots.length !== 1 || ids.size !== gears.length) return null;
    if (gears.some((g) => !Number.isFinite(g.id) || (g.parent !== null && !ids.has(g.parent)))) return null;
    if (solve(gears, 0).size !== gears.length) return null; // cycles / orphans
    return { gears, motorRpm: Math.max(-240, Math.min(240, motorRpm)) };
  } catch {
    return null;
  }
}
