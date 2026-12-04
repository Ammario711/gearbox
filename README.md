<p align="center"><img src="icon.svg" width="88" alt="Gearbox icon" /></p>

<h1 align="center">Gearbox</h1>

<p align="center"><b>Build gear trains with your thumb. Watch speed and torque ripple through every mesh.</b><br/>
A touch-first, zero-dependency gear sandbox and puzzle toy, built for iPhone Safari first.</p>

<p align="center"><a href="https://ammario711.github.io/gearbox/"><b>▶ Play it in your browser</b></a></p>

---

## Why

Gear ratios are one of those ideas that click the moment you can *poke* them. Gearbox lets you snap gears together, spin a motor, and see every gear's real speed, direction and torque multiplier update live. Then it gives you puzzles that make you use that intuition.

## What's in v0

- **Live gear trains.** Tap a gear, then **Add gear**. New gears auto-mesh with the selected gear at the first free angle.
- **Correct meshing.** Teeth stay interlocked as everything spins: each gear's phase is solved from its driver, so nothing slips or clips.
- **Real numbers.** Every gear shows rpm and direction (↻ / ↺). The panel shows the speed ratio and the ideal (lossless) torque multiplier relative to the motor.
- **Tune by hand.** ± teeth (8–60), drag a selected gear to swing it around its driver, set motor speed from −120 to 120 rpm.
- **No overlaps.** Changes that would make two unmeshed gears collide are refused.
- **6 puzzles.** Hit a target rpm and direction, sometimes a minimum number of meshes from the motor. Solving one is celebrated with a small burst of confetti.
- **Share a machine.** **Share** opens the iOS share sheet (or copies a link). The whole machine is encoded in the URL hash.
- **iPhone-first.** Safe-area aware, 44pt touch targets, pinch to zoom, drag to pan, no page bounce, and it can be added to the Home Screen. It also works with a mouse and trackpad (wheel zooms).
- Your sandbox and solved puzzles persist in `localStorage`.

## Run it locally

No build step and no dependencies. It's plain ES modules + Canvas 2D.

```bash
git clone https://github.com/Ammario711/gearbox.git
cd gearbox
python3 -m http.server 8080    # or: npm start
# open http://localhost:8080 (on your phone: http://<your-computer-ip>:8080)
```

Run the unit tests for the gear math (Node 18+):

```bash
npm test    # node --test
```

## How it works

| File | What it does |
| --- | --- |
| `src/gears.js` | Pure gear-train math: layout, speed/phase solver, collision checks, free-angle search, URL encode/decode. No DOM, fully unit tested. |
| `src/app.js` | Canvas renderer, pointer/pinch input, the bottom-sheet editor, puzzles, persistence and sharing. |
| `src/challenges.js` | The puzzle list. Add your own by appending an object. |
| `test/gears.test.js` | `node --test` suite: ratios, centre distances, tooth interlock over time, collisions, (de)serialisation. |

**The model.** A machine is a tree: the motor is the root, and every other gear meshes with exactly one driver at an angle. All gears share one module (tooth size), so the pitch radius is `r = m·N/2` and two meshed gears sit `r₁ + r₂` apart.

- Speed: `ω_child = −ω_parent · N_parent / N_child`. Every external mesh flips direction.
- Torque (ideal, no friction): `τ_gear / τ_motor = |ω_motor / ω_gear|`.
- Phase: on the line of centres at angle θ, a parent tooth must face a child gap, which gives
  `φ_child = θ + π + π/N_child − (N_parent/N_child)(φ_parent − θ)`. The test suite checks this holds at arbitrary times.

Tooth profiles are drawn as simplified trapezoids for clarity. Gearbox is a visual and educational toy, not an engineering design tool: it doesn't model involute geometry, backlash, efficiency or contact ratio.

## Ideas for next versions

- Compound gears (two gears on one shaft), the key to big ratios in small spaces
- Rack and pinion, plus belts or chains
- An output "load" (a fan, a winch, a clock hand) that visibly responds to torque and speed
- Haptic-style tick sounds per tooth pass, using the Web Audio API
- Daily puzzle generated from a seed

## License

[MIT](LICENSE) © 2026 Ammar Arshad
