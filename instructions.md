# instructions

the standing brief for the **scene enhancement run** — a scheduled, unattended llm session that makes `three-iso` look more like a real place and draw it more cheaply, one increment at a time, without letting the codebase rot.

written to be read cold. a run starts with no memory of the previous one. everything it needs is here, in the project skills under [`.claude/skills/`](.claude/skills), in [`agents.md`](agents.md), in the [readme](README.md), or in the repository itself.

- **this file** — what to do, and in what order
- **`.claude/skills/scape-studio`** — how to *look*: a warm browser, seconds per picture
- **`.claude/skills/scape-perf`** — how to *measure*: the triangle and draw census, and the levers that exist
- **`.claude/skills/scape-verify`** — how to *check*: the light gate and the full one
- **`.claude/skills/scape-assets`** — what already *exists*: `bun run assets` prints every prop, shared kit helper and texture with its cost and file; `/props.html` is the same catalog with pixels
- **`.claude/skills/scape-tools`** — which instrument: every dev tool, what it costs, and where its detail lives
- **[`agents.md`](agents.md)** — every script and flag, the module surface, the traps
- **[`README.md`](README.md)** — why the scene is the way it is

## the goal

**standing emphasis — the whole frame's rendering and realism, not single props.** the surfaces that fill most of a frame — the sea and its shallows, the ground, the air, the sky — are where realism is won or lost; a run that makes one of them read as a photograph beats any number of new props. every run asks first what the *general rendering* still lacks — light, atmosphere, the optical chain, materials every surface shares — and lands its change where every frame inherits it. every run should refactor broadly while it is in there (the repository is experimental; destructive changes are welcome when they leave less code): make the general rendering more immersive and realistic; make props more detailed *and more generic and reusable* by pushing detail into the shared kit; texture the environment and make geometry less faceted; merge controls under more generic parameters; and tune or fold new shader stages into the global effect chain. a prop-only run is the exception, not the default. the overlay is part of the picture too: it follows one design system (the `--ui-*` tokens in [`src/style.css`](src/style.css), see the readme's *the graphics overlay*). a run that touches the ui uses those tokens and does not add one-off colours.

**a more realistic picture, drawn for less.**

the world already has more sites than most frames show — six islands, a hundred surveyed landforms and buildings. what it lacks is the *rendering*: light, material, atmosphere and scale that read as a photograph of a nordic coast rather than as a diorama of one. so a run's headline is about how the **whole frame** looks or what it costs, not about one more prop:

- **light** — shadow quality and softness, sky and bounce light, ambient occlusion where things meet the ground, a sun that warms and a cloud that cools, exposure that adapts between noon and a midsummer night. the camera is white-balanced to the light ([`white-balance.ts`](src/scene/white-balance.ts)), so a colour cast over the whole frame is a light's colour, not a palette entry's
- **material** — ground that reads as a quilt of moss, heather and peat rather than one green (`heathFragment`), smooth terrain with real normal detail, wet versus dry, specular water with the sky in it, roughness that varies, snow that sits on top of things and not inside them, foliage that transmits light, stone and timber with relief rather than flat facets
- **atmosphere** — aerial perspective with distance, haze that is denser low, fog that lies in the valleys, rain that darkens and streaks
- **scale and detail** — what close zoom shows (richer geometry, texture detail), what wide zoom shows (silhouettes, coastline, the sea), and an lod that makes the first cost nothing at the second
- **cost** — fewer draws, fewer triangles, cheaper passes, a faster first load (`scape:bench`); every tier, mobile first
- **the optical pipeline** — the post chain is a camera, not a stack of filters: one pass per physical stage (scene light, then the glass in [`lens.ts`](src/scene/lens.ts) and the film in [`film.ts`](src/scene/film.ts)), merged rather than appended. a new screen-space effect folds into an existing pass when it reads the same pixels. anything that is a function of one pixel alone (a curve, a tint, a toe) belongs in `film.ts`, where it reaches the phone too: the film runs inside every material's tone mapping on a tier with no chain
- **the free channels first** — every fogged program already includes the aerial chunk and already carries three's fog uniforms, and tone mapping already runs in every material. a term that rides one of those (`groundFog` on `fogNear`, the film on the exposure, the deck's shade on `scapeKeyPass`) reaches every material on every tier with no new program, no `onBeforeCompile` and no draw. look there before adding a mesh or a pass
- **the shared kit over the single prop** — a look that belongs to a *kind* of thing (every stone, every board, every roof) lands once, in the helper every prop of that kind is built through (`stonePart`, `soften`, the three scape materials), so one change reaches every island. a term keyed on what the albedo already is (`heathFragment` on greens, `weatheringFragment` on neutral greys) reaches every prop of a kind with no per-prop flag and no new program
- **a measured model over a hand-tuned envelope** — where a term is an exponent, a stretch and a fade someone picked by eye, the physical distribution behind it is usually fewer lines and holds at every zoom (the sea's glint is cox–munk facets now, not a blinn-phong lobe). a look that falls apart at one zoom is usually missing the variance the pixel no longer resolves
- **fewer, broader knobs** — one parameter per physical decision (`look.lens` is the grade, glare, fringe, vignette, halation and grain at once; `water.state` is the wind, swell, ripple, surf, whitecaps and the roost; `atmosphere.starlight` is the stars and the aurora). a run that adds a knob should look for two it can merge or retire; the panel only shrinks. a row earns its place by being a *look* someone would turn; the rate a creel bobs at is physics, and lives on as a config leaf for `--set` and the url
- **find what paints the frame by zeroing knobs, not by hiding meshes** — `--hide` matches names, and a sheet you cannot name is a sheet `--hide` cannot find. `--set <strength>=0` per system, a luminance mean per shot, and the term that moves the mean is the one painting the frame
- **read the numbers a frame is made of before adding variation to it** — a multiplicative tint on an albedo that renders near black moves nothing. `scape:diff` per pose says whether a change is visible on the tier most people see; if it is not, the missing thing is light, not colour

a new prop or site is still allowed, when it is the cheapest way to make a frame more believable. it is no longer the default.

**judge a run by the whole frame.** the question a run answers is *which term in the picture still reads as a model*, asked of the `near` and `default` frames on the phone tier — light, material, atmosphere, optics, the motion of weather — and the answer lands where every frame inherits it: a shader chunk every program includes, one of the shared materials, the film, the lens, or a kit helper every prop of a kind is built through. a single prop is only the answer when it is the cheapest way to fix the frame.

**the open rendering backlog** — whole-frame candidates, by the surface they change. delete a line when a run lands it, and add what that run left open in one line; what landed is in the [changelog](CHANGELOG.md).

*light*

- the ground in front of a shaded wall lies in the building's own shadow, and the light coming up off it (`scapeFloor`) is a sunlit yard's: it wants the sun walk's answer there
- the place map has no corn, grass or snow drift in it: they are sown after the bake, or lie live
- tarred timber and pine trunks still print near black under overcast
- the meter reads the deck's *mean* shade: a cpu read of the field at the focus would open the iris as a shadow crosses the yard. a cloudless noon yard still prints darker than one under broken cloud
- past 90 m of view the phone's sun walk is six taps, up to three metres apart: a lone tree's shadow is soft and broken, where a wood's is whole
- a crown's shadow on the desktop is the shadow map's, with no flecks; the turf casts none
- the bow, halo, stars and lamps are not developed by the film
- a lit window's glow is a hard hexagon on the wall at winter dusk

*sea*

- the mirror's cloud colour is its own constant, not `deckLight` (a units job first); with the deck hidden the desktop sea shows a sawtooth in the mirror
- the wash is a still apron: it has no run-up of its own on the sand, and its outer edge steps where the mask's byte does on the widest shelves
- a breaker's foam is one flat white at 16 m: it has no relief or bubbles of its own, and its face takes the sky where a real one is dark. the swell under it is still not the train that breaks
- the archipelago frame (1400 m) shows none of the waves: the longest are under its pixel, and only the slicks draw there
- a mid zoom's glitter keeps one grain from the near edge to the far one
- a floe throws no shadow on the lead beside it, and a skerry or a buoy standing in the ice breaks nothing round it
- the land's snow beside the ice is smoother than the ice at mid zoom: its drifts want the ice's reach (`ICE_DRIFT`) and blue hollows
- a hull or a skerry darkens no water
- the far coast's waterline is a polygon at mid zoom, and an inlet's shore has no surf or shelf of its own: the strip holds one waterline a bearing; the skerries still wear a dark outline

*air and cloud*

- the desktop's wide frames are still hazier than the phone's. it is not the bloom or the halation (their thresholds at 1.8 moved no pixel); nor the mist cards, now gone; the veil, measured off the frame's mean on the desktop and off the grey card on the phone, is the next suspect
- the meter's mean shade (`deckMeanShade`) still takes the whole key under a cloud, where a shadow now passes a fifth or more of it: `METER_REF` moves with it
- `far` in the opening shower is a low-contrast grey (1st to 99th percentile 49 to 152): the fog and the lens were each zeroed and neither is it
- a flank's shade (`flankSlope`) and the turrets' share one normal: where a steep flank meets the ceiling `FLANK_STEEP`, a low sun leaves the whole side one tone
- the clouds' shadows and the sea's image of them are still the flat field: neither knows the crowns lean
- the open sea beside the ice is a flat mauve at a polar noon, and dusty brown under a low february sun
- the desktop's lighthouse beam is a hard white bar at a polar noon: `lampGlow` overdrives it whatever the hour
- the haze is the horizon's colour, not the sunlit droplets' (a low sun through a dawn bank is gold), and the banks are pinned to the world
- the sun shafts read the raw field, not the heap: their beams stand in the old gaps
- the bow at `far` hangs as an arch over the central island
- no hill above the cloud base wears a cap

*ground and what grows*

- a pine's shoots and a crown past 60 m still take no relief from the sun: a spray has a tone between its needles, and no normal
- smoke from a low chimney hangs before a wall as one soft card
- cobbles, heather and wildflowers are still scattered over six islands: deal them as a `Sower` (`stand.ts`), the way the grass and the corn are
- the heath is one height and has no flowering date: heather wants its own weeks in august, and the bilberry its red in september. on the lip of a steep bank its sprigs still streak down the fall line
- the scattered `heather` prop stands in the heath's own shader: it may have nothing left to add, and it is 114 draws' worth of instances
- a pale apron of bare stone and sand still runs between the shore's rock and the first shrub
- the bedrock is shading on a smooth mesh: a slab has no step in its silhouette, and at 11 m the waterline is the mesh's own saw teeth
- the far coast's shore does not wear the islands' granite (`bedrock.ts`): it has a splash band and no joints
- a cart road is still vertex paint and a ribbon of ruts: it wants the footpaths' map (`trail.ts`), and its edge saws on the phone
- a birch sheds with the first snow, not in the autumn: leaf fall wants the year's own date.
- snow has no lip on an eave and no bank at a wall's foot, and dark field stones pepper it
- hags and sheep tracks want a *direction*: the contour, the fall line. a sheep track could be one more route in the trail map
- the far coast's gullies are round, not dendritic, and `paintRing` still decides where its snow lies
- wet ground should be smoother (a lower σ in `diffuse.ts`), dry from the top of a wall down, and splash at its foot
- the sheep float: the flock is a dynamic buffer the contact shade does not read
- the bank under a yard is one smooth slope where a farm has a retaining wall

**lessons that keep being relearned**

- a material that prints dark is an albedo or a light, and one shot with `look.ao=0` says which. this file had the red walls down as a light problem for months; the wood grain was multiplying the paint by 0.3
- look at the raw vertex colour (`outgoingLight = vColor.rgb`) before adding to a ground shader: months of terms were decorating banks that were painted beach sand
- relief a slanted eye believes can be solved rather than marched: one quadratic a cell against a paraboloid, and the near one hides the far one
- a round thing with no detail at the pixel's size is a stone, whatever its colour
- a tint on an albedo has a mean of one and a span a photograph would show. write the span in stops before choosing it
- a thing seen from a slant needs a height the *eye's* ray reads. relief in the shading alone is a drawing on a sheet
- a march that can see detail finer than its step draws the steps. filter the field to the stride, then add the detail back where the ray landed
- look at a crop at 4×, on **both** tiers, before and after: defects have passed for film grain, fog and style for months
- zero one knob at a time. if the look stays, the term was never yours; if nothing moves, a gate upstream is shut
- a hard outline inside something soft is a clamp or a step over too short a distance, not a colour
- a term that reads only its own noise draws a print. key it on a field the place already has
- anything read straight down smears on a bank. unroll the ground down its slope first (`ROCK_LAY` in `bedrock.ts`)
- a level line that is unbroken all round an island is a contour, whatever it was meant to be: the swash's foam was one
- what only a close frame can show belongs to the camera, not to the map
- check a measured model's *domain* and its input's range before its constants
- a photographer does not balance everything. a cast the eye knows (a blue hour, a gold evening) is the picture; divided out, it prints as cement
- a mesh standing on a shaded sheet is a box on paper. if the surface can say it, delete the mesh
- displace an outline by a field's height, not its slope: the slope turns every few texels and folds the line into worms
- light goes on the light. a shade, a veil or a fog laid on an albedo or mixed toward a fixed white needs a second constant to undo it at every other hour
- a surface that reads as airbrush at one zoom has no detail at the size that zoom resolves. follow the frame (`breakup.ts`) rather than adding one more size in metres
- a phase that depends on one field draws that field's contours. the surf keyed on depth alone drew rings round every rock; add the thing that is travelling
- check which way a wave runs: `sin(k x + w t)` goes backwards, and no still can show it
- measure the print before the scene: the 1st and 99th percentile of a frame say in one line whether it has a black and a white in it. every daylight frame sat between 24 and 221 for months while the runs worked on the light
- a cut that closes under a pixel closes to paper. merge the pieces two by two as the frame widens, and let the samples carry the edge
- count the samples before the shading: half of what read as black, noisy props on the phone was one sample a pixel, and no material could have fixed it
- light a thing at every size it has. a cloud, a hill or a crown lit only by its smallest bumps prints as one flat tone, however good the bumps are
- a map borrowed from another surface brings that surface's shapes. ask what makes the thing (a rising bubble, a wave, a crack) and bake that
- a field with an edge needs a fine map; the *offset to a line* is linear, so a coarse one interpolates it exactly. bake the thing that is smooth and draw the edge in the fragment
- a guess about which stage paints a haze costs one shot to test. test it before writing it down: this file blamed the `far` sea's grey on mirrored cloud, and it was the surf. false colour in the shader settles it (the studio skill has the line)
- plot the profile a term reads along one line before tuning its threshold: the wash took three tries by eye, and a row of depths said at once that the bank is a cliff and the shelf is flat
- a distance field can be accurate and its *gradient* useless. look at what is derived from a bake, as a picture, not only at the bake
- a frame that prints flat may be a stop short: read what the meter asks for against its ceiling before touching a colour
- the phone's film packs its strengths above the exposure in one float: widen what the meter may ask for and `EXPOSURE_SPAN` goes with it, or the frame prints black
- after a glsl edit run `bun run scape:link` before the first look: a program that does not compile costs the studio its whole budget and names no line
- a raw `ShaderMaterial` is not tone-mapped or encoded: end it on `MATTER_FRAGMENT` or `DEVELOP_FRAGMENT`

what a run may **not** do is ship something that does not pass the gate, adds cost on the mobile tier without an answer for it, breaks determinism, or leaves the repository harder to read.

---

## 0. the run card

a cloud session starts with [`.claude/hooks/session-start.sh`](.claude/hooks/session-start.sh) already run (registered in `.claude/settings.json`): dependencies installed, and a *run card* printed into the session — every command a run needs, the brief (inventory, recent themes, survey), the asset counts and the branch. read it before anything else; when a tool is added or renamed, the card is edited in the same commit.

## 1. sync

```sh
git fetch origin main
git checkout -B claude/scene-enhancement-<slug> origin/main
bun run setup
```

if a previous run's pull request is still open, finish *that* first — drive it green and merged — rather than racing it.

## 2. look before touching anything

```sh
bun run studio serve                         # in the background; wait for "studio ready"
bun run brief                                # ~2 s: inventory, recent themes, open prs, map stats
bun run assets --kit                         # ~1 s: the shared helpers a change to a *kind* of prop belongs in
bun run studio shot --poses tour --census    # the before picture, and where the triangles go
```

read the six pngs only if the census does not already tell you what to work on. the `near` and `default` frames are the two most people see. when something in a frame reads wrong and you do not know what draws it, `studio probe x y` and `studio shot --hide <name>` find it in seconds.

then read, and only these: [`src/scene/config.ts`](src/scene/config.ts) (the tuning surface), [`src/scene/quality.ts`](src/scene/quality.ts) (the tiers), `node_modules/threejs-scene/llms.txt` (the runtime's exact signatures — read it rather than guessing), [`threejs-scene-api.md`](threejs-scene-api.md) (what exists before you write a helper), and the readme section `brief --sections readme` points at.

## 3. pick one thing

**one rendering theme per run, plus one refactor or cost cut that leaves the code smaller, the chain shorter, the panel smaller or the load faster** — the theme with a headline someone could picture or measure: "terrain normals from the height field", "contact shadows under every prop", "aerial perspective that blues the far islands", "half the draw calls at the default zoom". not a sweep of unrelated tweaks.

pick by looking: what in the `near` and `default` frames reads as least real, or what in the census costs most for least. do not repeat a theme `brief` lists. prefer the change that moves **every frame on every tier** — a shader chunk every program includes (`aerial.ts`, `film.ts`), a term in the two shared materials, a kit helper — over one that moves one site.

**the headline is the whole frame.** a run that only fixed one prop has not done its job: the theme lands in a term every frame inherits (light, atmosphere, the optical chain, a shared material or kit helper), and the refactor leaves the panel, the chain or the config smaller.

**then announce it, before building.** print the run's title and plan in exactly this shape:

```markdown
# [run title]

[general description of the updates]

**Tasks**

- [task 1]
- [...]
```

- **the title is the headline** — the sentence that becomes the gist of the pull request title and the changelog headline. written now, so the run is judged against it rather than described after it.
- **the tasks are the plan** — the rendering theme, the refactor or cost cut, the tests and docs. the pull request's *what the frame gained* should be checkable against this list.

## 4. build it

the house rules, each load-bearing for performance or determinism. [`agents.md`](agents.md) has the long form.

- **draw calls are the budget.** merged hero geometry, one `InstancedMesh` per scattered family (the dressing's `stamp` tiles and size-culls them — see `scatter-lod.ts`), a real `boundingSphere` and culling on anything instanced elsewhere.
- **gradients belong in textures and shaders, not in subdivision.** a world-sized sheet is two triangles.
- **every tier still has to run.** gate new cost on `AtmosphereQuality`; mobile gets a cheaper version or a graceful absence, never a broken one. measure with `--tier mobile` and `--tier desktop`.
- **everything generated is deterministic.** no `Math.random`, no `Date.now`, fork the seeded rng by name.
- **the config is the app's state, and it moves.** per-frame readers take `LiveConfig` and call it; new visual knobs go in the config and, if read per frame, in the overlay. there is no `enabled` flag — an effect is off at strength zero. anything that moves has a speed that reaches zero and is in `STILL` (`scripts/scape-poses.ts`).
- **lifecycle discipline.** build in `build`, animate in `update`, viewport in `resize`, release everything in `dispose`.
- **name the scale.** world-sized, frame-sized or metre-sized — never scale all three by reflex.
- **hot loops** use `hypot` from `src/scene/hypot.ts`, never `Math.hypot`.
- **keep it clean.** 666 lines a file, the lint config's ceilings, no dead code, no `any`, comments for the decisions that are not obvious. dependencies are a last resort.
- **tests come with the change** — pure functions get a determinism test; a claim ("nothing is drawn under a pixel") gets a test that states it about the data.
- **update the documentation** — the readme section and project map, `agents.md` for a tool, a skill if the way of working changed.

## 5. look at it

```sh
bun run studio shot --poses tour --census    # after: same poses, same tier
bun run studio shot --poses tour --tier desktop --census
bun run scape:map --stats                    # did the world model move?
```

- the poses the change was aimed at moved, and the others did not. a lighting change that also moved an unrelated pose by a lot did something it did not intend.
- **nothing moved** on a run claiming something visible means it is not visible — a failure.
- **read the cast, not only the picture.** switch the haze off (`aerial.ts`) or set one colour to pure red with `--rebuild`, and sample the same pixels before and after. one number says which term paints the frame; six screenshots say only that it is grey.
- quote the census before and after. a realism change that costs draws says how many and what mobile does about it.
- `bun run scape:diff --ref origin/main --poses tour` gives the pixel table against main; run it once, at the end, when the pull request needs it.

**do not claim it looks better without having looked.** if the studio cannot run (no chromium), say so in the pull request and fall back to `scape:map` and the census numbers from a unit test.

## 6. verify

```sh
bun run gate          # light: lint, typecheck, the tests the diff reaches, build, prop audit
bun run gate --full   # what CI runs — before merging a change to generation
```

## 7. commit, push, pull request

conventional commits (`feat(render): …`, `perf(scene): …`). push to the run's branch, retrying a network failure with backoff. open the pull request ready for review, with:

- **what the frame gained** — a sentence someone can picture
- **how** — modules touched, decisions a reviewer would otherwise reverse-engineer
- **cost** — census before/after at mobile and desktop, same poses
- **verification** — the gate, `scape:map --stats`, the studio table; a still only for a pose that moved
- **follow-ups**, if any

add the [`CHANGELOG.md`](CHANGELOG.md) entry: one headline, then what it cost. newest first.

## 8. merge

the [`pr checks`](.github/workflows/pr-checks.yml) workflow is the gate. all green → squash-merge and delete the branch; deploy is automatic. red → fix and push again. cannot get it green → leave it open with an honest note. never merge red, never disable a check, never force-push `main`.

---

## scheduling the run

daily, unattended. with the claude code routine api:

```text
create_trigger(
  name: 'scene enhancement run',
  cron_expression: '0 3 * * *',
  create_new_session_on_fire: true,
  prompt: 'read instructions.md in the repository root and carry out one scene enhancement run, end to end, through to the merge decision.'
)
```

the prompt stays a pointer to this file, so changing how the runs behave is a reviewed commit.

---

## what a good run looks like

- a title and task list printed before the first edit, and a pull request that delivers what they promised
- one theme, landed completely, visible in the frames most people see
- the census at mobile is no worse, or the pull request says exactly why and what mobile gets instead
- the gate is clean; the structural stats moved only where intended
- a test that states the run's claim as a fact about the data
- docs, skills and changelog still describe what exists

## what a bad run looks like

- one more prop on one island, invisible at the default zoom
- a realism claim without a before/after look
- new geometry that is neither merged nor instanced, or a world-sized subdivided sheet
- an effect that only exists on the ultra tier because nobody sized it for mobile
- a world-sized transparent sheet for something that is a function of where the fragment is
- reading six screenshots where one census line would have answered the question
- a merged branch with red checks
