import {
  MODULE, MIN_TEETH, MAX_TEETH, pitchRadius, outerRadius, rootRadius, clampTeeth,
  solve, isValid, findFreeAngle, nextId, removeSubtree, encode, decode, torqueMultiplier,
} from "./gears.js";
import { CHALLENGES } from "./challenges.js";

// ---------- state ----------
const SAVE_KEY = "gearbox:v1";
const PALETTE = ["#e0a845", "#c9784f", "#9fb6cc", "#59b8ad", "#b48ad0", "#d8c27a"];
const MOTOR = "#ef6f51";

const starter = () => ({
  motorRpm: 30,
  gears: [
    { id: 0, teeth: 20, parent: null, x: 0, y: 0 },
    { id: 1, teeth: 40, parent: 0, angle: 0 },
    { id: 2, teeth: 12, parent: 1, angle: -Math.PI / 2 },
    { id: 3, teeth: 28, parent: 1, angle: Math.PI / 3 },
  ],
});

const saved = loadSaved();
const S = {
  ...(fromHash() ?? (saved.sandbox && decode(saved.sandbox)) ?? starter()),
  selected: 0,
  running: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  t: 0,
  cam: { x: 0, y: 0, scale: 1 },
  challenge: null,
  solved: new Set(saved.solved ?? []),
  layout: new Map(),
  burst: null,
};

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "{}"); } catch { return {}; }
}
function persist() {
  const data = loadSaved();
  if (!S.challenge) data.sandbox = encode(S.gears, S.motorRpm);
  data.solved = [...S.solved];
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch {}
}
function fromHash() {
  const m = location.hash.match(/[#&]m=([^&]+)/);
  return m ? decode(decodeURIComponent(m[1])) : null;
}

// ---------- canvas ----------
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener("resize", resize);
resize();

const toScreen = (x, y) => [(x - S.cam.x) * S.cam.scale + W / 2, (y - S.cam.y) * S.cam.scale + H / 2];
const toWorld = (sx, sy) => [(sx - W / 2) / S.cam.scale + S.cam.x, (sy - H / 2) / S.cam.scale + S.cam.y];

function fit() {
  const L = solve(S.gears, S.motorRpm, 0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const g of S.gears) {
    const p = L.get(g.id), r = outerRadius(g.teeth);
    x0 = Math.min(x0, p.x - r); y0 = Math.min(y0, p.y - r); x1 = Math.max(x1, p.x + r); y1 = Math.max(y1, p.y + r);
  }
  const top = 70 + (S.challenge ? 70 : 0), bottom = sheetEl.offsetHeight + 24;
  const availH = Math.max(120, H - top - bottom), availW = W - 32;
  S.cam.scale = Math.max(0.25, Math.min(2.5, Math.min(availW / (x1 - x0), availH / (y1 - y0))));
  S.cam.x = (x0 + x1) / 2;
  S.cam.y = (y0 + y1) / 2 - ((top - bottom) / 2) / S.cam.scale;
}

// Gear outlines are cached per tooth count, built around the origin, unrotated.
const pathCache = new Map();
function gearPath(n) {
  if (pathCache.has(n)) return pathCache.get(n);
  const p = new Path2D();
  const ro = outerRadius(n), rr = rootRadius(n), pitch = (2 * Math.PI) / n;
  for (let k = 0; k < n; k++) {
    const a = k * pitch;
    const pts = [[rr, a - 0.3 * pitch], [ro, a - 0.13 * pitch], [ro, a + 0.13 * pitch], [rr, a + 0.3 * pitch]];
    pts.forEach(([r, t], i) => (k === 0 && i === 0 ? p.moveTo : p.lineTo).call(p, r * Math.cos(t), r * Math.sin(t)));
    p.arc(0, 0, rr, a + 0.3 * pitch, a + 0.7 * pitch);
  }
  p.closePath();
  const bore = Math.max(4, MODULE * 0.9);
  p.moveTo(bore, 0); p.arc(0, 0, bore, 0, Math.PI * 2, true);
  if (n >= 22) { // lightening holes
    const holes = n >= 40 ? 6 : 5, hr = (rr - MODULE * 2.2) * 0.32, rc = (rr + bore * 2.2) / 2;
    for (let i = 0; i < holes; i++) {
      const t = (i / holes) * Math.PI * 2, cx = rc * Math.cos(t), cy = rc * Math.sin(t);
      p.moveTo(cx + hr, cy); p.arc(cx, cy, hr, 0, Math.PI * 2, true);
    }
  }
  pathCache.set(n, p);
  return p;
}

const colorOf = (g) => (g.parent === null ? MOTOR : PALETTE[(S.layout.get(g.id)?.depth ?? 1) % PALETTE.length]);

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
  return "rgb(" + c.join(",") + ")";
}

function drawGrid() {
  const step = 30, s = S.cam.scale;
  if (step * s < 8) return;
  const [wx0, wy0] = toWorld(0, 0), [wx1, wy1] = toWorld(W, H);
  ctx.lineWidth = 1;
  for (let x = Math.floor(wx0 / step) * step; x <= wx1; x += step) {
    ctx.strokeStyle = x % (step * 5) === 0 ? "rgba(124,180,230,0.10)" : "rgba(124,180,230,0.045)";
    const [sx] = toScreen(x, 0);
    ctx.beginPath(); ctx.moveTo(Math.round(sx) + 0.5, 0); ctx.lineTo(Math.round(sx) + 0.5, H); ctx.stroke();
  }
  for (let y = Math.floor(wy0 / step) * step; y <= wy1; y += step) {
    ctx.strokeStyle = y % (step * 5) === 0 ? "rgba(124,180,230,0.10)" : "rgba(124,180,230,0.045)";
    const [, sy] = toScreen(0, y);
    ctx.beginPath(); ctx.moveTo(0, Math.round(sy) + 0.5); ctx.lineTo(W, Math.round(sy) + 0.5); ctx.stroke();
  }
}

function fmtRpm(r) {
  const v = Math.abs(r);
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.0+$|(\.\d*?)0+$/, "$1");
}
const dirGlyph = (r) => (r === 0 ? "·" : r > 0 ? "↻" : "↺");

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = "#0d1b2a"; ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, "rgba(40,70,100,0.35)"); vg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawGrid();

  const L = solve(S.gears, S.motorRpm, S.t);
  S.layout = L;
  const s = S.cam.scale;

  // drive lines between meshed centres (subtle)
  ctx.strokeStyle = "rgba(124,227,240,0.12)"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
  for (const g of S.gears) {
    if (g.parent === null) continue;
    const a = L.get(g.parent), b = L.get(g.id);
    const [ax, ay] = toScreen(a.x, a.y), [bx, by] = toScreen(b.x, b.y);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const g of S.gears) {
    const p = L.get(g.id), base = colorOf(g), ro = outerRadius(g.teeth);
    const [sx, sy] = toScreen(p.x, p.y);
    ctx.save();
    ctx.translate(sx, sy); ctx.scale(s, s);
    // soft drop shadow
    ctx.save(); ctx.translate(3 / s, 5 / s); ctx.rotate(p.phi);
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fill(gearPath(g.teeth), "evenodd"); ctx.restore();
    ctx.rotate(p.phi);
    const grad = ctx.createLinearGradient(-ro, -ro, ro, ro);
    grad.addColorStop(0, shade(base, 0.28)); grad.addColorStop(0.55, base); grad.addColorStop(1, shade(base, -0.32));
    ctx.fillStyle = grad; ctx.fill(gearPath(g.teeth), "evenodd");
    ctx.lineWidth = 1.2 / s; ctx.strokeStyle = shade(base, -0.45); ctx.stroke(gearPath(g.teeth));
    // machined ring + hub
    ctx.beginPath(); ctx.arc(0, 0, rootRadius(g.teeth) - MODULE * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = shade(base, 0.35); ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5 / s; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(7, MODULE * 1.6), 0, Math.PI * 2);
    ctx.strokeStyle = shade(base, -0.3); ctx.lineWidth = 3 / s; ctx.stroke();
    // keyway mark so rotation reads even on tiny gears
    ctx.fillStyle = shade(base, -0.5); ctx.fillRect(Math.max(4, MODULE * 0.9) - 1, -1.5, 4, 3);
    ctx.restore();

    if (g.id === S.selected) {
      ctx.beginPath(); ctx.arc(sx, sy, ro * s + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(124,227,240,0.85)"; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -S.t * 20; ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // speed labels in screen space
  ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const g of S.gears) {
    const p = L.get(g.id);
    let [sx, sy] = toScreen(p.x, p.y);
    const label = (g.parent === null ? "M " : "") + fmtRpm(p.rpm) + " rpm " + dirGlyph(p.rpm);
    const w = ctx.measureText(label).width + 14;
    if (pitchRadius(g.teeth) * s < 34) sy -= outerRadius(g.teeth) * s + 16;
    else sy += Math.min(pitchRadius(g.teeth) * s * 0.55, 40);
    ctx.fillStyle = "rgba(8,18,30,0.78)";
    roundRect(sx - w / 2, sy - 11, w, 22, 11); ctx.fill();
    ctx.fillStyle = g.parent === null ? "#ffb3a5" : "#e8eef5"; ctx.fillText(label, sx, sy + 0.5);
  }

  if (S.burst) drawBurst();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function startBurst(id) {
  const p = S.layout.get(id) ?? solve(S.gears, S.motorRpm, S.t).get(id);
  if (!p) return;
  const parts = Array.from({ length: 46 }, (_, i) => {
    const a = (i / 46) * Math.PI * 2 + Math.random() * 0.2, v = 120 + Math.random() * 220;
    return { a, v, c: PALETTE[i % PALETTE.length], r: 2 + Math.random() * 3 };
  });
  S.burst = { id, x: p.x, y: p.y, start: performance.now(), parts };
}
function drawBurst() {
  const b = S.burst, e = (performance.now() - b.start) / 1000;
  if (e > 1.3) { S.burst = null; return; }
  const [sx, sy] = toScreen(b.x, b.y);
  for (const q of b.parts) {
    const d = q.v * e * (1 - e / 2.6);
    ctx.globalAlpha = Math.max(0, 1 - e / 1.3);
    ctx.fillStyle = q.c; ctx.beginPath();
    ctx.arc(sx + Math.cos(q.a) * d, sy + Math.sin(q.a) * d + 60 * e * e, q.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.running) S.t += dt;
  draw();
  requestAnimationFrame(frame);
}

// ---------- input ----------
const pointers = new Map();
let gesture = null;

function hitTest(sx, sy) {
  const [wx, wy] = toWorld(sx, sy);
  const L = solve(S.gears, S.motorRpm, S.t);
  for (let i = S.gears.length - 1; i >= 0; i--) {
    const g = S.gears[i], p = L.get(g.id);
    if (Math.hypot(wx - p.x, wy - p.y) <= outerRadius(g.teeth) + 4 / S.cam.scale) return g;
  }
  return null;
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { type: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), s0: S.cam.scale, mid: toWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
    return;
  }
  const hit = hitTest(e.clientX, e.clientY);
  if (hit && hit.id === S.selected && hit.parent !== null) gesture = { type: "orbit", id: hit.id, moved: false, x: e.clientX, y: e.clientY };
  else gesture = { type: "pan", hit: hit?.id ?? null, x: e.clientX, y: e.clientY, cx: S.cam.x, cy: S.cam.y, moved: false };
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!gesture) return;
  if (gesture.type === "pinch" && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    S.cam.scale = Math.max(0.2, Math.min(4, (gesture.s0 * d) / gesture.d0));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    S.cam.x = gesture.mid[0] - (mx - W / 2) / S.cam.scale;
    S.cam.y = gesture.mid[1] - (my - H / 2) / S.cam.scale;
  } else if (gesture.type === "pan") {
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (Math.hypot(dx, dy) > 6) gesture.moved = true;
    if (gesture.moved) { S.cam.x = gesture.cx - dx / S.cam.scale; S.cam.y = gesture.cy - dy / S.cam.scale; }
  } else if (gesture.type === "orbit") {
    if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 4) gesture.moved = true;
    const g = S.gears.find((q) => q.id === gesture.id);
    const parent = S.layout.get(g.parent);
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    const angle = Math.atan2(wy - parent.y, wx - parent.x);
    const trial = S.gears.map((q) => (q.id === g.id ? { ...q, angle } : q));
    if (isValid(trial)) { S.gears = trial; gesture.changed = true; }
  }
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (!gesture) return;
  if (gesture.type === "pan" && !gesture.moved) { S.selected = gesture.hit; renderSheet(); }
  if (gesture.type === "orbit" && gesture.changed) commit();
  gesture = pointers.size ? { type: "pan", hit: null, moved: true, x: [...pointers.values()][0].x, y: [...pointers.values()][0].y, cx: S.cam.x, cy: S.cam.y } : null;
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const before = toWorld(e.clientX, e.clientY);
  S.cam.scale = Math.max(0.2, Math.min(4, S.cam.scale * Math.exp(-e.deltaY * 0.0015)));
  const after = toWorld(e.clientX, e.clientY);
  S.cam.x += before[0] - after[0]; S.cam.y += before[1] - after[1];
}, { passive: false });
// Stop iOS Safari's page-level pinch zoom from fighting the canvas.
document.addEventListener("gesturestart", (e) => e.preventDefault());

// ---------- editing ----------
function commit() {
  persist();
  renderSheet();
  checkGoal();
}

function setTeeth(id, n) {
  n = clampTeeth(n);
  const trial = S.gears.map((g) => (g.id === id ? { ...g, teeth: n } : g));
  if (!isValid(trial)) return toast("No room: something's in the way");
  S.gears = trial; commit();
}

function addGear() {
  const parentId = S.selected ?? 0;
  const parent = S.gears.find((g) => g.id === parentId);
  const L = solve(S.gears, S.motorRpm, 0);
  // Prefer pointing away from the parent's own driver so chains grow outward.
  const pl = L.get(parentId), gp = parent.parent === null ? null : L.get(parent.parent);
  const prefer = gp ? Math.atan2(pl.y - gp.y, pl.x - gp.x) : 0;
  for (const teeth of [16, 24, 12, 32, 10, 8]) {
    const angle = findFreeAngle(S.gears, parentId, teeth, prefer);
    if (angle !== null) {
      const id = nextId(S.gears);
      S.gears = [...S.gears, { id, teeth, parent: parentId, angle }];
      S.selected = id;
      commit();
      return;
    }
  }
  toast("This gear is boxed in. Try another one.");
}

function deleteGear(id) {
  const g = S.gears.find((q) => q.id === id);
  if (!g || g.parent === null) return;
  S.gears = removeSubtree(S.gears, id);
  S.selected = g.parent;
  commit();
}

// ---------- sheet UI ----------
const sheetEl = document.getElementById("sheet");
function renderSheet() {
  const g = S.gears.find((q) => q.id === S.selected);
  if (!g) {
    sheetEl.innerHTML = '<h3>' + S.gears.length + ' gears</h3><p class="muted">Tap a gear to tune it. Drag empty space to pan, pinch to zoom.</p>';
    return;
  }
  const p = solve(S.gears, S.motorRpm, 0).get(g.id);
  const isMotor = g.parent === null;
  const ratio = p.ratio;
  const speedX = Math.abs(ratio), torqueX = torqueMultiplier(ratio);
  const fmtX = (v) => "×" + (v >= 10 ? v.toFixed(1) : v.toFixed(2));
  const name = isMotor ? "Motor" : "Gear " + g.id;
  sheetEl.innerHTML =
    '<div class="row split"><h3><span class="swatch" style="background:' + colorOf(g) + '"></span>' + name +
    '</h3><span class="muted" style="margin:0">' + (isMotor ? "drives everything" : p.depth + (p.depth === 1 ? " mesh" : " meshes") + " from motor") + '</span></div>' +
    '<div class="stats">' +
    '<div class="stat"><small>Speed</small><strong>' + fmtRpm(p.rpm) + ' ' + dirGlyph(p.rpm) + '</strong></div>' +
    '<div class="stat"><small>Speed ratio</small><strong>' + fmtX(speedX) + '</strong></div>' +
    '<div class="stat"><small>Torque</small><strong>' + fmtX(torqueX) + '</strong></div></div>' +
    '<div class="row split"><div class="stepper">' +
    '<button class="step" data-act="minus" aria-label="Fewer teeth"' + (g.teeth <= MIN_TEETH ? " disabled" : "") + '>−</button>' +
    '<span class="count">' + g.teeth + ' teeth</span>' +
    '<button class="step" data-act="plus" aria-label="More teeth"' + (g.teeth >= MAX_TEETH ? " disabled" : "") + '>+</button></div>' +
    '<div class="row">' + (isMotor ? "" : '<button class="btn danger" data-act="delete" aria-label="Delete gear">Delete</button>') +
    '<button class="btn" data-act="add">Add gear</button></div></div>' +
    (isMotor
      ? '<div class="slider"><label><span>Motor speed</span><span>' + (S.challenge ? "locked for this puzzle" : S.motorRpm + " rpm") + '</span></label>' +
        '<input type="range" min="-120" max="120" step="5" value="' + S.motorRpm + '" data-act="rpm"' + (S.challenge ? " disabled" : "") + ' /></div>'
      : '<p class="muted">Drag this gear to swing it around the gear that drives it.</p>');
}
sheetEl.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  const id = S.selected;
  const g = S.gears.find((q) => q.id === id);
  if (act === "plus" && g) setTeeth(id, g.teeth + 1);
  if (act === "minus" && g) setTeeth(id, g.teeth - 1);
  if (act === "add") addGear();
  if (act === "delete") deleteGear(id);
});
sheetEl.addEventListener("input", (e) => {
  if (e.target.dataset.act !== "rpm") return;
  S.motorRpm = Number(e.target.value);
  persist();
  const lbl = sheetEl.querySelector(".slider label span:last-child");
  if (lbl) lbl.textContent = S.motorRpm + " rpm";
  const stat = sheetEl.querySelector(".stat strong");
  if (stat) stat.textContent = fmtRpm(S.motorRpm) + " " + dirGlyph(S.motorRpm);
});

// ---------- puzzles ----------
const goalEl = document.getElementById("goal");
const dlg = document.getElementById("puzzles");
const list = document.getElementById("puzzle-list");

function describeTarget(c) {
  return fmtRpm(c.target) + " rpm " + (c.target > 0 ? "clockwise ↻" : "counter-clockwise ↺");
}
function renderGoal(solvedNow = false) {
  const c = S.challenge;
  if (!c) { goalEl.hidden = true; return; }
  goalEl.hidden = false;
  goalEl.classList.toggle("solved", solvedNow);
  goalEl.innerHTML = (solvedNow ? "<b>Solved ✓</b> " : "<b>" + c.title + ":</b> ") + c.blurb +
    (solvedNow ? ' <span class="muted">Open Puzzles for the next one.</span>' : "");
}
function checkGoal() {
  const c = S.challenge;
  if (!c) return;
  const L = solve(S.gears, S.motorRpm, 0);
  const win = S.gears.find((g) => {
    const p = L.get(g.id);
    return g.parent !== null && p.depth >= c.minDepth && Math.abs(p.rpm - c.target) < 1e-6;
  });
  const was = goalEl.classList.contains("solved");
  renderGoal(!!win);
  if (win && !was) {
    S.solved.add(c.id); persist();
    S.selected = win.id; renderSheet();
    startBurst(win.id);
    toast("Nice gearing! " + describeTarget(c));
  }
}
function openPuzzles() {
  list.innerHTML = CHALLENGES.map((c, i) =>
    '<li class="' + (S.solved.has(c.id) ? "done" : "") + '"><button value="p' + i + '"><strong>' + (i + 1) + ". " + c.title +
    "</strong><span>Target: " + describeTarget(c) + (c.minDepth > 1 ? ", " + c.minDepth + "+ meshes away" : "") + "</span></button></li>").join("");
  document.getElementById("btn-sandbox").hidden = !S.challenge;
  dlg.showModal();
}
dlg.addEventListener("close", () => {
  const v = dlg.returnValue;
  if (v === "sandbox") {
    S.challenge = null;
    Object.assign(S, (loadSaved().sandbox && decode(loadSaved().sandbox)) ?? starter());
    S.selected = 0; renderGoal(); renderSheet(); fit();
  } else if (v && v.startsWith("p")) {
    if (!S.challenge) persist(); // keep the sandbox safe before swapping it out
    const c = CHALLENGES[Number(v.slice(1))];
    S.challenge = c; S.motorRpm = c.motorRpm;
    S.gears = [{ id: 0, teeth: 20, parent: null, x: 0, y: 0 }];
    S.selected = 0; renderGoal(); renderSheet(); fit();
  }
  dlg.returnValue = "";
});

// ---------- top bar ----------
const playBtn = document.getElementById("btn-play");
function syncPlay() { playBtn.textContent = S.running ? "Pause" : "Play"; playBtn.setAttribute("aria-label", playBtn.textContent); }
playBtn.addEventListener("click", () => { S.running = !S.running; syncPlay(); });
document.getElementById("btn-fit").addEventListener("click", fit);
document.getElementById("btn-puzzles").addEventListener("click", openPuzzles);
document.getElementById("btn-share").addEventListener("click", async () => {
  const url = location.origin + location.pathname + "#m=" + encodeURIComponent(encode(S.gears, S.motorRpm));
  history.replaceState(null, "", url);
  try {
    if (navigator.share) await navigator.share({ title: "My Gearbox machine", url });
    else { await navigator.clipboard.writeText(url); toast("Link copied"); }
  } catch { /* share sheet dismissed */ }
});

let toastTimer = 0;
const toastEl = document.getElementById("toast");
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

// ---------- boot ----------
syncPlay();
renderSheet();
renderGoal();
requestAnimationFrame(() => { fit(); requestAnimationFrame(frame); });
