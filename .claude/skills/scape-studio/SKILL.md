---
name: scape-studio
description: Look at the three-iso scape from a warm, long-lived headless browser — photograph poses in seconds instead of minutes, move the camera/hour/season/any knob live, hide meshes, probe what paints a pixel, and read a per-mesh triangle and draw census. Use whenever a run needs to see the scene, debug a visual, or check what a change did to the picture.
---

# scape studio

One chromium page, kept open in the background, serving the scape through vite's
dev server (:4175) and driven through the page's `?bridge` remote
(`src/bridge.ts`). The first look costs one scene build (~60 s under
swiftshader); every look after that is a few frames (~5–15 s). The page reloads
itself when a source file changes, so edit → look → edit needs no restart.

## start it once per session

```sh
bun run studio serve          # run with run_in_background; prints "studio ready on :4199 (vite :4175, swiftshader)"
bun run studio serve --gpu    # real adapter: faster, noisy — never for anything you will compare
bun run studio status         # is it up? which tier is the page on?
bun run studio stop
```

Wait for `studio ready` before the first look. A client call with no daemon exits
2 with `no studio on :4199`. `SCAPE_STUDIO_PORT` moves the control port. A change
to `scripts/scape-studio.ts` itself needs `stop` and `serve` again; a change
under `src/` reloads by itself.

## look

```sh
bun run studio shot --poses tour                       # default near far noon night winter
bun run studio shot --poses near,noon                  # comma list: names out of the tour
bun run studio shot --poses fog                        # the ground fog: dawn, noon, and mist off, at a zoom that resolves a strand
bun run studio shot --poses canopy                     # the diffuse brdf (`diffuse.ts`): the dry yard down-sun, across and into the sun — canopy hotspot, rough back-scatter; overcast relief shows in `near`
bun run studio shot --poses grove                      # crowns: tree shadows and flecks over open turf, morning and afternoon, cloudless
bun run studio shot --poses chapel                     # any named set in scripts/scape-poses*.ts (an unknown name shoots the default pose)
bun run studio shot --zoom 12 --time 0.5 --set camera.focusX=-12 --set camera.focusZ=11 --name yard
bun run studio shot --zoom 32 --time 0.32 --name mid             # the island ground at a width that resolves its banks — the tour's wide frames draw an island a few dozen pixels across
bun run studio shot --zoom 9 --time 0.42 --set camera.focusX=-9 --set camera.focusZ=12 --set weather.time=0 --name paths   # treads, paving and bare earth (`trail.ts`); add --season 0.95 for trodden snow
bun run studio shot --rot 135 --season 0.95 --name winter-lee      # yaw, and the year 0..1
bun run studio shot --set weather.time=0 --set wind.strength=0.6 --name clear-wind
bun run studio shot --set archipelago.worldSize=1800 --rebuild --name wider   # build-time knob
bun run studio shot --set runtime.effects=all --rebuild --name all            # every effect on the pinned tier
bun run studio shot --tier desktop --name desk          # reopens the page at that tier (sticky)
bun run studio shot --frames 12 --name settled          # frames drawn before the shutter (default 4)
bun run studio shot --poses near --census               # picture + top 12 meshes by triangles
bun run studio census                                   # top 40 of whatever is on screen now
bun run studio shot --hide sun-shafts,cloud- --name bare  # the same look without those meshes
bun run studio probe 0.5 0.2                            # meshes under that point of the last look
bun run studio eval "scape.read('season.time')"         # any expression in the page, `scape` is the bridge
bun run studio eval "scape.find('far-shore').geometry.attributes.color.count"
```

Output per pose: `name  secs  draws N  tris X.XXM  err N  -> .scape/studio/<name>.png`.
A non-zero `err` lists the page's console errors under it.

## the bridge (`window.scape`, what `eval` has in scope)

| call | does |
| --- | --- |
| `write(path, value)` / `read(path)` | a dotted config leaf, the same path the panel and `--set` use |
| `reset()` | every leaf back to the opening config; un-hides. Every `shot` calls it first |
| `rebuild()` | rebuild the scene in place (build-time knobs), no bundle reload |
| `hide(names)` | hide every object whose name *contains* one of these (layer mask); returns the count |
| `probe(x, y)` | named meshes under a canvas point (0..1 from top left), nearest first, max 8 |
| `find(name)` | first object whose name contains `name` — read one field off it |
| `census(limit)` | `{ name, kind, draws, triangles, instances }` rows, biggest first; points, lines, sprites included |
| `info()` | the renderer's counters for the last whole frame: `calls triangles programs geometries textures` |
| `drawn()` | frames drawn since this mount |

`eval` returns JSON: end the expression on a number, string or plain object, never
on a mesh. It runs in the same queue as looks, against the state the last look left.

## what paints that?

`probe` the point (names, nearest first), then `--hide` the suspects one shot at a
time — far cheaper than reasoning from pixels. When the culprit is a *shader term*
rather than a mesh, zero its knob instead (`--set atmosphere.mistAmount=0 weather.time=0` for the
ground fog — it is in every material, there is no mesh to hide; `--set atmosphere.cloudCover=0`,
`terrain.detailGrain=0`, `look.ao=0`, `look.lens=0`): one shot per
suspect. For a wide frame that reads grey, strip the air first —
`--set atmosphere.fogDensity=0 --hide cloud,squall,mist` — and look at the
bare land and sea: what is still wrong then is material, not atmosphere. Hidden meshes come back on the next look.

When every knob leaves the look standing, paint the *terms* instead: before the
chunk's last line add `if (uMirror > 90.0) outgoingLight = vec3(termA, termB, termC);`
and shoot with `--set water.mirror=95 --set look.lens=0`. One shot shows where each
term acts; it found a surf collar the backlog had down as mirrored cloud.
Pick a live uniform as the switch (a baked one never fires), and take the line out after.

A dark that survives `look.ao=0` is not shade, it is albedo: look at the kit's
tints (`props/upright.ts`, `boards.ts`, `weathering.ts`) before the light. Two
runs blamed the light for red walls the wood grain was painting black.

## traps

- **`--hide` matches inside words.** `rain` hides `terrain` too, and the land
  goes with the shower. Read the census names first; `squall-1`, `sun-shafts` are safe.

- **a season, hour or zoom jump cuts the iris; a `--set` of the weather or the
  cover does not.** For a brightness A/B on those, add `--frames 30` or the
  frame is caught mid-adaptation.

- **`page not ready within the budget` after a shader edit is usually a program that failed to link** — the overlay card says so (`[FAIL] <program> · Fragment shader is not compiled`) but no page error is thrown, so `err` stays 0. Stop the studio (one software browser at a time) and run `bun run scape:link`: the failing line in ~15 s. GLSL ES 3.0 reserves words GLSL 1 did not (`patch`, `sample`, `centroid`, `smooth`, `flat`, `input`, `output`) — never name a local after one. The ground program also joins every kit chunk, so grep `src/scene/props` before naming a new glsl function: `scapeCrown` and `scapeClump` were both taken.

- **`--set` takes one leaf a flag.** `--set a=1 b=2` applies `a` and silently
  drops `b`: write `--set a=1 --set b=2`. An A/B that "moved nothing" after a
  multi-leaf `--set` is the second leaf never applied.

- **a dark or odd colour on the phone only is an undeveloped shader.** A raw
  `ShaderMaterial` has to end on `MATTER_FRAGMENT` or `DEVELOP_FRAGMENT`
  (`film.ts`); without a chain nothing else encodes it. Shoot both tiers.

- **`--tier` sticks.** A shot with `--tier desktop` leaves the page on desktop;
  the next look without `--tier` is still desktop. Pass `--tier mobile` back —
  and pass `--tier` on *every* A/B shot, or a "before" on one tier is compared
  with an "after" on the other (a whole run once read +30 levels from that).
- **`--name` is ignored with `--poses`.** A pose shot always writes
  `<pose>.png`, overwriting the last one; copy the before frames aside
  (`.scape/before/`) before an A/B.

- **The studio opens on the mobile tier.** The ground draws through the one-tap
  path there (`quality.detailTaps` 1), so a shader change made only on the
  six-tap path (wear map, relief march, puddles) is invisible in a
  default look. If a shot does not move after a ground-shader edit, shoot again
  with `--tier desktop` before you decide the edit did nothing.

- **A frozen picture after an edit means vite died, not that the edit did
  nothing.** A look that returns in ~4 s, identical to the last one, after a
  `src/` change: `studio stop`, `studio serve` again. And the first look after a
  reload can land mid-rebuild (the far default pose, horizontal tearing) — when
  the picture is not the pose asked for, shoot it again.
- **The page opens on `mobile`, which compiles the one-tap ground program.**
  The wear octave, the relief march and the puddles do not exist there, so a
  change to any of them is invisible until `--tier desktop`. The soil's grain
  and relief normal *are* there (one read of `ground.normal`).
- **Wet ground is `rain × wet × (1 − sleet)` of the front.** `--set weather.rain=0`
  dries the ground too, and the opening config's sleet keeps the yard dry; look
  at wetness with `--season 0.55 --set weather.time=0.3`.
- **Every look starts from the page's opening config** (`STILL` applied, clocks
  stopped), then applies the pose and `--set`s — poses never inherit each other.
- **`--rebuild` leaves its build behind.** The next look resets the *config* but
  not the built scene, so it photographs the wider world under default knobs.
  Give the next look `--rebuild` too, or `--tier` to reopen the page.
- **`--tier` is sticky**: the page stays at that tier until another `--tier`
  (a pose that names a tier, like the `wheel` set, moves it too). `status` says
  which one it is on.
- **The default tier is mobile**: no post chain (no defocus, bloom, halation), the
  one-tap ground path, no shadows. The *film* is there all the same —
  `film.ts` runs the grade, the vignette and the grain inside every material's
  tone mapping, so `look.lens` moves a mobile look
  (`--set look.lens=0` is the raw render: no grade, veil, vignette or grain; set `look.lens=0`
  when comparing two frames, or the grain and falloff are in the diff). A change to `post.ts`, `lens.ts`, ground
  detail or shadows is invisible there — look with `--tier desktop`, or with
  `--set runtime.effects=all --rebuild` to put it on the mobile build.
- **`--hide` finds what has a name, and the frame is often painted by what you
  cannot name.** To find which system paints a frame, zero its strength instead
  (`--set atmosphere.cloudCover=0`, `--set water.mirror=0`, …) one at a time and
  compare luminance means; the knob that moves the mean is the one painting it.
  `studio eval "scape.census(300).map(r => r.name).join(' ')"` lists what is drawn.
- **`--name` is ignored with `--poses`**; a shot with `--name` and no `--poses`
  is the default pose under that name.
- **Captures are named by pose and overwrite.** `--poses tour` before and after a
  change writes the same six files; `cp -r .scape/studio .scape/studio-before`
  first, or give the before look `--name`s.
- Live knobs (camera incl. `camera.focusX/focusZ/viewSize/rotation`,
  `daylight.time`, `season.time`, weather, wind, `look.*`, anything read per frame)
  need nothing extra. Build-time knobs (`archipelago.*`, `layout.*`, `dressing.*`,
  `lod.tile`, `runtime.effects`, a prop's shape) need `--rebuild`.
- The studio has **no `--skip`, `--size`, `--post`, `--aa`** — those are url
  flags of `scape:shot`, and a pose's own `skip` is ignored here too. `--hide`
  stands in for `--skip`.
- A look on a page that threw before it was ready (a shader template that throws
  at import, a bad export) fails at once with `page error: …`. Fix the source
  and look again; the page reloads by itself.
- Read the png only when the numbers are not enough; one image costs far more
  tokens than the census line.
- The default pose is the whole archipelago (`camera.viewSize` 1400) mid-shower.
  At ground level: `--zoom 8..20`, `camera.focusX/Z`, a clear sky
  (`weather.time=0`), a daylight hour (`--time 0.45`). `scape:map --stats` gives a
  site's coordinates (home sites are world metres; other islands add their
  `@ (x,z)` origin).

## when to use the other instruments instead

- `bun run scape:map --stats` — structure, no browser, seconds. Always first.
- what the census *means* for cost, and the levers — the `scape-perf` skill.
- `bun run scape:diff --ref origin/main --poses tour` — the pixel table against
  main; the `scape-verify` skill. Slow (two builds): once, at the end.
- `bun run scape:shot` — a cold still (~90 s a pose) when the studio cannot do
  it: `--size`, `--skip`, `--dist dist`, `--post`, `--aa`. `--help` lists every set.
- `bun run prop:map <name> --view front,right` — one prop's mesh, ascii, 40 ms.
- every other tool — the `scape-tools` skill.
