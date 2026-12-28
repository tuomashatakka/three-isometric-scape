---
name: scape-perf
description: Measure and cut the three-iso scape's rendering and first-load cost — draws, triangles, programs per tier with the studio's census, fill-rate passes like the one-pass lens (`quality.halation`), CPU build time with `scape:bench` and bun's cpu profiler — and the levers that exist (scatter LOD, tier counts, fog terms in the aerial chunk, survey memo). Use when a change adds geometry, a pass or build work, when asked to make rendering or loading faster, or before claiming a change is cheap.
---

# rendering cost

## measure the frame (GPU side)

```sh
bun run studio serve                                     # background, once (see scape-studio)
bun run studio shot --poses tour --census                # draws / tris per pose, top 12 meshes
bun run studio shot --poses tour --tier desktop --census # the same with the post chain and shadows
bun run studio census                                    # top 40 of what is on screen now
bun run studio eval "scape.census(300)"                  # every row
bun run studio eval "scape.census(300).filter(r => r.triangles === 0)"   # points, lines, sprites
```

The header is `draws · tris · programs · geometries · textures` for the **whole
last frame, every pass of it** (`vitals.ts` holds the counters across passes).
The rows are scene objects only, sorted by triangles (instances × per instance).
So `draws − Σ row draws` is what no row shows: the full-screen post passes and
the shadow-map re-draws. Quote these numbers, same pose and tier before/after, at
mobile **and** desktop, in the pull request. Frame time under swiftshader is not
a performance number; draws, triangles and programs are.

Reference (mobile, after the scatter LOD landed): default ~140 draws / 0.95M
tris; `near` ~84 / 0.9M. Re-measure; do not quote these.

## passes the census cannot price — the lens

`src/scene/lens.ts` is the whole glass and film in **one** full-screen pass:
contrast-adaptive sharpen (no defocus — it was deleted), chromatic aberration, vignette, the grade
(`film.ts`'s `scapeFilm`, alu only — no lut),
halation (8 taps wherever `quality.halation`), grain. It is one draw whatever it does, so its cost is fill: a fixed
fourteen fetches a pixel (sharpen eight, aberration two, source one, …), eighteen
more with halation. No focal pass, no depth read.

| tier | post chain | `halation` |
| --- | --- | --- |
| minimal | off — no composer at all, no msaa | false |
| mobile | off; the canvas itself takes 4× msaa (`canvasAntialias`) | false |
| desktop | on, 4× msaa | true |
| ultra | on, 8× msaa, + SSR, anamorphic, TRAA | true |
| any, `runtime.effects=all` | on | true |

- The taps are compiled into the program as a constant array: a different count
  is a different program, and 0 compiles the defocus out.
- `look.lens` (the pass's one uniform, `uLens`; the strengths are constants in `lens.ts`) scales fringe, vignette, halation and grain together, live; `look.lens=0`
  is the lens with no blur (the branch skips the disc) — the A/B for its picture.
- To see or price the chain on the mobile build:
  `studio shot --set runtime.effects=all --rebuild` (expect several times the draws).
- A new screen-space effect that reads the same pixels **folds into the lens
  pass** rather than appending one; a new pass is a draw and a full-frame
  read+write on every post tier. Argue cost as taps × covered share of the
  frame, and show `programs` did not grow.

## measure the first load (CPU side)

```sh
bun run scape:bench                    # mobile: survey · terrain · dressing ms, + a fingerprint
bun run scape:bench --tier ultra       # the heaviest dressing (minimal|mobile|desktop|ultra)
bun --cpu-prof-md --cpu-prof-dir=.scape/prof scripts/scape-bench.ts --tier ultra
sed -n '/Hot Functions/,/Call Tree/p' "$(ls -t .scape/prof/*.md | head -1)" | head -30   # newest profile, self time first
bun --cpu-prof-md --cpu-prof-dir=.scape/prof scripts/scape-map.ts --stats   # the survey (+ the stats)
bun run scape:map --stats              # the structural numbers a speed-up must not move
```

`--cpu-prof-md` writes a grep-friendly markdown profile (self/total per
function, callers); plain `--cpu-prof` writes a `.cpuprofile` for a viewer. A
browser trace (Performance panel, "Evaluate module") is the same work under V8.
The fingerprint and `scape:map --stats` are the proof a build-time speed-up is
exact — the procedure is in `scape-verify`.

## levers that already exist

- **`landscape/stand.ts`** — plants sown under the camera, one draw a stand.
  `quality.turfTufts` caps the grass (20 triangles a tuft, gone past 64 m of view)
  and a sixth of it the corn (56 a clump, gone past 130 m). Dense small things
  belong here as a `Sower`, not in the archipelago-wide scatter.
- **`landscape/scatter-lod.ts`** — every scattered family is hidden when its
  typical instance projects under `lod.pixels`, and close in is drawn as culled
  `lod.tile`-metre tiles instead of one world-wide mesh (`lod.wide` is the
  switch-over). New scatter goes through `dressing.ts`'s `stamp` and gets this
  for free; a new instanced system outside the dressing sets a real
  `boundingSphere` and `frustumCulled = true`, or joins a tiling of its own.
  A family heavy up close gets a **far form** (`FAR_FORMS` in `props/index.ts`):
  drawn under `lod.coarse` pixels, and cut into smaller tiles (`CROWN_TILE`).
- **`landscape/detail-order.ts`** — a merged hero mesh sorted by part size
  (`sortByPart`), so a frame draws only the prefix it resolves (`setDrawRange`
  off `resolvedCount`, on `lod.pixels`). Use it for any big static merge; it
  wants a triangle soup and costs no second geometry.
- **census rows are what is *visible*, not what is drawn**: tiles outside the
  frame are listed and then culled. The `tris` on the shot line is the truth.
  On desktop that line sometimes holds a shadow-map frame too (twice the draws);
  compare shots with matching draw counts.
- **`quality.ts`** — every count is per tier (`AtmosphereQuality`). A new cost
  needs a mobile answer: a smaller count, or 0 and a graceful absence; and an
  `UNLOCKED_FLOOR` entry so `runtime.effects=all` still draws it as itself.
  `quality.test.ts` pins the ladder (each step down no dearer) and the floors —
  extend it with the new field.
- **shader tap counts** — `detailTaps` (1 = the lite ground path on
  minimal/mobile: one soil read for grain + relief normal; 6 = that + relief march + macro octave + puddles), `reliefSteps`,
  fill-rate levers, each compiled per tier. `CONTACT_SLOTS` (`caster-light.ts`, casters a fragment reads from its cell on close frames) is one number for every tier.
- **world-sized sheets** (the cloud deck) — each is a
  full-frame blend. If the thing is a function of where the fragment is, it is a
  term in the aerial chunk instead (`groundFog`, `seaSmoke` and the haar's column in `aerial.ts`
  replaced the flat mist, the upright mist cards, the sea-smoke and the night-bank sheets: no draw, no overdraw, every tier). Otherwise a gradient across a
  world-sized quad belongs in a texture read in world metres (as the weather bank is), never
  in vertex colours on a subdivided plane.
- **CPU build** — `surveyArchipelago` is memoized on config content. Hot loops
  use `hypot`/`hypot3` from `src/scene/hypot.ts`, never `Math.hypot`.

## rules

- Draw calls are the budget on mobile; triangles second; fill-rate (transparent
  full-screen sheets, post passes, tap counts) third.
- Never trade a determinism or a structural number (`scape:map --stats`, the
  bench fingerprint) for speed without saying so in the pull request.
- To *look* at what a cut did, the `scape-studio` skill; to *check* it, `scape-verify`.
