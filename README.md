# three-iso

a production-minded isometric scape in vanilla three.js and [threejs-scene](https://www.npmjs.com/package/threejs-scene): a nordic island with a farmstead on it, three clocks running over it, and a graphics budget that survives contact with a phone.

this readme is the **design record**. most of the non-obvious decisions here are explained, and several of those explanations are bugs that come straight back if the reasoning is discarded. two shorter files sit beside it:

- **[`agents.md`](agents.md)** — the tool reference. every script, every flag, the module surface, the traps. **read this first if you are here to change something.**
- **[`instructions.md`](instructions.md)** — the standing brief for the unattended enhancement run that grows the scene.

```sh
bun install
bun run dev        # http://127.0.0.1:4174
```

---

## working on it

**almost nothing here needs a browser.** world generation, prop building, path planning and the whole palette are pure typescript — no `three`, no gl context, no dom. that is deliberate, and it is what the tooling is built on: the loop between changing a number and seeing what it did should not go through a screenshot.

every command there is, by what it is for. **the flags, the outputs, where the files land and the traps are in [`agents.md`](agents.md)**; `.claude/skills/` carries the how-to for the ones that need a browser or a budget (`scape-studio`, `scape-perf`, `scape-verify`) and an index of them all (`scape-tools`). costs are on a four-core cloud container.

| | command | for | costs |
| --- | --- | --- | --- |
| **setup** | `bun install` | the dependencies, from `bun.lock` | |
| | `bun run setup` | install, find a chromium, check the api digest, start the `scape:diff` reference building in the background, then the brief | seconds; the prewarm runs on, detached |
| | `bun run brief` | where a run starts: file inventory, recent themes, api digest, open prs, the survey's headline, this readme's index | ~2 s |
| **look** | `bun run dev` | the scape on `127.0.0.1:4174`, and the prop viewer at `/props.html` | |
| | `bun run preview` | the built `dist/` on the same port | |
| | `bun run studio …` | one warm headless browser: `serve`, then `shot`, `probe`, `eval`, `census` | ~60 s once, then ~5–15 s a look |
| | `bun run scape:shot` | headless stills of one pose or a named set, into `.scape/shots/` | ~90 s a pose, cold browser |
| | `bun run scape:diff --ref origin/main` | the same poses on another commit, compared in pixels and in structure | minutes; ~40 s once prewarmed |
| **measure** | `bun run scape:map` | the whole composition as ascii, and the stats block (`--stats`, `--json`) | ~1.5 s cold |
| | `bun run prop:map <name>` | one prop as ascii from any of six angles; `--audit` for colour by height | ~0.1 s |
| | `bun run prop:watch <name>` | `prop:map`, again on every save | |
| | `bun run studio census` | triangles, draws and programs, mesh by mesh | seconds, once the studio is up |
| | `bun run scape:bench` | the first load's cpu: survey, terrain and dressing timed, and a fingerprint of what was placed | seconds |
| **verify** | `bun run gate` | lint and typecheck, the tests the diff reaches, vite build, prop audit; `--full` is what ci runs | a minute or two |
| | `bun run scape:link` | do the shaders compile: the first error with its source line, or a pass | ~15 s |
| | `bun run lint` | eslint at `--max-warnings 0`: a warning is a failure | |
| | `bun run typecheck` | `tsc --noEmit` | |
| | `bun test` | every test | ~2 min |
| | `bun run build` | `tsc --noEmit && vite build` into `dist/` | |
| | `bun run prop:audit` | the runtime's `reviewProp` over the whole roster — advisory, fails only on a prop that will not build | ~0.4 s |
| **generate** | `bun run api:digest` | rewrites the committed [`threejs-scene-api.md`](threejs-scene-api.md); `--check` only says whether it is stale | |

nothing ships with lint, typecheck, test or build red. `bun run gate` is all of them as one answer, and ci runs them again on every pull request ([`agents.md` § the gate](agents.md#the-gate)). the page itself takes overrides in its query string — `?tier=`, `?set=`, `?skip=`, `?debug` and more, [listed in `agents.md`](agents.md#url-overrides).

### the ascii instruments

`scape:map` draws the whole composition — ground, beck, footpaths, cart track, steading, landings — and then says in numbers what a picture cannot. it needs no browser, no gpu and no dependency, because [`landscape/survey.ts`](src/scene/landscape/survey.ts) is pure: the ground, the farm, the landings and the network worn between them all resolve without a vertex being built. [`landscape/archipelago.ts`](src/scene/landscape/archipelago.ts) does that for every island and plans the water between them, and the whole command — six surveys and a 96×48 grid sampled over them — is about a second and a half, cold.

the stats block is the part that earns its keep. a beck that failed to trace, an island that drowned, a pasture that never found room and a set of footpaths that collapsed to nothing are all *invisible* in a still at the default pose, and all of them are one field here.

`prop:map` is the same bargain one scale down, on the runtime's z-buffered ascii rasteriser. a building forty metres off, at one fixed angle, under a colour grade is exactly the viewing condition that let a gable end poke through its own roof for months — and `--audit`, which names the palette entry every baked facet came from and the height band it covers, turns *"does `faluDark` appear above the roofline"* into one line of output.

the audit has to match in **linear** colour. three bakes the colour attribute out of srgb and that conversion is a power curve rather than a scale, so a swatch compared in srgb does not point the same way as its own facets: matched wrong, the rust chimney lands in the falu bucket and hides the very fault the tool exists to find. hues separate cleanly; the greys (granite, shingle, iron, trim) are near-collinear and trade places, so read those as one family.

### the asset catalog

`bun run assets [filter]` prints the whole inventory as text, in about a second and without a gpu: every prop in `PROPS` with its group (placed by hand, scattered, unplaced), triangle count, size in metres and the file that builds it; every shared kit helper a prop is built through, with `file:line`; and every texture in `TEXTURES`. `--props`, `--kit`, `--textures` narrow it and `--json` hands it to a script. it is the first thing to run before writing a prop or a helper, because the helper usually exists. the page below is the same catalog with pixels; the main page's title card links to it ("asset catalog →") and it links back.

### the prop viewer

`/props.html` is the same question with a gpu behind it, in two modes decided by the query string.

**bare, it is a contact sheet of the whole roster** — every prop drawn at the play angle, grouped the way the scape spends them, captioned with triangle count and metres, filterable. a name is a bad handle for a mesh: `aitta`, `hayRack` and `netRack` are three words that tell you nothing about which one you are looking for. cards whose base is off the ground plane carry the offset in the corner — a few mean it, so it is a flag to look at rather than a failure. every thumbnail on it comes from **one** webgl context which is then handed straight back, because a live context per card is well past what a browser will give you and the sheet is static once drawn.

**`?prop=` names one and gets four orthographic viewports** — top, front, left and the play angle — with a two-density grid in each one's own plane, a wireframe toggle and a bounding box. one renderer and four scissor rectangles rather than four canvases, so what you compare across panes is guaranteed to be the same upload. the three axis panes never rotate: an elevation you can nudge off-axis is no longer a measurement, and you would not notice it had happened.

it is a separate vite entry importing the roster and nothing else from the scene, which is the point — it stays loadable exactly when the terrain, the atmosphere or the post chain is what is broken.

### the captures

`scape:shot` photographs the scape headlessly. the pose, clock, year and tier come off the command line and go in through `?set=`, which addresses knobs by the same dotted paths the graphics overlay and the settings snapshot use — so a knob added to [`config.ts`](src/scene/config.ts) is reachable from a url the day it lands, with nothing wired for it.

three defaults are load-bearing:

- **the tier is pinned, not detected.** `readQualitySignals` answers from cores, pointer and viewport, so an unpinned capture picks a different tier on a laptop than on a build box — and two stills at two tiers are not a comparison, they are two different scapes.
- **it renders on swiftshader, not the gpu.** software rasterisation is slower and exactly reproducible. a real adapter draws the same frame differently machine to machine, which turns every diff into an argument about how much noise counts as noise.
- **the shutter waits on a frame count, not a clock.** measured rather than assumed: a fixed nine-hundred-millisecond settle gave fifty draw calls on one run and a hundred and eight on the next, because the cloud deck and the mist fade in over *frames*.

`scape:diff` builds a reference in a detached git worktree, serves both builds, captures the same poses through both and prints a table. a diff image is written **only** for a pose that moved past the threshold, and the `structural:` line runs `scape:map --json` on both sides to catch a world-model regression no single pose would show. a git ref rather than a stored baseline is deliberate: an unattended run starts from a fresh clone with no `.scape/` in it, so a baseline-file design fails on the exact workload it exists for.

the noise floor was measured, not guessed. two independent captures of the same commit differ in about fourteen per cent of their pixels by one or two levels — float ordering in the post chain — and in **nought point nought nought per cent** at the default tolerance. a zero means zero.

`.scape/` holds all of it and is gitignored. every flag of both, and which file lands where, is in [`agents.md`](agents.md).

---

## what is in the scape

- a deterministic procedural heightfield with editable seed, scale, waterline and palette
- **a mainland coast on the far side of the water**: a wall of hills standing 808 to 1203 metres out, three headlands and three sounds, the tallest summit 103 metres over a sea whose islands peak at 23 — land that carries on outward past the corner of the widest frame the camera has, so the sea *ends* rather than closing again behind a reef. it is the one landform in the scape that nothing can reach: no height field, no route, nothing sited on it, and it stands clear of every terrain patch by fifty metres on every bearing because that is where it is defined to be
- a mainland farmstead on a warped, non-circular coastline, ringed by fifteen offshore islets
- chains of bare rock standing out in the open water between the islands, breaking white on whichever side the swell is running at — and the ferries route around them by the clearance test they were already running
- a cobbled network of paths between every place the farm goes — planned as a graph, worn as desire lines, paved with stones sampled along the treads themselves
- a working boat harbour: a boathouse on piles with a slipway, a net rack, and stakes in the shallows
- **a pier walking out of three of the six harbours to water a keel can lie in**: driven piles cut one by one to the bed under them, a level deck of sawn boards over them, bollards and a ladder at the head — carried out to the last bent the bottom will still take a pile in, standing in about seven metres of water with open sea past the end of it, while the three most sheltered coves get none, because the cove with the best shelter is usually the one with no way out
- **a breakwater across five of the six landings**: a rubble mound tipped out from the shore a shed's width along from the jetty, twelve to twenty-four metres of five-course granite carried out on the shelf at a slant and hooked back across the front of the boats, with a level capping along the crest standing a metre clear of the highest water of the month and an apron of larger stone tipped against the seaward face — sited on the *landing* rather than on the harbour, because the harbour is the cove picked for shelter and the landing is the one picked for a way out, and a way out is a way in for the sea. which hand of the bank it is built on is measured rather than ruled: both are solved and the one that shadows more of the landing's own horizon wins, and an arm that would shadow none of it is refused rather than built. the sixth island keeps its bare jetty, because neither hand of it holds a run of rubble four stations long
- **a fish weir on the one harbour flat the archipelago has**: fourteen metres of wrack-stained drystone wall running out across intertidal ground, ending in a staked ring four metres across with a quarter of its circle left open facing back down the wall — covered by the flood, standing three quarters of a metre clear of a drained flat at low springs, and laid on the home island's harbour precisely because that cove is the enclosed shallow bay the pier refuses to build out of
- **a watermill on the beck of four of the six islands**: a boarded mill house standing on seventy centimetres of field stone at the foot of the fall, a two-metre breastshot wheel turning in a timber frame off its wet gable, and a lade of nine to sixteen metres — a timber trough on trestles, each bent cut to the ground under it — carried down the bank from a mouth on the channel that stands a wheel's head above the sill. the wheel turns on the beck rather than on the wind, so a squall does nothing to it and the fortnight the channel freezes stops it dead; the meadow's burn falls too little over the length of a lade to turn anything, and the ridge has no bank at once off the channel, above the sea and level enough to lay a sill on
- a walled upland hay meadow with a barn, a gate and drying poles
- **a barrow on the skyline of five of the six islands**: seven metres of turf and field stone standing two and a half over the ground it was piled on, ringed with a kerb of set stones and opened at the crown by somebody who thought there was gold in it — sited not by what the ground is like underfoot but by what the mound *looks like from the farmyard door*, so the only tops it will take are the ones whose crest clears every shoulder between them and the farm. the ridge island gets none, because the whole of its dry ground outside the walk is either the farm's already or within a hand's breadth of the tide
- **a snow fence upwind of the cart track on two of the six islands**: a run of driven posts, two rails and gapped laths standing square across the weather fifteen metres *upwind* of the stretch of road that drifts, so the bank it throws lands on the open fell between the two instead of on the track — the first thing in the scape sited from a season rather than from a shape, found where a lee face and a road lying across the wind coincide. four islands have a stretch worth fencing and two of them have nowhere to put one: the home island's setback stands in the sea and the meadow island's in its own farmyard, which the survey reports as metres of drifting road rather than as a blank
- **a bridge wherever a worn way goes into water on five of the six islands**: a level deck of sawn boards on three stringers, set on a course of stone at each bank, with trestles driven into the stream once the gap outgrows a beam and a handrail on the footways and none on the road's — because a cart's hub is what takes a rail off. sited by *where people already walk* rather than by what a hillside is like, which is the one search in the scape that reads the paths instead of the ground, and sized by the water rather than baked: nine metres over the meadow island's drowned channel mouth, eleven over a sea gut on the sound, four and a half on the shield. the crossings it refuses are reported rather than dropped — a channel still tidal there, a cut too shallow to be a channel at all, a gap wider than a bridge, banks at two heights no level deck would reach between — and the home island, whose beck runs through a corner nothing walks to, honestly gets none
- a limewashed chapel on a knoll above the farm — a bell tower with an open belfry and a spire, a stepped chancel, and a walled churchyard with twelve leaning markers in it
- juniper bushes out on the dry upland heath — a low, spreading evergreen that reads apart from the conifers and answers to the same one wind
- **a treeline drawn by the wind rather than by height**: two lines rather than one, mixed by how much open water lies upwind of a point — the wood gives out at about two metres over ground with the sea full on it and climbs to eight and a half in the lee of its own hill — with a margin of stunted spruce at the edge, salt keeping the trees back off every weather shore, birch thickest at the line and shaded out behind it, and juniper heath inheriting the bare tops the spruce gave up
- a lighthouse on the outermost rock of the ring, throwing beams that sweep the water from dusk until dawn
- a shingle bar out to the nearest rock, thirteen metres of it, standing a hand's breadth over mean water — dry ground you walk to the light on, and ground the spring tides close over for a third of the cycle while the neaps never reach it at all
- a croft out on the islets — a boarded, turf-roofed hut with a stone flue and a pair of oars against its blind gable, on the nearest free rock to the harbour it is worked from, glazed on two walls and smoking
- **a wreck out on the rocks the light was built against**: seven metres of surviving hull lying over on her bilge, a row of broken frames with the planking gone from the side that is up and weed-grown strakes still fastened to the side that is bedded, driven onto the *lowest* rock the ring has rather than the tallest — a ledge that stands eleven inches out of mean water and has five centimetres of itself left showing at a spring high tide, which is why it caught her
- **a hand cart on the road of every island**: two wheels at the gauge the ruts were cut at, a load of cut peat, and somebody in the shafts — out of the yard at first light, down to the shore and home again as many times over as the day will take, on a road worked between 40 % and 87 % of the year depending on how long it is. the first person in the archipelago, and the first thing in it whose whole state is an answer to *what time is it*: the working window is the lit part of the day, which at 68° goes to exactly nothing at midwinter, so december has no cart anywhere in the scape and nobody had to write a december case
- sheep on the rough grazing outside every farm: two flocks to a farm, sited by a search out from the yard, feeding on the open ground between the crop plots and the moor — and outside the hay meadow's wall, which is what the wall is for
- gull colonies wheeling over every harbour mouth and over the outer rock, banking into the turn, down at night and mostly down in a squall
- wood smoke standing over every farmhouse chimney and sauna flue in the archipelago, leaning on the same one wind as the grass and banked harder the colder the week
- lamplight in ninety-five windows: sixty-five farmstead panes lit at dusk, banked to a stove glow once the household turns in, and back up before dawn — the chapels' twenty-eight burning fainter, because nobody sleeps in one, and the croft's two out on the rock taking the same occupancy roll as the rest — while the lighthouse burns straight through, because a lighthouse is a machine and a farm is not
- a beck traced downhill from a spring, carved through the terrain and flared at the shore into a tidal inlet the lake fills by itself — with water standing in it, lying flat across the channel, falling with the ground, breaking white where the hill drops, and freezing later than the sea it runs into
- a tarn on the high ground of every island whose spare upland is flat enough to hold one — sited by a search for the least tilted acre the farm has not already claimed, standing at the lowest point of its own rim, edged with reeds, and locking into ice weeks before the sound below it does
- **an ice cap on a sixth island in the north**: a permanent dome twenty-two metres of ice thick, standing over the summit it buried, with rock peaks left standing through it as nunataks, fractures opening in arcs where the ice is steep, and a front ending in the sea rather than on a hillside — the one white thing in the archipelago that midsummer does not take back
- **a dune belt on the weather shore of every island**: 2.4 m of blown sand standing over the beach it came off, running from three metres inland of the waterline to twenty-four, ridged near the seaward end and thinning to a sand sheet behind it, cut through by blowouts and held together by marram — on the shore the wind arrives at and on no other, because sand goes where the weather puts it
- **a submerged bank trailing off the downdrift flank of five of the six islands**: 240 m of drowned sand leaving the waterline a quarter turn round from the weather shore and hooked 34° downwind of it, 48 m across where it leaves the coast and 82 m at the tip, with nine tenths of a metre of water standing over its crest at mean tide and half a metre at the bottom of a spring — never dry, never drawn, and visible only because everything in this scape that reads a depth now reads a shallow one out in open water: the sound goes pale over it, the caustics reach the bottom of it, and the swell trips on its weather flank and stands up in sets with nothing showing that made it
- **a crag on the steepest coast of five of the six islands**: seven metres of rock standing over the water on a headland a seventh of the coast wide, with a face at about seventy degrees, a wave-cut platform awash at its foot, blocks piled where the face has shed them, and clefts cut back into the line where the rock is weakest — on the coast that climbs fastest out of the sea and never on the shore the sand is on, because a sea that meets ground which shelves makes a beach out of what it takes and a sea that meets ground which stands up takes the foot out from under it instead
- **a tidal flat at the beck's mouth on half the islands**: silt carried down the channel and dropped where the water is too sheltered to take it back out, settling until it stands at about the height the tide floods to — bare mud below, salt-marsh turf above, drainage gutters cut through the whole of it, and a surface so nearly level that the same 0.8 m of spring tide which walks the waterline two metres up a beach walks it seventeen across this — while the shores whose beck comes out through the dune belt or under the crag get none, because sand goes where the weather puts it, rock stands where the sea cut it, and silt settles only on the coast that is doing neither
- a peat bank cut into the wet moor of every island that has any: an eleven-metre face standing across the fall, a stripped floor worked back seven metres behind it, ricks of cut turf drying on the bank, and a clearing round the whole of it — because blanket peat and a spruce wood are two things the same ground cannot be doing at once
- **a tide race in every gate the archipelago has**: sixteen channels — from six metres between the home island and its nearest islet to thirty-eight through the outer skerry chains — where the sound's whole volume of water has to squeeze past four times a day, standing up in ranks of broken water that lie across the stream and hold still while the water runs through them. flat calm at both slacks and hardest at half ebb and half flood, harder at springs than at neaps, and found in the bathymetry rather than authored: narrow water with a way out of *both* ends runs, and a cove of exactly the same width, a tarn and the inside of the harbour do not

- **a seabird colony on every headland the sea cut**: four rows of guillemots standing shoulder to shoulder between two and a quarter and six metres up a seven-metre face, on the five islands that have a crag and on none of the ordinary shore either side of one — with the rock under them whitewashed in streaks that run down to the wave line and stop, because the sea scrubs what it reaches. the cliff fills in April and empties in August off the year's own clock, so a midwinter frame shows the stain without a bird on it
- **and ice with a thickness to it on that same sound**: a field of six hundred and twenty rafted plates between fifteen and forty-five metres across, standing up to two thirds of a metre out of the water they float in with a pressure ridge along the join, dealt across the sea between the islands and arriving in the week the surface's own freeze closes over each one — so the pack fills in exactly where the sheet does, in the same lobes, over the same fortnight, and is gone by the equinox. the ferries' lanes are kept open through it, and every plate rides the same tide the water does
- **and a fog that fills the low ground on a still night and leaves the tops standing**: a level bank three and a half metres over mean water, lying in the sound, the yard, the harbour and every tidal flat, with the hills, the chapel knoll and all six island peaks standing out of it in clear air — out only on a night, thinned by whatever wind is blowing and gone in a gale, deepened by whatever the last shower left in the ground, and burnt off by the sun as the morning comes up, so a midsummer midnight at this latitude gets a wash and a midwinter afternoon gets the whole of it
- showers standing out on the open water, crossing the archipelago from upwind ahead of the front that will reach the farm shortly after — read off the same clock the fall is, one lead ahead of it, and cut off at every coastline by the land it cannot rain on
- lightning in that same front, out on the far islands only: a patch of cloud lit from inside for two thirds of a second, twice, with a jagged channel standing on the ground under it — scheduled off a comb of the front's own phases, so the storm arrives with the squall and can be photographed by naming a time
- **a ring round the sun in the weeks the fall comes down frozen**: the 21.84° halo of a hexagonal ice prism, with its red lip on the inside where a rainbow's is on the outside, a mock sun on each side of the real one that walks outward from the ring as the sun climbs and gives out entirely past 60.75°, and a colourless shaft standing up through it while the sun is within nine degrees of the sea — out on the *approach* to a band rather than behind one, because the ice cloud that makes it runs ahead of the rain, and out for a fortnight at each end of the polar night, which is the only stretch of this coast's year with a sun up and a fall cold enough to refract it
- **three clocks** — a day, a year, and a weather front — each a phase and a speed, each deriving everything else from that phase
- a solar arc solved from a latitude — a polar night at midwinter, a midnight sun at midsummer — with dusk and night palettes derived from it, plus seasonal growth, leaf turn, lying snow, sea ice, sea smoke, and rain that leaves the ground wet
- an aurora over the dark half of the year, gated on the night and on how much night the week has
- a star field that turns one whole revolution a day, with a galactic band across it, and a moon that keeps its own month — full at midnight, new at noon, and riding high over the midwinter sun
- **and that moon lights the coast it is standing over**: once the sun is properly down the one key light crosses over to the body that is actually up — its own bearing, its own elevation, its own pale face — so the farm at midnight is a hillside with a shape on it rather than a row of silhouettes, while a new moon, or a moon under the sea, leaves the same night lit by starlight and nothing else
- a semidiurnal tide raised by the moon the night sky already keeps: high water a couple of hours behind its transit, springs on the new moon and the full one, neaps at the quarters, walking the waterline up and down through the wrack band on every rock in the guard
- sunlight focused into a moving net on the bottom of every shallow in the archipelago — brightest with the sun overhead, gone under the horizon, gone under the ice, and hidden rather than aliased at a zoom that cannot resolve a cell
- **a sound that breaks when it blows**: torn white lying downwind over every stretch of open water, thickening through the gust front and thinning back, with the sea under the shore the wind is blowing off left flat — and going, at a zoom that cannot resolve a cap, to exactly the paleness the same caps average to
- **and the shadow that deck throws, on the sound as well as on the islands**: the same cut the deck is drawn with, so the shadow has edges and gaps rather than being an even haze; laid where the key light actually puts it, 37 m downsun of its cloud at the default hour and two hundred at the bottom of the arc, swinging round the compass through the day; on the water through the mirror and the glitter path as well as the albedo, because at this camera's angles the reflection is most of what the sea's colour is; and gone entirely under a clear sky or on a night with nothing up to block
- **and the light that gets past that same deck, standing up in the air under it**: a stack of level sheets between the water and the cloud, each one lighting the holes in the *same* map the shadow is cut from and each reading it further back upsun than the one below, so a beam leaning thirty-two metres across a twenty-nine-metre column and the bright patch it lands on are one hole in one deck seen twice — out only while there is a sun up, and gone under a clear sky and under an overcast alike, because one has no cloud to cut the light into beams and the other has no holes left to let it through
- view-reactive fog, a gradient sky, deterministic drifting ground mist, and a sky cloud deck
- one lens pass: disc defocus off the focused band, lateral chromatic aberration, cos⁴ vignetting, micro-contrast, the film's grade, halation and grain — plus bloom
- a live graphics overlay that persists to local storage and reloads what you left it at
- mobile and desktop atmosphere budgets selected from pointer, viewport and pixel-density signals
- a scape that survives a lost webgl context: it rebuilds one tier cheaper rather than asking you to reload, and remembers the verdict
- an on-page diagnostics log that survives a reload, because a phone has no devtools
- an orthographic dimetric camera, click-to-focus with an eased landing, full keyboard equivalents
- one terrain draw, one water draw, one beck draw, one tarn draw, one merged steading draw an island, and one `InstancedMesh` per scattered prop type

there is deliberately no chat surface, llm schema, prop authoring tool or hidden app service. the only persisted state is the graphics overlay's own snapshot, under one key.

## controls

| input | action |
| --- | --- |
| click or tap | ease to the selected surface point, then revolve around it |
| primary drag or one-finger drag | pan |
| shift-drag, ctrl-drag, middle-drag, or right-drag | rotate |
| two-finger gesture | pan and pinch-zoom together |
| wheel | zoom |
| arrow keys | pan |
| shift + left / right | rotate |
| shift + up / down, + / − | zoom |
| escape | stop automatic revolution |
| h | hide or show the card in the top-left corner |

pan is the primary gesture because on a map, dragging means *move the map* to everyone who has ever used one; orbiting is the specialist verb and takes the modifier.

**tilt is not an input.** it is a function of the zoom — pushed in you get a low, near-horizontal, cinematic angle; pulled out you get the map. dragging elevation is how a view ends up under the waterline or staring straight down by accident, and the right elevation is fully determined by how close you are anyway. binding one to the other removes a control and improves every frame it used to produce.

every motion — drag, wheel, tap, keypress, the idle revolution — writes only to a *target* pose. one exponential integrator in `update` chases it, so there is no per-verb tween and nothing can move the camera without being eased. with `prefers-reduced-motion: reduce` the integrator snaps rather than eases.

url overrides for a device you cannot attach a debugger to: `?debug` adds live vitals, `?tier=minimal|mobile|desktop|ultra` forces a tier past detection and past memory, `?post=0|1` forces the optical chain either way, `?set=a.b=1` reaches any config path.

## shape the scape

the intended first edit is [`src/scene/config.ts`](src/scene/config.ts). `SCAPE_CONFIG` owns the seed, terrain extent and waterline, the islets, the beck, the footpaths, the dressing budgets, camera framing and zoom limits, all three clocks, the whole light and atmosphere rig, the optical chain, and the complete palette.

a knob that is **visual and read per frame** also belongs in [`ui/scape-controls.ts`](src/ui/scape-controls.ts) as a dotted path, which makes it persist, reset and become url-addressable for free. a knob that needs a **rebuild** to be seen — `layout.*`, `creek.*`, `footpath.*`, `cartRuts.*`, `dressing.*`, `strand.*`, `causeway.*`, `skerries.*`, `littoral.*`, `peat.*`, `terrain.fjord.*`, and `beck.depth`/`beck.fill` — stays out of the overlay, because a slider that lies about what it does is worse than no slider.

`camera.focusX` and `camera.focusZ` are where the camera *opens*, read once when the controls are built and live state from then on. they default to the middle of the world, which is open sea — set them to put the opening view on the farm, and set them from a url to capture anything on the ground at all.

compose new systems in [`create-isometric-scape.ts`](src/scene/create-isometric-scape.ts):

```ts
const app = createApp(canvas, {
  use: [ standardLighting(), landscape.module, weatherModule, controls ],
})
```

keeping generation in `build`, animation in `update`, resize work in `resize` and cleanup in `dispose` prevents parallel render loops and orphaned gpu resources.

## project map

```text
src/
├── main.ts                         browser entry and accessible status
├── bridge.ts                       the `?bridge` remote the studio drives: writes, reset, rebuild, census
├── context-recovery.ts             the scape's status store, and the fallback ladder
├── url-overrides.ts                every knob the query string may overrule
├── style.css                       full-viewport shell and the overlay's `--ui-*` tokens
├── prop-preview/                   /props.html — contact sheet and quad view
│   ├── main.ts                     two-mode routing off the query string
│   ├── contact-sheet.ts            the whole roster from one throwaway context
│   ├── quad-view.ts                four scissored ortho viewports, one renderer
│   └── preview.css                 the instrument's own chrome
├── ui/
│   ├── camera-path-panel.ts        the waypoint tour, built by flying and pressing add
│   ├── camera-state.ts             where the reader last was, and the tour they built
│   ├── diagnostics.ts              the log, printed where a phone can read it
│   ├── fps-meter.ts                the frame counter in the bottom-left corner
│   ├── graphics-panel.ts           the drawer's contents, filled into the page's markup
│   ├── overlay-state.ts            the card, and which drawer sections were left open
│   ├── scape-card.ts               the card in the top-left, and its handle
│   ├── scape-controls.ts           which config paths it exposes, in grouped sections
│   └── settings-store.ts           local-storage snapshot of those same paths
└── scene/
    ├── aerial.ts                   aerial perspective: three's fog chunks, re-read as the air column between the fragment and the eye, thinning with height, blue first
    ├── atmosphere.ts               gradient sky, the haze range, sun and fill rig
    ├── alpha-field.ts               the DataTexture the three sheet layers share
    ├── aurora.ts                   auroral veils over the dark half of the year
    ├── layers.ts                    the order the transparent half is painted in
    ├── nightsky.ts                 the star field, the wheel it turns on, and the disc of the moon
    ├── sky-deck.ts                 what every hung sheet shares: the zoom reveal, the frame it follows
    ├── camera-controls.ts          pointer, touch, keyboard, focus, orbit
    ├── camera-follow.ts            riding a moving fleet instance instead of the map
    ├── beacon.ts                   the coastal light: the lamp, and the beams it sweeps
    ├── phase.ts                    how air, haze and cloud scatter by angle: rayleigh, henyey–greenstein, the beam's measured share of the air's light, and the air's lean and lift toward the sun
    ├── clouds.ts                   the deck: the shadow's own field at the cloud's place, seen as a body with crown, flank and base, lit by the scene's unveiled sun and sky, opaque cores, a silver lining
    ├── cloud-volume.ts             a cloud as a body: its height, the eye's ray down to it, the sun's from there, Beer–Lambert and three scattering octaves
    ├── cloud-shadow.ts             one cloud field (`scapeCloudRaw` → `scapeCloudHeap`): the shadow, the deck and the sea's mirror read it
    ├── contact.ts                  contact shade: every caster (a ball, a fence span, a house, a tree's crown) gathered and binned round the frame, crowns along their shadow
    ├── height-raster.ts            the world drawn from above on the cpu: solids into height grids, crowns at full height, the box mean
    ├── sky-bake.ts                 how much sky each point sees, off those grids, at five reaches
    ├── sky-occlusion.ts            the sky map in a shader: visibility, the seat, and the sun's shadow marched across it; bakes it and the place map
    ├── place-light.ts              the place map: the colour of the ground and of the walls on it, for the light that comes off them
    ├── interreflection.ts          what hides the sky is lit: the bounces in a hollow and the sunlit faces opposite
    ├── frame.ts                    how many repeats of a world-space tile the frame is wide, and how much of it a reader keeps
    ├── weather-bank.ts             the one world-sized field: what stops every frame-sized tile reading as wallpaper
    ├── config.ts                   the public tuning surface
    ├── config-landmasses.ts        the six islands, as a table rather than as schema
    ├── config-holms.ts             the sixteen wild islands between them: place, size, crown and lean
    ├── config-guard.ts             the guard's own slice of the schema: rocks, weed, seals
    ├── config-haar.ts              the night bank's own slice: the top, the band, and what takes it away
    ├── config-halo.ts              the ring's own slice: the lead ahead of the fall, the dogs, the shaft
    ├── config-shafts.ts            the beams' own slice: the brightness, the reach up the deck, the taper
    ├── config-sites.ts             every holding's surveyed sites: creek, beck, tarn, peat, causeway, paths, mill, chapel, smokehouse, pier, croft, beacon
    ├── config-sea.ts               the sea surface and the tide
    ├── config-lights.ts            the cursor lamp, the hearths and the windows
    ├── config-swash.ts             the wash's own slice: the run-up, the ceiling, and what the lee keeps
    ├── config-treeline.ts          the wood's own slice: the two lines, and the fetch between
    ├── config-dunes.ts             the sand's own slice: the profile, the arc, and the two vetoes
    ├── config-crag.ts              the cliff's own slice: the profile, the siting gradient, the clefts
    ├── config-saltings.ts          the marsh's own slice: the two levels, the arc, and the working gap
    ├── config-stack.ts             the pillar's own slice: the stature, the girth, and the gut behind it
    ├── config-arch.ts              the arch's own slice: the span, the headroom, and the three refusals
    ├── config-dyke.ts              the head dyke's own slice: how far up the hill, and how wide a gate
    ├── config-shieling.ts          the summer hut's own slice: how far up, how far out, how near the burn
    ├── config-ledges.ts            the bird cliff's own slice: the band, the berth, the stain, the weeks ashore, the air over the lip
    ├── config-packice.ts           the pack's own slice: the gate, the draught, the plate, the lead kept open
    ├── config-wreck.ts             the wreck's own slice: how low a rock, how much of one, how flat a ledge
    ├── config-shoal.ts             the bank's own slice: the reach, the crest, and the room the sound leaves
    ├── config-snowfence.ts         the snow fence's own slice: the height, the setback, and the bite that earns one
    ├── config-hjell.ts             the drying rack's own slice: the rack, the fetch it needs, and the weeks it is loaded
    ├── config-wash.ts              the washing line's own slice: the rope, the fill, and how the wind works the cloth
    ├── config-lod.ts               how much scatter is drawn at the zoom it is seen at: pixels, tile, wide
    ├── hypot.ts                    `Math.hypot` without the cost, for the hot loops
    ├── config-kiln.ts              the lime kiln's own slice: the brae it needs, and the weeks it is fired
    ├── config-season.ts            the year's own slice: the phase, the speed, and the snow, turn and ice it derives
    ├── config-crossing.ts          the bridge's own slice: the deck, the bay, the span, and the four refusals
    ├── config-carter.ts            the cart's own slice: a day's haul, the longest working day, how it sits on the road
    ├── config-roost.ts             the race's own slice: how wide a gate still runs, and how white it gets
    ├── config-rigs.ts              the field pattern's own slice: the spacing, the crown, the headland, the crop
    ├── config-cropping.ts          the rotation's own slice: how many years, how many of them rest, what a ley looks like
    ├── config-shelter.ts           the lee's own slice: how far upwind land counts, for the wind sea and for the swell
    ├── config-weir.ts              the fish trap's own slice: the reach, the pound, the mouth, the wall
    ├── config-mole.ts              the breakwater's own slice: the fetch it answers, the depth it stops at, the batter
    ├── config-farshore.ts          the far coast's own slice: how far out it stands, how high, and how open
    ├── config-shorelights.ts       the places on that coast: how many, how far apart, and how hard they burn
    ├── config-front.ts             the front's own knobs: weather, the far squall, the lightning, the bow
    ├── config-palette.ts           every colour in the scape, schema and values together
    ├── config-creel.ts             the fishery's own slice: the ground, the reach from home, the ride
    ├── config-force.ts             the fall's own slice: the step in the profile, and the sheet over it
    ├── config-access.ts            who owns the config, before and after the mount
    ├── state-path.ts               writePath with structural sharing
    ├── create-isometric-scape.ts   app/module composition root
    ├── daylight.ts                 clock one: the arcs the sun and the moon run, and the sky and key light they make
    ├── white-balance.ts            the camera balanced to the light it stands in: the sun's hue from the air, a partial von kries gain on every daylight colour
    ├── season.ts                   clock two: growth, turn, snow, ice, sea smoke
    ├── weather.ts                  clock three: the front, what falls, how long it stays wet
    ├── wind.ts                     clock four: one bearing, one gust, one travel every scroll shares
    ├── tide.ts                     the moon from underneath: how far the sea is off its mean this hour, and how hard it is running
    ├── fall-column.ts              the column both falls share: the box, the buffer, the wrap, the metre-sized mark
    ├── rain.ts                     the fall, drops to flakes by the season, marks in metres
    ├── hail.ts                     the stones, in one world-sized cell on the squall's leading flank
    ├── squall.ts                   the shower out on the water, one lead ahead of the front
    ├── storm.ts                    the lightning in that same front, out on the far islands
    ├── rainbow.ts                  the bow that same front leaves, drawn about the antisolar point
    ├── halo.ts                     the ring the cold puts round the sun ahead of that same front
    ├── birds.ts                     the gulls and the cliff flocks, and the rings they wheel on
    ├── hearth.ts                   the smoke over the farmsteads, and the year that banks it
    ├── windows.ts                  lamplight in the farmstead windows, and the household that lights it
    ├── shore-lights.ts             the far coast's lit windows, as one camera-facing points draw
    ├── polariser.ts                the filter on the lens: fresnel's two polarisations on the sea and every material, rayleigh's in the air
    ├── sky-light.ts                the sky as a light: a horizon band and an aspect in the hemisphere term every program evaluates
    ├── ground-bounce.ts            the hemisphere's floor: turf or snow under the sun and sky that reach it
    ├── film.ts                     the eye and the grade as one function: in the lens with a chain, in the materials' tone mapping without
    ├── haar.ts                     the night fog bank: the four gates that make one, and the column the fog chunk draws
    ├── shafts.ts                   the daylight in the gaps of that deck: one stack, one draw, one cloud map
    ├── noise.ts                    deterministic height sampler
    ├── post.ts                     the chain: ao, ssr, bloom, sun shafts, the lens, traa
    ├── exposure.ts                 the meter: the front veils the key, the iris meters the incident light
    ├── lens.ts                     one pass for the glass and the film: sharpen, fringe, vignette, halation, grade, grain
    ├── quality.ts                  minimal/mobile/desktop/ultra gpu budgets, and the unlock
    ├── camera-path.ts              the waypoint tour, and the spline it flies
    ├── runtime.ts                  live pixel ratio, frame cap, shadow cadence
    ├── tier-memory.ts              what the device last proved it could not do
    ├── vitals.ts                   the one frame measurement everything else reads
    ├── landscape/
    │   ├── survey.ts               the pure composition, before anything is drawn
    │   ├── archipelago.ts          every inhabited island, joined by what faces the world
    │   ├── layout.ts               yard, cart track, field plots, ridges, pasture, mill, chapel
    │   ├── landform.ts             the relief the ice left: broad hills on one bearing, filled hollows, rough tops
    │   ├── benches.ts              footpaths and courts cut level into the surveyed ground
    │   ├── height.ts               authored ground, islets, beck, fbm underneath, and which way it faces
    │   ├── align.ts                the euler that stands a prop on a slope instead of beside one
    │   ├── steading.ts             where the buildings stand, and which way they face
    │   ├── landing.ts              the shoreline the jetty and the harbour are on
    │   ├── path.ts                 route smoothing and polyline queries
    │   ├── network.ts              the farm's street plan: places, tree, shortcuts
    │   ├── footpath.ts             a planned leg traced into a worn line
    │   ├── cart-ruts.ts            the wheel lines worn down the cart track
    │   ├── rigs.ts                 the ridge-and-furrow strips ploughed across the field plots
    │   ├── cropping.ts             the rotation: which field is under corn this year, which rests, which is grass
    │   ├── creek.ts                the beck: descent trace, channel, tidal mouth
    │   ├── beck.ts                 the water standing in that channel, and the white it breaks
    │   ├── knickpoint.ts           the step gathered into that channel's long profile
    │   ├── force.ts                the sheet of water hanging off that step
    │   ├── tarn.ts                 the flattest upland the farm has not taken, and the basin cut into it
    │   ├── tarn-water.ts           the still sheet lying in that basin, and the winter it gets first
    │   ├── peat.ts                 the turf cutting on the moor: where it is dug, and the step it leaves
    │   ├── causeway.ts             the bar out to the nearest rock, and the tide that takes it back
    │   ├── holm.ts                 the wild islands between the holdings: a coast, a crown and a shelf each, in world space
    │   ├── skerry.ts               the bare rocks standing in the water between the islands
    │   ├── shoal.ts                the drowned banks trailing off the islands' downdrift flanks
    │   ├── fjord.ts                the drowned valley cut through one island's coast
    │   ├── farshore.ts             the coast on the other side of the water, solved a bearing at a time
    │   ├── skyline.ts              that coast as one static mesh: a carved range with a wandering waterline
    │   ├── shore-lights.ts        where the people on that coast live, and where their windows are
    │   ├── icecap.ts               the ice standing on the northern island, and what it buries
    │   ├── coast.ts                the waterline on every bearing, solved once for both coastal landforms
    │   ├── dunes.ts                the blown sand on the weather shore, solved against the coastline
    │   ├── crag.ts                 the cliff on the steep shore, its platform, and the talus under it
    │   ├── saltings.ts             the tidal flat at the beck's mouth, and the gutters cut through it
    │   ├── stack.ts                the pillar the sea left standing off the headland's weakest line
    │   ├── arch.ts                 the hole cut through the headland and not yet dropped — surveyed, not raised
    │   ├── beacon.ts               the outer rock a light would stand on
    │   ├── haulout.ts              which rocks seals use, and where on each one every animal lies
    │   ├── seals.ts                the colony, in one instanced draw the tide takes back
    │   ├── ledges.ts               which headlands carry birds, where each one stands, and the whitewash under them
    │   ├── seabirds.ts             the cliffs, in one instanced draw the year empties
    │   ├── hjell.ts                the line above the harbour a catch dries on, and every fish hung on it
    │   ├── hjells.ts               the catch, in one instanced draw the year loads and strips
    │   ├── wash.ts                 every farm's washing, in one instanced draw the day hangs out and the rain takes in
    │   ├── packice.ts              which water carries a floe, how big it is, and the week its sheet closes
    │   ├── floes.ts                the pack, in one instanced draw the year builds and takes back
    │   ├── creel.ts                which contour a harbour shoots gear on, and where every pot of it lies
    │   ├── creels.ts               the floats, in one instanced draw the tide carries and the wind lies over
    │   ├── colony.ts              the open water a flock can wheel over without crossing land, and the band a cliff ring is pinned to
    │   ├── grazing.ts             the rough ground a farm turns its stock out onto
    │   ├── hearths.ts             every chimney and flue, at the mouth and in world space
    │   ├── windows.ts             every glazed pane, in world space and facing out
    │   ├── fixtures.ts            carrying a point out of a raised building's own frame
    │   ├── chapel.ts               the knoll a chapel would stand on, and the yaw its door is turned by
    │   ├── smokehouse.ts           the patch of bank above the harbour the smokehouse is built on
    │   ├── kiln.ts                 the brae above the harbour the lime kiln is cut into, and the weeks it burns
    │   ├── shieling.ts             the patch of hill above the head dyke the summer hut is built on
    │   ├── pier.ts                 the line off the harbour a trestle is carried out on, bent by bent
    │   ├── weir.ts                 the intertidal flat off the harbour, and the leader and pound laid on it
    │   ├── mole.ts                 the sea off the landing, which hand of it to wall, and how much that shadows
    │   ├── croft.ts                the free islet the croft is built on, and the row home that picked it
    │   ├── wreck.ts                the lowest rock in the ring, and the line a hull came to rest on it along
    │   ├── snowfence.ts            the stretch of cart track that drifts, and the line set back upwind of it
    │   ├── crossing.ts             every place a way goes into water, the span across it, and why some get no deck
    │   ├── carter.ts               the round up the cart track, and where the day's clock puts a cart on it
    │   ├── carters.ts              every cart being worked, in one instanced draw
    │   ├── dyke.ts                 the contour the head dyke follows, where it stops, and where it is gated
    │   ├── mill.ts                 the exposed shoulder a windmill would stand on
    │   ├── mill-sails.ts           every mill's wheel, turning in one instanced draw
    │   ├── watermill.ts            the bank below the fall a mill stands on, and the mouth that feeds it
    │   ├── mill-wheels.ts          every watermill's wheel, turning in one instanced draw
    │   ├── dressing-watermill.ts   the mill and the lade, raised into the steading's one draw
    │   ├── dressing-crossing.ts    the bridges, levelled again against the ground the tier actually drew
    │   ├── waterway.ts             the navigable water between the ports
    │   ├── boats.ts                the fleet, and the wake it leaves
    │   ├── boat-motion.ts          one shared departure clock, one leg each
    │   ├── terrain.ts              geometry, banded colour, path wear and cart soil painted in, ruts merged on
    │   ├── aspect.ts               which way a slope is turned, and the moss and snow that follow from it
    │   ├── drift.ts                where the wind put the winter: the snow line's second swing, and the cover measured
    │   ├── treeline.ts             where the wood stops: fetch, two lines, and the margin between them
    │   ├── coastline.ts            the far coast's waterline per bearing: a strip the sea reads its bed off outside the mask
    │   ├── shelf.ts                the shelf every island stands on: a distance-from-coast bed the water body reads
    │   ├── shore-mask.ts           the baked bathymetry, which way each coast faces, and where the tide is squeezed
    │   ├── water.ts                the lake: its plane, its uniforms, its per-frame state
    │   ├── water-shader.ts         its two stages, in the order the chunks need each other
    │   ├── water-mirror.ts         the clouds the sea mirrors: the reflected ray's reach and its smear
    │   ├── water-surf.ts           breaking waves that turn from the swell's run to the contour, and the lace all foam at a bank is torn by
    │   ├── swell.ts              the shape of the sea: its dispersion, the fan the wind turns it by, and what a bank does to it
    │   ├── swash.ts              the band the sea wets: hunt's run-up on the ground's own gradient, and the survey of it
    │   ├── water-body.ts          the water's own colour: the bed through beer–lambert absorption, against the deep
    │   ├── water-chop.ts          the wind sea: short-crested waves at every zoom, down the wind
    │   ├── water-floor.ts         the floor of the shallows: the bed, the lens and the sun's net
    │   ├── water-gleam.ts         the light that never got in: the sky along the reflected ray and the clouds it meets, the moon's track, the fire in torn water
    │   ├── water-caps.ts          the white the open sound puts on when it blows, and the lee that is spared it
    │   ├── water-slick.ts         the wind's texture on the sea: rough rows down the wind, glass in the lee
    │   ├── roost.ts               the gates the tide hurries through, found in the bathymetry and packed into it
    │   ├── shelter.ts             how much of the weather the land upwind has already taken, as a mean and a harmonic
    │   ├── water-wake.ts          the water a hull leaves behind it
    │   ├── water-ice.ts           where the winter shuts the water, in the shader's arithmetic and the survey's
    │   ├── samplers.ts             where the dressing throws its darts, islands and rocks alike
    │   ├── dressing-sampling.ts    what the darts are thrown at, and each feature's quota
    │   ├── dressing-zones.ts       what the composition already claims the ground for
    │   ├── dressing-helpers.ts     the placement questions that are pure geometry
    │   ├── lattice.ts              a height field read through a lazy lattice: the terrain mesh and the scatter rules read it
    │   ├── claims.ts               the solver's claims bucketed by ground cell, so a dart asks a few cells rather than every claim
    │   ├── dressing-enclosures.ts  the pasture wall, the churchyard wall, the plot fences, the head dyke
    │   ├── dressing-harbour.ts     the waterfront: boathouse, net rack, the pots ashore, the trestle, the fish trap
    │   ├── dressing.ts             placement, hero merge, instanced scatter
    │   ├── instance-tone.ts        no two of a kind the same colour: the scatter's warm/cool lean, keyed on the family's chroma
    │   ├── stand.ts                plants sown under the camera: one draw a stand, dealt off the terrain's triangles
    │   ├── turf.ts                 the grass, for a stand: the ground's own green, rank along whatever stands
    │   ├── corn.ts                 the barley, for a stand: closed over its field, ripe in patches, lodged by the wind
    │   ├── sown.ts                 which stands an archipelago has
    │   ├── scatter-lod.ts          the scatter, hidden under a pixel and tiled for culling close in
    │   ├── detail-order.ts         a merged steading's parts, largest first, so a frame draws a prefix
    │   └── index.ts                the scene module, and what raycasts
    ├── textures/
    │   ├── catalogue.ts            every texture in the scape, in one list
    │   ├── cloud-heads.ts          the round heads a cumulus is heaped of: packed hemispheres at three scales, creased where they meet
    │   ├── normals.ts              a height field's gradient, baked once instead of differenced per fragment
    │   └── untile.ts               a tiling map read twice, on two lattices that never meet, so the tile stops showing
    └── props/
        ├── index.ts                the roster, hero vs scattered
        ├── palette.ts              the nordic colour vocabulary
        ├── material.ts             shared materials, cloud shadow, wind, ground relief, wetness, snow, aspect
        ├── puddle.ts               the sky in wet ground, and the standing water in its hollows
        ├── weathering.ts           moss cushions on the tops, lichen rosettes on the faces: every grey stone, slate and old board
        ├── boards.ts               every painted wall built of boards: battens on falu red, laps on limewash
        ├── courses.ts              every pitched roof laid in courses: butt shadows, staggered joints, silvered shingles
        ├── strata.ts               bedding on every steep stone face: beds and laminae, lit lips, the far range to a boulder
        ├── upright.ts              every face past the flat gate read biplanar on the world's zy and xy planes: no heading smears
        ├── cut.ts                  nothing green stands past the cut: terrain faces past 70° are bare, weathered rock
        ├── fissure.ts              joints and crystal in every stone: two fracture sets with lit lips, mica and quartz grain
        ├── diffuse.ts              the one diffuse brdf: leafy surfaces a turbid canopy (Lommel–Seeliger, a hotspot, relief under the dome), bare ground, rock, stone and timber rough (Oren–Nayar back-scatter, a narrow surge), snow lambert; the far side of every tree lit through its foliage
        ├── ploppable.ts            2d placement with a ground-following foundation
        ├── fence.ts / wall.ts      continuous ground-following runs
        ├── lamp.ts                 the pane in the reveal and the haze in front of it
        ├── timber.ts               cladding, gable, roof and window vocabulary
        ├── buildings.ts            barn, farmhouse, sauna, aitta, woodshed
        ├── structures.ts           jetty, well, hay rack, gate, cart
        ├── vegetation.ts           grass, reeds, flowers and dead wood
        ├── woodland.ts             spruce, pine, birch, sapling, juniper, heather: two crowns, near and far forms
        ├── spray.ts                the one leafy shape every crown is made of, and the needles cut out of it
        ├── trunk.ts                one bole: a bent, flared axis whose bark turns over a stretch
        ├── tussock.ts              the one stalk every tuft, reed and ear of corn is built from
        ├── upland.ts               meadow barn, hay drying poles
        ├── chapel.ts               the chapel, its tower, and the markers in its yard
        ├── mill.ts                 the post mill, its trestle and its sail wheel
        ├── watermill.ts            the beck mill — the house, the wheel's frame, and the wheel itself
        ├── lade.ts                 the trough that feeds it, as long as the bank makes it
        ├── beacon.ts               the lighthouse tower, and the optic that turns in it
        ├── shore.ts                boathouse and slipway, net rack, mooring stakes
        ├── smokehouse.ts           the smokehouse — log walls, turf roof, ridge cowl
        ├── kiln.ts                 the lime kiln — a battered drum, a draw arch, a charging stage and the heap
        ├── shieling.ts             the shieling — drystone room, turf roof, and the fold on its back
        ├── arch.ts                 the sea arch — two legs cut to their beds, and the rock over the hole
        ├── pier.ts                 the pier — driven piles, a level deck, bollards and a ladder
        ├── weir.ts                 the fish weir — a wrack-stained wall on the bed, and the wattle on its pound
        ├── mole.ts                 the breakwater — five courses of tipped granite, a level capping, an armoured face
        ├── snowfence.ts            the snow fence — driven posts, two rails, and a bay of gapped laths between
        ├── crossing.ts             the footbridge — stone abutments, stringers, a board deck, trestles in the water
        ├── carter.ts               the cart under way — wheels, shafts, a load of peat, and somebody pulling it
        ├── croft.ts                the croft — boarded walls, turf roof, stone flue, oars at the gable
        ├── wreck.ts                the wreck — keel, broken frames, the strakes the bedded side kept
        ├── objects.ts              rowboat, bales, firewood, peat rick, barrel, mailbox, driftwood
        ├── stone.ts                erratics, field stones, cobbles, cairns; stonePart, the one way a stone is made
        ├── soften.ts               smoothing groups: worn stones shade round, joints keep their edge
        ├── caster-light.ts         what each kind of caster leaves of the sky and the sun: capsule, block, crown, and the fragment's own copy
        ├── casters.ts              what a prop is to the contact shade: capsules along a run (castersAlong), a placed prop's capsule or, building-sized, its block (propCaster, standCasting)
        ├── chisel.ts               joint planes and pitted relief on every stone, before part()
        ├── gravel.ts               stones in bare earth and shingle on the strand, in the terrain fragment
        ├── blades.ts               what a stand stamps: a tuft of turf, a clump of barley
        ├── margin.ts               the uncropped strip: rank grass at the foot of every fence, wall, stone and byre, off the contact slots
        ├── tread.ts                trodden earth: damp hollows, hoof- and boot-pits, standing water; the shared bareness key
        ├── sward.ts                grass in strands and tufts, combed by the wind, in the terrain fragment
        ├── mottle.ts               the ground at the scale a hillside is seen from: rock where the wind scours the snow, laden forest, peat and straw, lichen
        ├── slab.ts                 a broken plate: a fractured outline and the prism built on it (floes; any flagstone or shelf slab)
        ├── loose.ts                no two alike: each instance of a loose family (floes, erratics, field stones, talus, cobbles) bent to its own outline in the vertex stage
        ├── breakup.ts              a surface at every distance: three octaves that follow the frame, frayed turf edges, rills and marram on the banks
        ├── massif.ts               the land's relief and cover below its mesh: eroded knolls lit by the key on the far coast and every island bank, forest crowns, tarns
        ├── hummock.ts              tussocks and frost hummocks in the terrain fragment (USE_COLOR_ALPHA)
        ├── snowpack.ts             the year on a surface: the withering, and snow with a depth, drifts and glints
        ├── littoral.ts             bladderwrack and rock lichen — the tidal band
        ├── creel.ts                the pot marker — the float, the staff, the flag — and the stack ashore
        ├── livestock.ts            the ewe with her head down, and the lamb with hers up
        ├── seabird.ts              the guillemot standing on its ledge, dark over white
        ├── hjell.ts                the drying rack as a run of trestles, and the split cod hung over it
        ├── wash.ts                 the washing line's posts and sagging rope, and the folded cloth pegged to it
        ├── ice.ts                  the unit plate of rafted sea ice, scaled into a field
        └── wildlife.ts             the grey seal hauled out, head up and hind flippers raised

scripts/
├── args.ts                         the shared command line, and dotted-path overrides
├── browser.ts                      finding a chromium, and serving what it looks at
├── brief.ts                        where a run starts: inventory, themes, prs, survey
├── gate.ts                         the light gate (changed tests, two processes at most) and --full
├── api-digest.ts                   what the runtime exports, and what we use of it
├── assets.ts                       the asset catalog as text: props, kit helpers, textures
├── prop-map.ts                     one prop as ascii, from six angles
├── prop-audit.ts                   the runtime's reviewProp over the whole roster, advisory
├── scape-map.ts                    the whole composition as ascii, surveyed
├── scape-map-render.ts             the picture half: the ramp, the layers and the grid
├── scape-map-format.ts             the stats block, as the run reads it
├── scape-map-landforms.ts          the bar, the guard, the fjords and the treeline, walked
├── scape-map-farshore.ts           the far coast, the clearance it keeps, and the places lit on it
├── scape-map-shelter.ts            the lee the archipelago throws, surveyed off the depth grid
├── scape-map-sites.ts              the sited features of one island, projected and measured
├── scape-map-steading.ts           the chimneys and the panes of the buildings, with their clearances
├── scape-map-weather.ts            the weather half of the stats block, and the type for it
├── scape-poses.ts                  every named pose set, and the clocks a capture stops
├── scape-poses-coast.ts            the hard shore's three ages: crag, arch, stack, folded back into TOURS
├── scape-poses-ice.ts              the frozen sound, folded back into TOURS the same way
├── scape-poses-sky.ts              what the deck does: the shadow, the beams under it, the fog after it
├── scape-poses-tide.ts             what the sea's own level does: the swing, the race, the flat, the crossing
├── scape-poses-snow.ts             what the wind does with the winter, and the fence sited from it
├── scape-poses-cart.ts             the one thing on these islands that walks, at four hours and one winter
├── scape-poses-crossing.ts         the three sizes of deck, on the three islands the tour never frames
├── scape-poses-shore.ts            the lights of the places on the far coast, which the tour cannot reach
├── scape-poses-rigs.ts             the plough pattern, under two lights and across two seasons
├── scape-poses-rotation.ts         the course each field is in, one frame each and two of them together
├── scape-poses-harbour.ts          what the settlement builds beside the boats: the smokehouse, the racks, the kiln
├── scape-shot.ts                   headless stills, posed and pinned
├── scape-studio.ts                 one warm browser: looks in seconds, live knobs, the census
├── scape-diff.ts                   what a change did to the picture, in numbers
├── scape-bench.ts                  the first load's cpu, timed and fingerprinted, without a browser
└── setup.ts                        what a run has before it starts thinking
```

## budget

one `createApp` render loop; the post module is the only frame renderer. teardown releases geometries, materials, sky, mist, cloud-shadow and bathymetry textures, composer targets, and fullscreen passes.

**the default pixel ratio is 1.0 on every tier that is actually detected.** this scape is drawn through a per-pixel post chain — bloom, god rays, the lens pass — so a retina desktop at 1.75 pays roughly three times the fill to sharpen an image whose whole look is soft focus and grain. `runtime.pixelRatio` (a config leaf, `--set` and `?ratio=`) raises it when the point is a crisp still rather than a smooth scape; the panel no longer has a row for it, because the tier decides it and nobody turns it as a look.

the `ultra` tier adds screen-space reflections on the lake, anamorphic streaks and a traa resolve; it is only selected for a wide viewport on a many-core machine with a mouse.

the touch tier is the one with a hard ceiling to respect. no tier bakes an environment map any more (see *the sky over every shadow*: every tier reflects the sky itself); it paces the draw at 30 fps, and sizes the lake to the fog rather than to the map. phone tiers also skip hardware shadow maps, avoiding the hidden mesh-depth pass firefox rejects on the pixel 10, and get their cast shadows from the sky map's march instead (see *the light the ground cannot see*). the loop parks whenever the document is hidden, because a backgrounded phone that keeps drawing is a phone heating up for nobody.

if the gpu takes the context away anyway, that is treated as the device answering a question about its budget: `reduceAtmosphereQuality` steps one tier down, the canvas is replaced with a fresh one — a canvas only ever hands out a single context, restored or not — and the scape rebuilds itself. the `minimal` tier at the bottom is never detected into; it gives up the post chain entirely. once there is nothing left to give up the scape says so rather than looping.

---

# the design record

## props

every prop is a pure geometry factory — `(rng, palette) => BufferGeometry` — built from many `part()` primitives and collapsed with `mergeParts({ grime })` into one non-indexed, vertex-coloured geometry with its base at `y = 0`. `applyGrime` darkens each prop toward its base, which is free baked ambient occlusion and most of what makes a prop feel placed rather than floating. a stone in any prop is a `stonePart(createRockGeometry(…), place)`, never a bare `part`, so every stone in the place is worn the same way (see *stone, worn rather than cut*).

that shape is what keeps the budget honest — detail costs vertices, not draw calls:

- **hero props** are placed by hand at layout anchors and merged into a *single* geometry, so the whole steading plus all its fencing is one draw
- **scattered props** are stamped through `scatterInstances`, one `InstancedMesh` each, with a per-instance tint that varies the shade and — on a family with colour of its own — leans it warm or cool ([`instance-tone.ts`](src/scene/landscape/instance-tone.ts): a hash of where the instance stands, scaled by the family's mean chroma, so a spruce stand runs yellow-green to blue-green and a boulder stays grey) of a prop without repainting it

[`fence.ts`](src/scene/props/fence.ts) and [`wall.ts`](src/scene/props/wall.ts) are the deliberate exceptions to the factory shape. `buildFenceRun` takes a polyline and sets each post at its own ground height, then spans the rails post to post so they pick up the slope on their own — a fence built from rigid identical segments either floats over dips or, tilted per segment, zig-zags where neighbours disagree, and real fences do neither. `buildStoneWallRun` follows the same line and puts three courses of granite per station on it, stations set *closer together than a stone is long* so the courses overlap: a wall is only ever a pile that happens to be long, and gaps are what separate one from a row of rocks.

### the roof is a plane

[`timber.ts`](src/scene/props/timber.ts) holds the vocabulary every gabled building is assembled from, and one rule: **a gabled roof is a plane, and every other part of the building either lands on that plane or stays under it.** `roofUnderside(roof, across)` *is* that plane, and it is exported so a building asks the question rather than re-deriving the answer.

that rule is not decoration. the buildings used to describe the roof twice — once as a pitch measured from the overhang tip, once as a stack of shrinking gable courses — and the two disagreed by up to 0.66 m, which showed up in play as dark red blocks scattered across the shingles. a gable end is now one triangular prism whose upper edges lie *on* that plane by construction, so it cannot poke through a roof built from the same plane. it also costs 12 triangles where four stacked courses cost 48.

the two other heights a building is written against are its `plinthY` — a door drawn from `y = 0` is not a taller door, it is a door with its bottom quarter inside a socle that is proud of the wall — and, for anything sitting *on* the pitch, `roofUnderside` plus `roofRise`, which is the slab's thickness measured straight up rather than perpendicular.

because prop builders never touch a scene or a gl context, the whole roster is unit-tested headlessly: attributes, base height, bounds, and byte-for-byte determinism per seed.

### ploppable

placement in a landscape is a two-dimensional decision — you choose *where* on the map a barn goes, never how high — but every scene-graph api asks for three numbers and lets you get the third one wrong. [`ploppable.ts`](src/scene/props/ploppable.ts) extends the library's `Prop` with the ground field bound at construction, so callers pass the two coordinates they have an opinion about.

given a footprint it also fixes what makes flat-based props look pasted on. it levels the floor against the *highest* corner — sink to the mean and the uphill half ends up under the turf; sink to the low side and the building climbs out of the hill it should be cut into — then extrudes a foundation whose lower edge follows `heightAt` all the way round.

this is why the five farmstead buildings are the only props that leave the merged steading draw. a merged geometry is baked at build time and can only ever sit at one height; five extra draws against the same material is not a state change.

## placement

[`dressing.ts`](src/scene/landscape/dressing.ts) uses two strategies, chosen by what the prop is for.

**structural** props — trees, boulders, bales — go through `createPlacementField`, which owns the claims registry and enforces mutual spacing. the candidate loop lives in `dressing.ts` rather than in the solver: `place()` claims a spot the moment it satisfies the *query*, so a caller that then rejects it on its own rules leaves a claim behind that blocks everyone else. a few hundred of those and the field is saturated with nothing in it. the rules are tested first, and only an accepted spot is `reserve()`d.

**ground cover** — marram, cobbles — uses a plain jittered scatter with no mutual test. overlap is invisible at that density, and a spacing check costs a lookup per attempt even bucketed (`claims.ts` — it used to be `O(claims)`), so routing nine hundred cobbles through it would cost more than the rest of the build put together.

**where the darts are thrown matters as much as what accepts them**, and [`samplers.ts`](src/scene/landscape/samplers.ts) is the three answers to that. the island sampler draws from the mainland *or* an islet rather than uniformly over a field that is mostly open sea. the disc sampler narrows to one named feature: the pasture is a quarter of a percent of the island's disc, and the drying poles scattered through the island sampler landed, measurably, never. the tread sampler walks the traced path network itself, which is what turns a budget of nine hundred cobbles into nine hundred cobbles on the path rather than eleven.

## the farm's street plan

the farm is a set of places — a yard with five buildings on it, a landing, a boat harbour, a walled pasture, four field plots — and the paths between them are the composition, not scenery.

**it is a network, not a star.** the first version had every route leaving the well and ending somewhere, which is what you get from asking *how does a person reach each place*. it is wrong in the one way a reader notices: getting from the barn to the woodshed meant walking to the middle of the yard and out again, past a door you were already standing at. [`network.ts`](src/scene/landscape/network.ts) plans it in three steps instead.

1. **places first.** the well, each building's *doorway*, each field's gate, the meadow gateway, the chapel door, the landing and the harbour.
2. **a minimum spanning tree over them**, costed so a leg that would have to detour round a building is dearer than one that would not — 2.6× — which makes the tree prefer the open side of the yard to the squeeze between two walls. that alone joins everything to everything by the shortest total length there is.
3. **shortcuts**, because a tree has no loops: two doors ten metres apart can be a forty-metre walk from each other through the well. any pair the tree makes a real detour of, close enough to be worth it and clear of every building, gets a direct leg. that is what closes the ring round the yard.

it is pure and rng-free — the same layout always plans the same network. the wander that keeps the result from looking surveyed is applied later, when the legs are traced.

**a yaw is not a bearing, and this cost months.** `rotateY(θ)` carries a prop's front (local `+z`) to `(sin θ, cos θ)`; a compass bearing points at `(cos a, sin a)`. the two are reflections about the diagonal and agree on exactly one heading, so getting it wrong looks right on some seeds and puts the farmhouse door in the hedge on the rest. the steading had been arranged by bearing since it landed. `faceToward(from, to)` is now the one function everything that has to agree about a front goes through — the yaw, the doorstep, the leg worn to it — and [`yawAlong`](src/scene/landscape/layout.ts) is its counterpart for anything laid *along* a line rather than facing down one. that same conversion had already been found once, when the jetty ran across the water it was meant to run into.

**a path is found, not drawn.** [`footpath.ts`](src/scene/landscape/footpath.ts) starts each planned leg as a straight line and relaxes it. every interior point gets two nudges per pass. the first pulls it toward the midpoint of its neighbours, which is the gradient of the route's own length and is what stops it meandering. the second pushes it along the ground gradient, scaled by how much of a *bulge* it is — how far its own height stands above, or below, the two points either side of it.

that second term is the whole idea, and it is signed for a reason. a point higher than both neighbours is a crest the route is climbing for nothing, so it slides downhill. a point lower than both is a hollow it has to climb out of, so it slides up. a point that merely sits *between* its neighbours is on a steady grade — a hillside path, which is a perfectly good thing to be — and the term vanishes there however steep the ground is. so a route traverses slopes happily and refuses humps and dips, which is what a worn path does and what a shortest-path search does not. `footpath.climb` is how much sidestep a unit of gradient buys; at 0 the routes are straight lines, which is a survey rather than a path.

the difference between a bump and a footfall is one constant: `SLACK` is a third of a metre of height difference below which the bulge term reads as zero, and without it the sidestep chases the terrain's own grain and the route wanders over centimetres.

**paths go round buildings, never under them.** the yard arrangement lives in [`steading.ts`](src/scene/landscape/steading.ts) rather than in the dressing, because two copies of where a barn stands is how a path ends up leading to where the barn used to be. each building carries a rough radius, and a point that lands inside one is *projected* straight out of it after every relaxation pass rather than pushed by another force term — a path that mostly misses the barn is not a path that misses the barn. endpoints are exempt: a route to a door has to arrive at the door, and `doorstepOf` puts that anchor a pace outside the wall, further out than the clearance a route is pushed by.

**a field is met at its gate, cut toward its neighbour.** the anchor marches out from the plot's middle until the plot stops claiming the ground, which is exactly where its fence run stands — so a path arrives at the fence rather than walking through it. and the bearing it marches on points at the nearest *building*, not at the middle of the yard, because that is the neighbour the network is going to join it to. aimed at the yard and then joined to the barn, the gate ends up round the wrong corner of the fence.

**it is paint, and never height.** the legs are traced across the ground *as built* — levelled yard, graded track, carved beck and all — which is what makes them agree with the scape they cross, and also what stops them carving it: a path that sank the hillside it had just been routed over would move that hillside out from under itself on the next build. the terrain takes the wear as vertex colour and the scatter takes it as a place not to stand, and no vertex moves.

**the wear weighs itself by how green the ground already was.** this is what turns a dozen legs converging on a yard into a network instead of a stain. a path is turf that has been walked off, so it can only show where there was turf: across the meadow the full lerp toward `palette.trodden` lands, and on the yard, the cart track and the tilled plots — ground that is bare because something else already made it bare — it barely registers. the same arithmetic the seasonal tint uses, on a colour the painter already has in hand.

wear does **not** fall along a leg. it used to, mildly, back when every route started at the well and traffic really did concentrate at the hub. on a network both ends of a leg are places somebody has business at, and a taper running from one end to the other leaves a visible seam at every junction where a faded tail meets a full-strength head.

**cobbles are what make it a paved network rather than a bare stripe.** they are sampled *along the traced legs* — a segment picked in proportion to its length, a point along it, a jitter across the bare middle — rather than thrown at the island and tested. the island sampler is the wrong instrument for paving: the treads are a few hundred square metres of a landmass that is tens of thousands, so all but a handful of darts miss and the budget that survives gravels a path instead of cobbling it. no legs, no paving — turn `footpath.wear` to zero and the stones go with the paths they were laid on, without a second switch saying so.

this matters more than it sounds, because **a coarse tier cannot resolve a tread**. a terrain quad is 0.8 m across on desktop and 2 m on mobile, and a tread 1.5 m wide cannot resolve on either — so the vertex-colour wear arrives as a soft band of bare ground rather than a drawn line, and softens further the cheaper the tier. the stones are what carry the edge.

**what the scatter does with it.** the tread joins the list of things the ground is already spoken for by, alongside the yard, the track, the plots and the pasture: no spruce, boulder, bale or tuft of grass stands on it. the threshold is set at the middle of the tread rather than at the verge, because a dozen routes each clearing a two-metre corridor is a bald farmyard rather than a network.

**cost is one draw call** — the second `InstancedMesh` of cobbles. the legs are planned and traced once at build, under a millisecond for the whole network, and baked into terrain vertex colours that were already being written. the per-vertex query is a bounding-box reject followed by a segment walk. every tier gets the paths, `minimal` included.

`footpath.*` and `dressing.pathStone` are build-time knobs and are absent from the overlay for the same reason `creek.*` and `layout.*` are.

## the ruts down the cart track

two worn lines an axle apart, down the middle of the road between the yard and the landing, fading out as the traffic thins. [`cart-ruts.ts`](src/scene/landscape/cart-ruts.ts).

**it is geometry because paint could not draw it, and that is the whole design.** the section above already says why: a terrain quad is 0.68 m across on the home island at the finest tier and 2.3 m on mobile, and the vertex colours can only carry a feature several quads wide. a footpath is 1.5 m and survives as a soft band. a *rut* is two thirds of a metre. painted into that grid it does not come out thin, it comes out **absent** — the first attempt at this feature painted ruts into the terrain and `scape:diff` reported `same` at all six poses, because the ground has no vertices to spare where the wheels run. widening a rut until the grid can hold it stops it being a rut and turns the road into one dark strip.

a ribbon traced along the track carries its own vertices at its own spacing — a cross-section every half metre, five vertices across each rut — so the ruts are as fine as the wheels that made them and cost exactly the same on every tier. `minimal` gets the ruts `ultra` gets.

**the seam is closed with colour, not with blending.** the ribbon's two outer vertices are painted with the *ground's own* colour at that point, sampled from the same [`createTerrainPainter`](src/scene/landscape/terrain.ts) the terrain patch beside it used, and only the middle darkens toward wheel-packed earth. so there is no transparency to sort, no fade to tune and no second opinion about what colour the road is: the edge already matches what it lies on, whatever the season and the altitude band have done to it. the ribbon floats 6 cm, which clears the chord the terrain triangles cut under it without reading as floating from an isometric camera.

**both ruts wander together, because they are one axle.** the sideways drift and the thinning along the line come from a smoothed 1D value noise on the shared coordinate hash — interpolated between whole cells, because `hash2` is a hash and not a field, and a rut jittered by a raw hash is gravel. deterministic, and independent of every other generator: adding a prop does not move the ruts.

**wear belongs to the yard.** it is full where the traffic is and gone `cartRuts.reach` metres out, which is what stops the road reading as uniformly driven along its whole length. `cartRuts.wear` at 0 is a track nothing has ever driven down — the ribbon is not built at all, so it costs a merge and a draw of nothing rather than drawing nothing at cost. there is no separate switch.

**the paint pass came back, at the size paint can hold.** the ribbon carries the two lines because nothing else can — but a rut is not all a cart leaves. the *corridor* it runs down gets damp and packed as well, and a corridor is metres across rather than centimetres, which is exactly the scale the vertex grid does hold. so [`terrain.ts`](src/scene/landscape/terrain.ts) darkens the road toward the ribbon's own rut colour, **squared** against the track's own falloff so the dirt sits on the crown and the verges keep the track colour — flat across the corridor it darkens the edges as hard as the middle, and a road evenly browner edge to edge reads as a *narrower* road rather than a worn one.

the two fade on one shared `trafficAt`, so the lines can never outlive the dirt they sit in or the other way round. and because the ribbon samples this painter for its own outer edge, that edge picks the soiling up unasked and the seam stays invisible: both lerp toward the same colour, so the middle of a rut simply lands nearer it instead of overshooting past it. `cartRuts.reach` is 40 m against a road that never gets more than about 26 m from the gate, so as tuned the fade is still running when the road runs out — pull it under that and the far end starts coming back to its own colour.

**it lies on the terrain as *drawn*, not on the ground as authored.** these are two different surfaces and the gap between them is not small: the mesh is a chord between vertices up to 2.3 m apart, and where the ground curves it stands tens of centimetres off `heightAt`. laid on the height field with a few centimetres of clearance, most of the ribbon ends up *under* the triangles it is meant to be lying on, and the ruts come out as a dashed line — which is exactly what the first capture of this feature showed. `drawnSurfaceOf` in [`terrain.ts`](src/scene/landscape/terrain.ts) reconstructs the plane of the triangle a point falls in, including which way the quad's diagonal runs, so the ribbon sits on the mesh and its 5 cm lift is a depth-buffer margin rather than a clearance.

**cost is zero draw calls.** the ribbon merges into the terrain mesh with the seabed and the three islands, in the island's local space and translated by the same origin. about a thousand vertices per island with a track, against the terrain's tens of thousands.

`cartRuts.*` is build-time and stays out of the overlay, like `footpath.*`. and a rut is 0.68 m wide, so it is under a pixel at world zoom: capturing one needs `camera.focusX`/`camera.focusZ` and a small view size — see [`agents.md`](agents.md).

## every effect, on every tier

a tier is a bundle of decisions taken from what the device says about itself, and the cheap ones leave whole systems out rather than drawing poor versions of them — no post chain on mobile, no shadow maps, no aurora and no stars on `minimal`. that is the right default and it is the wrong ceiling: it is the reader's hardware, and a preset written from a media query is not better informed about it than they are.

`runtime.effects` is the switch. `tier` is the preset as authored; `all` runs it through [`unlockEffects`](src/scene/quality.ts), which turns on every boolean and lifts every zeroed count to the smallest number at which that system still reads as itself — one veil is an aurora, a few hundred drops are a shower, a few hundred points are a sky.

**it turns systems on; it does not spend the tier's budget.** pixel ratio, terrain and water segments, the scatter budget, the shadow map size and the frame cap are untouched, and there is a test that says so. a phone asked for every effect gets every effect *at a phone's scale*, because those numbers are what the tier is actually for — handing them up as well would turn a switch into a way to cook a handset.

**it rebuilds the scape, and says so.** almost nothing in this config needs that; the modules re-read it every frame. what does are the decisions taken once, when the renderer and its programs are made — whether there is an `EffectComposer` at all, whether shadow maps compile, how many drops are in the rain's one static buffer. so this is the one control in the panel marked `rebuild`, and it unmounts and remounts on the same canvas rather than pretending to work until the next reload. the canvas is deliberately *not* renewed: its context is alive, and asking for another one is what the loss recovery is careful not to do lightly.

**a context loss takes it back.** the mobile preset drops the optical chain because a PowerVR handset loses its context to it, and this switch is what puts that back. if the device answers by dropping the context, [`context-recovery.ts`](src/context-recovery.ts) puts `runtime.effects` to `tier` along with everything else it walks down — the reader's answer is respected right up until the hardware disagrees with it.

`?effects=all` is the same switch from a url, which is the only way to photograph a phone tier with the whole chain on it.

**`reliefSteps` is the newest count, and the clearest case of the rule.** the ground's parallax march is a tap per step of the soil map, and the one-tap path has exactly one read of it to spend (the grain and its relief normal, together), so the two phone tiers march **zero** steps — lit grit on a surface that does not shift, rather than a two-step approximation of deep soil, which is a smear. desktop walks six and ultra twelve; unlocking lifts a zeroed tier to four, which is the fewest at which the silhouette of a rut stops stepping visibly.

**`lampSpill` is the newest, and the same rule from the other side.** every tier gets lit windows — the pane is two triangles and there is no device that cannot afford forty-five of them. what the tier decides is the rings of additive haze in front of the glass: `minimal` gets **zero**, which is a lit window on a clear night rather than a coarse glow, and desktop gets three. unlocking lifts a zeroed tier to two, which is the fewest at which the fan reads as haze rather than as a ring.

**`moleArmour` is the newest, and the third variation on the same theme.** the breakwater's mound is the same on every tier, because it is merged into a draw that already exists and a wedge of stone is what the structure *is*. what the tier decides is the apron of larger blocks tipped against the seaward face: `minimal` gets **zero**, which is an arm nobody has re-armoured since it was built — a thing that exists on every coast of this kind — and mobile gets one block every 2.4 m against ultra's 1.15. it is *not* in `UNLOCKED_FLOOR`, and that is deliberate and shared with `weirStakes` and `fencePalings`: those three are spacings in metres where smaller means more, so the floor's `Math.max` would turn unlocking into stripping, and a zero there is a real structure rather than a missing one.

**`haloArcs` is the newest count, and the one that went the other way.** the three paragraphs above are all a cheap tier being given less; this is a phone being given everything. the halo's second grant is the two mock suns and the shaft — two gaussians and a column on fragments one quad already covers — and withholding it from mobile would have been free, except that the capture harness pins `--tier mobile`. a grant the harness cannot reach is a sight no still in this repository can ever show, and the mock suns are the half of this system that *moves*. so `minimal` gets 0 — no quad, no program, no ring — the unlocked floor gets the ring on its own, and every detected tier gets both.

## the wind on the water

from a kilometre up the eye cannot resolve a wave. what it resolves on a sea is the *texture of the surface*: long rows of water the wind has roughened beside rows it has not, and glassy lees behind every island where the gust never touches down. the scape had none of it. one `water.roughness` covered the whole sound, and past the frame the swell can hold (`SWELL_REPEATS`) the sea was one even plate.

[`landscape/water-slick.ts`](src/scene/landscape/water-slick.ts) gives every lake fragment one scalar, `seaChop`, 0 glass to 1 chop. it is the lake's own fractal noise (`water.wave`) read in the wind's frame, stretched 2.5:1 down the wind and drifting on `wind.travel`, cut at a level the wind's strength sets, and calmed by the shelter map the lake already fetches. three readers take it, inside the chunks that were already there:

- **the body.** a slick lets the eye down into dark water; broken facets throw the sky's diffuse light back up (`mix(0.8, 1.18, chop)`). at this camera's angles the fresnel mirror is a few per cent, so this is the larger half of how a slick reads, and the first cut — mirror only — moved nothing anyone could see.
- **the roughness**, 0.48 in a slick to 0.8 in the chop, where the knob was one number.
- **the mirror and the ripple.** a rough facet mirrors a higher part of the dome and less of it; a slick's capillary waves are damped to a third.

**the cut is measured off the map.** the caps' note gives `water.wave` a median of 0.557; at this seed and size it is 0.42 (tenth 0.26, ninetieth 0.62), and a cut written from the caps' numbers left 4 % of a calm sea rough. `water-slick.test.ts` reads the real map: a still (where `STILL` zeroes the wind) is 10–50 % rough, a gale is nearly all of it, and at the authored wind the mean roughness sits within a tenth of the retired knob's 0.62.

**the ripple goes to its mean where the frame cannot hold it.** the 34 m ripple tile is forty repeats across the archipelago frame, a print rather than a surface. its albedo sheen and its two normal reads now fade between 16 and 40 repeats (`RIPPLE_REPEATS`) and skip their fetches past it. that pays for the field: the phone reads it once, the full lake through both untile lattices.

**one knob fewer.** `water.roughness` is gone; how rough the sea is belongs to the wind, and where to its bearing and the coast.

**cost.** no draws, triangles, programs or textures; census identical on every pose. per water fragment: one fetch on mobile, two on desktop, and at frames past 1360 m the ripple's one (mobile) or three (desktop) fetches are skipped.

## the sky over every shadow

the sky was two colours. three's hemisphere light mixes a ground colour and a sky colour by how far a normal tips toward the zenith, so every wall got the same half-and-half grey whichever way it faced, and on the phone — which has no room environment to add to it — a shaded wall printed near black. the chapel's white boards were a silhouette on the phone and white on the desktop.

- **the sky light** ([`sky-light.ts`](src/scene/sky-light.ts)) replaces three's `getHemisphereLightIrradiance` in `lights_pars_begin`, once, at the atmosphere's build — every lit program on every tier, no uniform, no program, no draw. two measured skies, mixed by the key's share of the light: the **CIE overcast** (three times as bright at the zenith as at the horizon), integrated over what a tilted face sees — `overcastShare`, the even sky's `(1 + up) / 2` × `0.79 + 0.21 up`, so a wall takes 0.40 of a field's light and a grey day models from above; and the **clear sky's** bright horizon and sun side — an upright face trades `CLEAR_BAND` (0.38) of its view of the ground for the horizon ring, and one turned to the key gains up to as much, leaning to the key's hue (turned away, to the sky's blue).
- **the sky mirror.** with no environment map three's indirect specular is black, and the desktop's pmrem room environment was a studio interior every wet stone and slate was reflecting. `SKY_MIRROR` appends to `lights_fragment_maps`, behind `!defined( USE_ENVMAP )`: the radiance along the reflected ray is the same sky light's irradiance over pi, the ray leaning to the normal by roughness⁴ as three's ibl lookup does (`skyRay`), and three's `EnvironmentBRDF` weighs it by fresnel. so every standard material on every tier takes the overcast at grazing angles; water, which carries its own mirror, takes a share through a `SKY_GLOSS` define (sea 0.3, beck 0.55, the fall 0.6). the room environment, its pmrem bake, `quality.environment` and `daylight.environment` are gone: one lighting path on every tier.
- **the sky is the sun's light, scattered.** `atmosphere.hemiStrength` is retired: the sky's intensity is a share of the sun's beam (`skyBeamShare` in [`sky-light.ts`](src/scene/sky-light.ts)) — ASHRAE's clear-sky diffuse factor (0.12 of the direct normal on the level, `SKY_CLEAR` in the rig's units) plus what the deck scatters (`SKY_CLOUD` × `skyCover`), measured at the opening cover so the frames the phone was calibrated on keep their light. a dry week lets the sun be most of the light, so the yard has shadows; a grey one does not.
- **the phone's fill is measured, not guessed.** with no image-based fill the hemisphere was scaled by 1.28. the phone's `near` frame reaches the desktop's mean luminance at about three times the authored sky; `SKY_FILL` (2.6) in [`atmosphere.ts`](src/scene/atmosphere.ts) with the horizon band carries it.

## the camera, balanced to the light

every frame had an olive cast, and the haze only greyed it over. with the aerial perspective switched off, the opening frame's sea was rgb 85 96 80 and the far range was khaki. the cause was the light rig: a cream key light (`sunColor` 0xffe8bd), an olive floor to the hemisphere (`hemiGround` 0x3d4433) and the meadow-green bounce all land on every surface together. a photograph never shows that, because a camera divides out the colour of the light it was exposed under. a white card in the sun prints white, and what is left is the colour of the things.

- **one gain, at the source.** [`white-balance.ts`](src/scene/white-balance.ts) takes the light on a flat white card (`cardIlluminant`: the key light by the sine of its height, plus the sky half of the hemisphere). it then works out a partial von kries gain (`whiteBalance`, `(lum / channel) ^ adapt` per channel, rescaled so the card's luminance is unchanged). `daylight.sample` multiplies that gain into every colour it hands out: the sun, the hemisphere, the sky dome, the haze, the water's mirror and the clouds. because it lands before any program sees a colour, it costs nothing on every tier.
- **partial, as a camera on auto is.** `ADAPT_DAY` 0.7 in daylight, `ADAPT_NIGHT` 0.3 in the dark, and a golden sun takes back `GOLDEN_KEEP` (0.45) of it. an evening stays warm, a moonlit night stays blue, and noon prints neutral with a trace of warmth in the sunlit faces.
- **the sun's hue is the air's.** `atmosphere.sunColor` is gone. `airlight(height)` is the sun's white seen through `AIR_COLUMN` × air mass of the same `AIR_SPECTRUM` the aerial perspective takes blue out of distance with. so the sun and the haze agree on what this air is, and the key light reddens as it sinks without a palette entry saying so.
- **the hemisphere's floor is the ground under the light.** `atmosphere.hemiGround` is gone too, and so are the fixed `GROUND_BOUNCE` (0.7 × the meadow under the sky) and the second directional light that stood in for the sunlit ground (`bounce`, aimed up from the anti-sun). see *the ground lights the walls* below.

### the ground beside a wall lights it

the floor below is one colour for the archipelago. [`place-light.ts`](src/scene/place-light.ts) makes it local. as the sky map is baked, the colours the meshes already carry go into a 3 m grid: the ground's, by the area it shows from above, and the upright faces', by theirs. a fragment reads the ground in front of it and writes `scapeFloor`, that colour over the mean the rig was lit with, and both the sky light and the sky mirror scale their floor by it. so a gable takes gold off the barley, grey off rock and little off the sea, and lying snow covers it all live. the second half colours what fills a hollow. it is a quiet term: with the rest of the run held still it moves 14 % of the yard frame's pixels by more than four levels, and the average pixel by one.

**and a painted wall is painted.** what made the red walls near black was not the light. the upright grain ([`props/upright.ts`](src/scene/props/upright.ts)) took the paint from 0.3 to 1.6 times itself, 2.4 stops, in patches ten metres wide. `BARK_TINT` is 0.7 about a mean of one, at the size of a board. fences, racks and gates are silver timber, as wood left out on a coast is.

### the ground lights the walls

a level ground of albedo `a` under sky irradiance `E_sky` and a key at sine-of-height `y` sends up radiance `a (E_sky + E_key·y) / π`, and a face looking down at it receives π times that. three's hemisphere term is irradiance in the same units as a directional light's `color · intensity · dotNL`, so [`ground-bounce.ts`](src/scene/ground-bounce.ts) writes the floor colour every frame as `a · (sky + key · keyIntensity · y · lit / skyIntensity)`:

- **a is the ground as it lies** — `palette.meadow` blended to `palette.snow` by the season's cover (`SNOW_SHARE` 0.85 at full cover). a sunlit snowfield lights every eave, bough underside and shaded wall from below; a green summer does not.
- **lit is the ground the key reaches** — the deck's mean shade (`deckMeanShade`: the cover times the beam's share) takes its cut, so broken sun warms the floor and overcast leaves the sky-lit ground alone.

it rides the hemisphere term every program already evaluates, so it is on every tier at no shader cost — and the directional light it replaced is out of every lit program. measured on the phone: the snowy noon yard 86.7 → 87.8 mean luminance (12.7% of pixels moved, all shaded faces over snow), the green noon yard 66.8 → 65.0 (the anti-sun lamp had been lighting the far side of every roof), the tour frames within a point of where they were.
- `palette.sky` moved from 0x98a9b4 to 0x9eaab0. the blue it had been given to fight the olive cast is now the balance's to give.

`white-balance.test.ts` states the claim. a white card at a summer noon prints at least 1.5 × (1 − `ADAPT_DAY`) nearer neutral than the raw light. no hour moves its luminance. an evening card stays warm (r/b > 1.15) and a night card stays cold (r/b < 0.9).

**cost.** no draws, triangles, programs, textures or uniforms; a dozen multiplies per `sample`, twice a frame. census identical to main: mobile default 139 / 0.95M, near 87 / 0.90M, far 115 / 1.38M, night 146, winter 145; desktop default 162 / 2.31M, near 222 / 4.82M.

## the grass is a canopy, not a plate

every leafy surface — the turf that fills the close frames, the crowns, the reeds and the tufts — was shaded as a lambert plate: its radiance went as the sun's cosine on the mean surface and looked the same from every side. a field of grass is a turbid layer of blades, and two measured behaviours of a vegetation canopy follow from that ([`props/diffuse.ts`](src/scene/props/diffuse.ts)):

- **lommel–seeliger, not lambert.** single scattering in a layer leaves at `μ0 / (μ0 + μ)`, so the canopy is flatter to the light than a plate: a bank the sun grazes keeps more of it, a bank tipped toward the eye shows more of its shaded interior. normalised to lambert where the sun and the isometric eye stand at the same height over level ground (`CANOPY_REF` = 2 sin 35.26°), so a level field at that hour keeps its albedo.
- **the hotspot.** looking down-sun every blade hides its own shadow: hapke's shadow-hiding term `B0 / (1 + tan(g/2) / h)` over the phase angle (`HOTSPOT_AMPLITUDE` 0.6, `HOTSPOT_WIDTH` 0.2), one at a right-angle phase. the pale halo round the antisolar point over a forest or a meadow; into the sun the same field is darker and flatter. `--poses canopy` frames the dry yard at three headings.

it replaces the lambert line in three's own physical `RE_Direct`, so every light — sun, moon, lamp — goes through it already shadowed, on every tier, weighted by the albedo's greenness (`LEAF_KEY`, the sward's key, times the terrain's rough-ground share; foliage is canopy outright): no uniform, varying, texture or draw. the far side of a crown keeps its light through the leaves (`TRANSMIT_FRAGMENT`, folded in from the retired `transmission.ts`).

the same run let the ground's detail climb the banks: the grit, the sward and the hummocks are projected straight down, so they were gated off from 26° (`smoothstep(0.3, 0.9, n.y)`) and every turf bank in the close frames was a smooth smear of vertex colour between textured levels. `FLAT_GATE` (0.25–0.55) keeps them full while the fall-line stretch is under 1.8 (56°) and lets go past 4 (76°), where the crag's strata take over.


**and nothing else is a plate either.** the same hook is the scape's one diffuse brdf now ([`props/diffuse.ts`](src/scene/props/diffuse.ts)), three regimes chosen by the albedo:

- **rough solids** — the trodden yard, the track, rock, stone, timber, the strand: everything neither leafy nor white. oren–nayar's facet roughness (`ROUGH_SIGMA` 0.5 rad, the measured order for clay and weathered stone) in its vector form, `1 + (B/A) · max(0, l·v − (n·l)(n·v)) / max(n·l, n·v)`, normalised by its flat term so a level yard at a right-angle phase keeps its albedo: only back-scatter lifts, and a ploughed field is brightest with the sun behind you. times a soil's opposition surge — hapke's `h` 0.06, narrower than the canopy's 0.2 (`SURGE_WIDTH`, `SURGE_AMPLITUDE` 0.45). down-sun a level yard takes 2.1× a plate's light, across it 1.4×, into the sun 0.99×.
- **snow and limewash** — lambert, by the least linear channel over `SNOW_KEY` (0.35–0.6): a bright albedo multiply-scatters and washes out the facet shadows a rough surface lives by.
- **the dome on a canopy** — the overcast most frames stand under is almost all sky light, and the direct-light brdf moved nothing there. lommel–seeliger integrated over a uniform dome is `2 (1 − μ ln(1 + 1/μ))` (`canopySky`), normalised to one at the isometric eye over level ground: a turf bank turned from the eye shows its lit blade tips and reads paler (to `SKY_LIMIT` 1.6), a bank tipped toward it shows the shaded interior (0.73). it replaces the lambert line in three's `RE_IndirectDiffuse_Physical`, weighted by the same leaf share. this is the term that moves the overcast frames: the phone's `near` frame moved 28 % of its pixels, `dry` 20 %, the wide frames 1–5 %.

**lesson: a brdf's geometry is the frame's, not the surface's** — an orthographic camera has one view ray, so the direct term shifts a whole level yard together (`canopy-225`, down-sun, moved 47 % of its pixels; `canopy-45` none), and under an overcast it is the *sky's* integral over the brdf, not the sun's slice of it, that the eye reads. cost: no uniform, varying, texture, program or draw; a `log` and two smoothsteps per fragment per light.
## the sun on the sea is a distribution

the sea's glitter was a blinn-phong lobe with a hand-picked exponent (24 to 120 by the sun's height), stretched along the sun's bearing by hand and scaled by a hand-made elevation envelope, with `KEY_GLITTER` 2.6 over it all. from the archipelago it was a few sparks or nothing: the lobe was tuned to the ripple's resolved normals, and at a wide frame the ripple has filtered to its mean.

- **cox–munk facets** ([`landscape/water-gleam.ts`](src/scene/landscape/water-gleam.ts)): the glint is a beckmann density over the half-vector, `D·F/(4·N·V)` with fresnel at the half-angle, under a ceiling of `GLINT_CEILING` (3) times the key light. the slope variance runs from `GLINT_SLICK` (0.012) on a slick to `GLINT_CHOP` (0.04) on the chop, the measured range of a calm sea and a fresh breeze. the long path of a low sun and the small spot of a high one come out of the distribution, not out of an envelope.
- **the variance is shared between the map and the lobe** (`glintVariance`, lean mapping in one line). close in, the ripple normal already resolves most of the slopes, so the lobe carries `GLINT_NEAR_SHARE` (0.3) and the sun breaks into scales. past `GLINT_RESOLVED` (14 to 160 m of frame) the whole variance moves into the lobe. most of the swell's tilt goes into it as well (`GLINT_SWELL_SPREAD`), because a regular swell train under a tight lobe rules the sheen into stripes. the wide frames get the broad sheen aerial photographs show toward the sun.
- `water-gleam.test.ts` states the claims. the density integrates to one, so a rougher sea spreads the sun rather than brightening it. the wide frame carries the whole variance, and the near frame carries only the unresolved share. the chop widens the sun and dims its peak.

## the air stands between the camera and the ground

the haze was the ground distance from the focus, as if someone stood at the middle of the frame and looked out. at the yard that is harmless: the far shore is out of the frame. at every frame that shows the archipelago it drew a **spotlight**: a clear disc at the centre and a milky rim, so the far shores came out as grey felt and the open sea as a pale plate. the find was an a/b with the water's own light zeroed (`outgoingLight = 0` after the reflection chunk). the sea at the frame's centre went black, and the edges stayed bright, so the haze was painting the rim.

- **the eye stands somewhere for the air too.** [`aerial.ts`](src/scene/aerial.ts) puts the eye where the water's glint already stands it (`EYE_DISTANCE` frame widths back along the axis, [`frame.ts`](src/scene/frame.ts)). the optical depth is the path from the fragment to that eye through an atmosphere whose density falls off as `exp(-height / atmosphere.hazeHeight)` (`airColumn`). a wide frame is a camera far off and high, so it looks down through a near-even veil that deepens toward the frame's far edge, which is how an aerial photograph looks. a close frame is a camera on the hill, and the yard is clear without a radius compiled in to make it so.
- **deleted:** the clear radius, the skew between the near and far side of the focus, `HazeRange` (now `hazeExtinction`, a number). `vAerial.x` is the air column in metres of sea-level air, and `.y` is spare.
- **the panel: one row fewer.** *the sky in the water* goes: how much a surface mirrors at an angle is the index of water, Fresnel's and not a taste. `water.mirror` stays a config leaf for `--set` and the url.

**cost.** no draw, triangle, texture, uniform or program. two `exp` per fogged vertex, in place of the ring's length. census unchanged: phone near 84 / 0.94M, default 134 / 1.02M, far 113 / 1.45M; desktop near 216 / 4.97M, default 150 / 2.50M.

## a shower closes the distance

a squall crossing the sound greyed the light and dropped its marks over the yard, and the far shore stayed exactly as sharp as it was on a dry noon: the haze was the only thing in the air. falling water is the densest thing a coastal sky ever puts there — a moderate shower takes the visibility to a few kilometres, wet snow to a few hundred metres.

- **the fall has an extinction of its own.** [`aerial.ts`](src/scene/aerial.ts) `fallExtinction`: two measured power laws in the rate (`FALL_RATE` 8 mm/h at a full fall), through Koschmieder's `V = 3.912 / σ` — rain `σ = 0.36 R^0.63` per km (a full fall sees ~3 km), snow `σ = 3.9 S^0.8` in its water-equivalent rate (`SNOW_WATER`, a quarter of the rain's: a full frozen fall sees ~600 m). hail counts as rain. `showerExtinction` adds the fall's coefficient to the haze's as rates, so a dry sky returns the haze untouched and a fall can only shorten it.
- **it rides `fogFar`.** the extinction length every fogged program already reads takes the shower, so every material on every tier sees it with no new uniform or program. the same height-thinned column carries it, so the yard, metres from its eye, stays clear inside a downpour and the archipelago frame takes the veil: the opening midwinter sleet halves the extinction length (1001 m → 491 m), and the phone `default` frame's mean luma goes 89 → 96, `far` 94 → 104.
- **the panel: one row fewer.** the deck closes with the rain (`skyCover` in [`cloud-shadow.ts`](src/scene/cloud-shadow.ts): `FAIR_COVER` 0.4 of the authored cover with no rain, the authored cover at `COVER_RAIN` 0.9), the way the mist turns the haze. *sky clouds* is gone; *the front · cloud, rain, hail, the wet and the veil* is one row, available on every tier. `atmosphere.cloudCover` stays a config leaf; `scape:map --stats` prints the cover the deck actually draws.

**cost.** no draw, triangle, texture, uniform or program: a `pow` pair per frame on the cpu. census unchanged: phone near 84 / 0.94M, default 134 / 1.02M; desktop default 150 / 2.50M. **still open:** the fall is grey, but it shares the air's blue-weighted spectrum in the chunk (a grey share needs a channel); the veil is the front's, global, not the squall's cell.

## the filter on the lens

every wide frame was milky, and it was five separate faults. each was found by zeroing one term at a time and reading what stayed.

- **a polariser** ([`polariser.ts`](src/scene/polariser.ts)). three lights reach the camera without touching what it points at: the sky's sheen on the sea, its gloss on leaf and slate, and scattered light in the haze. all three are polarised. one function gives fresnel's two polarisations and malus's law for an axis along the camera's up, and `scapePolariser` puts it on the sea's mirror and glint and on every standard material's sky mirror. the air takes one number a frame, rayleigh's polarisation for the plane of the ray and the sun. the camera meets level water 38° to 69° off the vertical and water's brewster angle is 53°. it has no knob: `POLARISER` is 0.7.
- **the sea had two suns and two skies.** with `water.mirror` and `water.sparkle` at zero the archipelago still lay under a grey sheen. it was three's own ggx lobe and hemisphere mirror, running beside the measured ones. they are dropped, and with them the roughness chunk, `eyeLights` and the gloss share that only tuned them.
- **waves tipped at the eye.** the ripple's and the swell's world-space slopes were added to a view-space normal unturned, on both tiers, so a wave running any way leaned toward the camera.
- **a sea is not a pane.** the camera drops to 21° close in, where flat fresnel goes to a mirror. `seaFresnel` is bruneton's 2010 mean reflectance for a sea of cox–munk facets, and reads the swell at its true slope rather than the shading's double. the mirrored sky takes the hemisphere light's own radiance.
- **the desktop exposed its air.** three mixes fog after tone mapping, so on the phone the haze is stated as it prints. a chain mixes it into the scene and exposes both, which made the desktop's veil two to five times the phone's and hid the islands. `DaylightState.printed` divides the iris out for the air, the shafts and the aurora.

**the iris.** one ceiling, `OPEN_STOPS` 1.9 (it was one number for a yard and another for the sea), so every daylight frame is metered, not pegged; the packed exposure spans 6, and a frame counts as land from 24 to 130 m rather than 40 to 260 m, so an island in a frame of sea is not metered as turf. a jump of the season or the zoom is a cut (`isCut`), as a scrub of the clock already was, so a capture no longer depends on the pose before it.

**cost.** no draw, triangle, texture, uniform or program; about 30 scalar operations a reflecting fragment, against a roughness chunk removed. **still open:** a cloudless noon yard still prints darker than one under broken cloud (medians 76 and 104); the additive bow, halo, stars and lamps do not take `printed`; ground fog whitens toward an undivided white on a chain.

## blue in the air and the water

the opening frame had no blue anywhere in it. the sea was a khaki plate (≈ rgb 86 89 80 with the fog off), and distance faded everything to one grey-green veil. finding out why took eight captures, each turning off one term (`--hide cloud-,mist-,…`, `atmosphere.sunStrength=0`, `palette.deepWater=0`, `water.roughness=1`), and the answer was not the water's colour at all. **with the albedo set to black, the sea still came out at 76 grey.** the sun's specular lobe made it, along with the sky and the cloud layers over it.

- **the eye stands somewhere.** an orthographic camera looks along one direction from every pixel, so every fragment of a flat sea saw the sun's lobe at one angle, and a lobe wide enough to be stable laid one even sheen over the whole sound. `EYE_GLSL` in [`frame.ts`](src/scene/frame.ts) gives the water a perspective eye `EYE_DISTANCE` (1.2) frame widths back along the camera's axis, about a 45° lens. the glint lands in one patch and the mirror takes more sky toward the far edge, because both read the same eye.
- **one sun, one sky.** three's own specular lobes are off the sea altogether (see *the filter on the lens*): it has a measured glint and mirror of its own.
- **the water has a body.** [`landscape/water-body.ts`](src/scene/landscape/water-body.ts) replaces the two grey stops with beer–lambert: the beach's own sand, wetted (`BED_WET`), seen down and back up through `WATER_ABSORPTION` per metre (red 1.2, green 0.42, blue 0.55: coastal water, peat-stained, so the shelves go green-turquoise and not caribbean cyan), against `deepWater`, which is now the colour a deep body scatters back. `palette.shallowWater` is gone.
- **every island stands on its shelf.** the height field is islands on a bathtub — the bed falls from a metre under the waterline to the flat floor nine metres down in one survey cell — so the body above only ever saw deep water and the wide frames' islands read as stickers on a plate. [`landscape/shelf.ts`](src/scene/landscape/shelf.ts) lays a shelf over the shore mask's depth grid: an exact euclidean distance from the shallows (`distanceField`; the chamfer it replaced had octagons for level sets, so every seaward bearing baked off it took one of eight values), `SHELF_FOOT` (0.9 m) at the coast to the mask's saturation a shelf's width out, the width a world field from 30 m (steep-to rock) to 210 m (a planed bank), the profile convex (`SHELF_PROFILE` 1.15) so the bank runs shallow and breaks at its edge. it only ever makes water shallower, never dry; the body, the surf band, the shallows that freeze first and the caustics all read it, because they are one bed. the roost and the shelter keep the raw plan — a gate is where the *land* pinches the water. no draw, uniform or fetch: one more pass over a grid the bake already holds.
- **so does the far coast.** the bathymetry mask covers the inhabited square and the far coast stands outside it, so the largest coast in every wide frame met black water along a knife line. [`coastline.ts`](src/scene/landscape/coastline.ts) solves each half-degree bearing's waterline off the coast's own section (`sectionAt`, marched and bisected) and bakes it, with the shelf's width there, into a 720×1 half-float strip; `scapeShore` reads it by the fragment's bearing beyond the nearest the coast comes and takes the shallower bed, seaward bearing and all — so the tint, the alpha ramp, the surf, the caustics and the ice reach the far coast with no new term. a beach a tenth of the shelf wide lets the sheet thin out over the coast's toe instead of ending at a guess.
- **distance takes the blue first.** [`aerial.ts`](src/scene/aerial.ts) mixes each channel by its own optical depth, `AIR_SPECTRUM` (0.85, 1, 1.4), weighted to unit luminance so the haze is exactly as strong as before and only its hue moved. the sky and haze palette (`sky`, `fog`, `skyTop`) moved from grey-green to the blue-grey of a northern overcast.

the full and lite lake fragments were two near-copies kept in step by hand. they are one generator now, `waterColorFragment(full)`, and differ only in the glitter: the two reads the phone cannot afford. they live in [`water-shader.ts`](src/scene/landscape/water-shader.ts); [`water.ts`](src/scene/landscape/water.ts) builds the lake and drives it.

**cost.** no draws, triangles, programs or textures. it is a few multiplies per water and fogged fragment. census identical to main: mobile default 139 / 0.95M, near 87 / 0.89M, far 115 / 1.38M, night 146, winter 145; desktop near 222 / 4.79M.

## the light the ground cannot see

the mobile frame had no shadows at all. phones skip the shadow map — the hidden depth pass is what firefox on the pixel 10 rejects — so every wall, boulder, fence and byre stood on evenly lit ground at every hour, pasted on rather than standing. the only ambient occlusion in the scape was a screen-space gtao pass on ultra, one tier in four, which cost a full-resolution pass and forgot every occluder off the edge of the screen.

[`sky-occlusion.ts`](src/scene/sky-occlusion.ts) answers both from one bake, once, after the dressing stands:

- **the heights.** the terrain is rasterised from above into a world-wide grid of *ground* heights (`quality.skyTexels` a side: 1024 minimal, 1536 mobile — a metre a texel — 2048 desktop and ultra). every solid on the two scape materials goes into a grid of *top* heights. a scattered family is rasterised once, not once per scatter tile. a triangle under half a texel adds only the ground it covers from above, at its mean height. without that, a 5 cm grass blade counts as a metre-wide column and a meadow shades itself like a forest. the first version did exactly that and darkened all the grassland evenly.
- **the sky.** how much of the sky a point sees is how far the average top round it stands above it, at five reaches: 1.2 m (a stone's skirt, the line at a wall foot), 3.5 m (a byre's shade on its yard), 9 m (the foot of a crag), and two that are the *terrain's* own — 26 m and 70 m, averaged over the land alone and closing on a gentle slope (`SKY_SLOPES`), so a glen floor, a cove under a fell and the saddle between two knolls hold shade a summit does not, and a lone byre closes nobody's sky seventy metres off. five box blurs answer that for every texel whatever the reach; the wide ones cost the bake a blur each and a frame nothing. ground level and top surface are both stored, with both heights, in one rgba8 texture. a fragment blends between them by where it stands, so the soil under a spruce is dark, its lower boughs less so and its tip not at all.
- **the sun.** on a tier without a shadow map, the same texture is asked whether anything stands between a point and the key light. `scapeSunLit` walks the top heights toward `Atmosphere.sunPosition` (`quality.sunMarch` taps: 4 minimal, 6 mobile, 0 where a shadow map exists, so the loop compiles out). the penumbra widens with reach. every wall, stone, crown and hill casts a soft shadow that moves with the sun, the moon at night included. a tree stands in that walk at its crown's full height (`standCrowns`, off the same casters the close frame uses): folded in by the ground its leaf covers, as the sky's half has it, a wood was half a metre tall and past ninety metres of view cast nothing.
- **read out in front.** an upright face reads the map up to 4 m ahead of itself (`scapeAhead`, `PLACE_AHEAD`). read where it stands, half of what the bake averages is the face's own building, and the half of the sky a wall turns its back on is already gone from the hemisphere's cosine.
- **where it lands.** after three sums the lights, at `aomap_fragment` (`INTERREFLECTION_FRAGMENT`, next). the hemisphere's reflection takes the whole visibility, its diffuse light the visibility and what the neighbours send back, and the direct light the march and the casters alone. both materials, two fetches plus the march, no draws.

**and what hides the sky is lit.** the occlusion only took light away, so a sunlit yard fell to 16 of 255 in a building's shadow beside 110 in the sun: four stops, where a clear sky's shade is under three. [`interreflection.ts`](src/scene/interreflection.ts) is the light between surfaces, in the same chunk:

- **counted once.** the bake, the contact casters and the seat are three resolutions of one question, and they were multiplied as three obstacles: a building had been in the bake and in the block casters both. they meet in a `min`.
- **the bounces.** light in a hollow leaves by the aperture or lands on a neighbour and starts again: `cavity`, `seen / (1 - a (1 - seen))`, the geometric series in closed form, per channel. the neighbour is half this surface's own albedo and half what stands there (`NEIGHBOUR_KIN`, the place map's second half; the grey card where nothing does). dark turf gains a few percent, snow and limewash keep most of their light.
- **the sunlit wall opposite.** a face turned from the sun looks at faces turned to it. `oppositeLit` is the mean sun over every heading across from this one, a quadratic within 0.006 of the integral (`interreflection.test.ts`); the sun enters the hollow by the aperture the sky does, so the term is nothing in the open and nothing in a sealed crack.
- **the sun is blocked or it is not.** the sky's occlusion had also dimmed the direct light by up to a third. the march, the casters and the shadow map are the only things that take the sun now.

no uniform, texture, varying, program or draw. phone `dry` p25 / median 24 / 48 → 34 / 57, with the film's toe (`CONTRAST_TOE`); `noon` and `winter` within a level or two. at zero `look.ao` turns the bounce off with the shade.

**one knob for occlusion.** `look.ao` was the strength of the ultra-only gtao. it is now the strength of the sky map on every tier, and 0 turns off both the shade and the march's shadow. it is in the optics panel as *occlusion*. `terrain.detailScale` and `terrain.detailMacro` are constants (`DETAIL_TILE`, `DETAIL_MACRO` in `props/material.ts`): neither was ever a decision about the place. the panel loses two soil sliders and gains one.

**cost.** no draws, no triangles, the same 30 programs. the bake runs once, in the task after the first dressed frame. on this container it takes 0.34 s on mobile; desktop measured 1.0 s before the box blur was rewritten to walk rows, which cut the blur from 353 to 135 ms at 1536². the texture is an rgba8 upload of 9.4 mb on mobile and 16.8 mb on desktop. ultra runs one full-resolution pass fewer.

## every thing meets the ground

the sky map's first reach is 1.2 m and the phone's texel is 1.48 m, so on the tier most people see it had nothing to say at a stone's foot: the bale, the boulders, the barrel and the cairn stood on the yard with no shade under them and, under sun, no shadow either, because the march walks the same texels. [`contact.ts`](src/scene/contact.ts) gives them both, on every tier, with no draw:

- **every small solid is a sphere.** at the bake, every instance of every solid family (and every lone small mesh) is sized off its bounding box: half its footprint, never much taller than it stands. moving families (the flock, a dynamic instance buffer) and anything merged larger than 2.6 m are left to the bake's own reaches.
- **binned, not looped.** when the frame moves, the spheres are binned into a 96² grid over the ground the frame can see (`CONTACT_WINDOW` view heights square: a yard on a mound is ten metres nearer the lens than the focus) — a float texture, written only when the window crosses a cell. a fragment reads the `CONTACT_SLOTS` (6) casters that reach its own cell, largest first, with `texelFetch`. past a 90 m view there is no window and the read returns on its first test.
- **shade.** a sphere of radius r at distance l takes `cos θ · r²/l²` of the sky — the solid angle it covers, cosine-weighted: the ground at a stone's foot darkens and the shade is gone a stride off; a face turned away takes nothing, so a stone never shades itself.
- **shadow, where there is no shadow map.** the same spheres cast a soft shadow along the sun, its penumbra widening six centimetres per metre of throw (`CONTACT_PENUMBRA`; it was eighteen, which blurred a rail's shadow away before it reached the turf). it compiles in only on the tiers whose march is on.
- **the seat.** the solid's own side of the crease: a face not turned to the sky loses up to half its sky within 45 cm of the ground (`SEAT_HEIGHT`, off the bake's ground height), so every post, wall foot and stone goes into the turf. not on the terrain.

**and the long things cast too.** the steading's merged draw — every fence, dyke, snow fence and hand-placed prop — was one bounding sphere far past 2.6 m, so none of it had a seat or a shadow on the phone. a caster is a **capsule** now ([`props/casters.ts`](src/scene/props/casters.ts)): a segment, a radius and a *density*, and a ball is a capsule of no length. every run builder hangs its own on its geometry (`castersAlong`: a capsule per three metres of chord or per bend, axis at half the run's height, radius half the height — a wall's shadow is set by how tall it is), a placed prop carries its oriented box (`standCasting`: the long axis, the other two's larger half as the radius, its density the prop's own fill seen across its thin side — the triangles' projected area over the box face, so a gate is a frame and a cart a block), and the steading's mesh carries them all (`userData.casters`). a split-rail fence is a third wood (`FENCE_FILL` 0.32), a snow fence half: the shade and the shadow take the density, so the rails let the rest of the light through. the shade is the ball at the segment's nearest point; the shadow is the sun ray's closest pass by the segment. two texels a slot (`SLOT_TEXELS`); the home island carries 888 capsules.

**and the houses are blocks.** a capsule as wide as a farmhouse is a ball four metres across, which shades nothing within two metres of its own wall — exactly where a house's seat is — so every building stood on the phone's yard with only the bake's 1.5 m march under it and no sun shadow. a prop wider than `BLOCK_SPAN` (2.2 m) both ways is a **block** now (`propCaster`): an oriented box in the same eight floats, its density stored negative as the flag, standing `BLOCK_HEIGHT` (0.7) of its bounding height — the walls and half the gable. the sky it hides is a wall's (`blockShade`: `(1 − x/√(x² + h²))/2` of a level ground's cosine-weighted dome, half at the foot, narrowed by the width it subtends), and its sun shadow is a slab test against the box grown by half its penumbra, the box's signed distance at the chord's middle setting the edge (`blockSun`) — soft on every side. a block takes nothing inside its own footprint, so its walls and eaves keep their light. `raiseBuilding` hangs one on every farmhouse, barn, sauna, aitta, woodshed and chapel; the croft, the mill and the lighthouse take theirs through `standCasting`. blocks bin first and reach their half diagonal plus `CONTACT_REACH` heights.

**and the trees are crowns.** a spruce was one ball at half its height, reaching a few metres every way: no shadow on the turf, and no dark side. a growing tree carries a **crown** now (`crownCaster` on its geometry, so every instance has it scaled with it; pine and birch add their trunk): a segment from the lowest boughs to the tip, a radius, a spire's outline with a notch over each whorl or a round head's, and how much of it is leaf.

- **the beam is dimmed by the leaf it crosses** (`crownPath`): beer and lambert's law over the length of the ray inside the crown. a shadow is deep down its middle and thins at the rim, a spray on the lit side of its own tree has nothing before it, and one on the far side has the whole crown, softened by `CROWN_KEEP` for the light scattered on inside.
- **flecks** (`scapeFleck`): the leaf is shared out in clumps and gaps on the plane *across* the sun, so a spray, a rail and the turf along one ray take the same fleck, stretched as the sun drops. asked once a fragment, only where a crown was crossed, and gone before it aliases.
- **binned down its shadow** (`sweepOf`): a crown's reach is the strip its shadow covers, not a disc of that length, or a stand would fill every slot with trees that shade nothing there. the bins are redone when the sweep has moved an eighth of a metre a metre.
- **not twice:** the sky map is kept with the trees and without (`sky-occlusion.ts`). while the casters are in the frame the march asks the one without, and past 90 m the one with.
- a tier with a shadow map takes the crown's shade of the sky and leaves the sun to the map.

**cost.** no draws, triangles or programs; one float texture (1.8 mb) uploaded when the window or the sun's sweep moves (about 10 ms of binning), and up to `CONTACT_SLOTS` pairs of fetches on close frames only. measured on the phone `near` frame: 18% of pixels moved, mean luminance 90.2 → 87.1, every other tour pose 0.00–0.02%.

## the fog on the low ground

ground mist was a stack of world-sized transparent sheets a metre apart: one full-frame blend each on every tier, cut by a baked mask, and flat — a sheet does not know a roof stands above it, so it veiled the ridge as much as the sill. it is a function of the fragment now, in the fog chunk every fogged program already includes ([`aerial.ts`](src/scene/aerial.ts), `groundFog`).

- **a profile in height above the waterline.** radiation fog is the night's cold air, run downhill and stopped. nothing lies on the water (the sea is warmer than the air, which is why a bank stops at the shore), it is thickest a metre up the strand (`GROUND_FOG_FOOT`), and it thins by e every `GROUND_FOG_HEIGHT` (2.6 m). a house stands with its sill in it and its ridge out, a spruce with its crown clear, and the lighthouse out of all of it.
- **the sun lifts it.** the bank goes as `burnOff`: the sun's irradiance on a level field (its height times the share of the beam the front and the deck let through) against `BURN_HEIGHT` — a clear noon has none, a dawn most of it, a grey day under a shut front keeps a mist in the hollows. before it, the authored mist stood a sunny noon yard in half a veil.
- **banks, not a veil.** `groundFogBank` is two warped sines in world metres — banks about 150 m across with 40 m wisps in them — evaluated per vertex, so the fragment pays two `exp` and nothing else. no texture, no mask, no clock: the banks are pinned to the world.
- **grey, and lit by the sky.** droplets scatter every wavelength alike, so the fog does not go through `AIR_SPECTRUM`; it is the horizon's colour pushed toward white by how bright that colour is, so it does not glow at night. it is painted before the haze of distance, because the air is between it and the eye.
- **the day burns it off.** the amount is `atmosphere.mistAmount` times `1 + GROUND_FOG_NIGHT × (1 − day)`: the same knob is a dawn with the strand gone and a noon with a trace in the hollows. it breathes on `atmosphere.fogBreath` with the haze.
- **no new uniform.** the amount rides in three's `fogNear`. the clear radius that uniform carried never moved, so it is compiled into the chunk, and the uniform every fogged program already has is free. that is how one term reaches the terrain, every prop, every instanced tree and the water on every tier without one `onBeforeCompile`.
- **what went.** the flat `mist-N` sheets, their red mask channel, and `haar.drag` (one substance, one drift). the upright slices went last: by then they added no fog a frame could show, only the ruled lines where a card met the sea or the yard edge-on.

## a quilt on the heath

rough grazing on a northern coast is not a lawn: moss, sedge, heather and bare peat lie in patches a few tens of metres across. one meadow green was the loudest tell in the close frames. `heathFragment` in [`props/material.ts`](src/scene/props/material.ts) reads a field at `HEATH_TILE` (a 125 m tile) and pushes the albedo toward a warm heather or a yellow moss by up to `HEATH_HUE`, and the lightness by `HEATH_LIGHT`. it is weighted by the season tint's own green test, so paint, stone, sand and water never take it. it is not let go with the zoom, because the archipelago frame is where a quilt reads best. the six-tap path reads it off the wear map at a sixth of its frequency, decorrelated from the damp patches. the phone's one-tap path reads it off the grain map, the one texture it binds. so both tiers get it for one fetch. `terrain.detailGrain` opens at 0.7: at 0.34 the grit was there and invisible.

## a hundred winters on every stone

grey stone and silvered timber in a coastal photograph are never the colour they were cut. moss takes every top and the faces turned from the sun, and lichen crusts whatever the moss has left: pale grey-green inland, and the orange of *xanthoria* in the splash zone (`SPLASH_ZONE`, 3 m above the waterline). [`props/weathering.ts`](src/scene/props/weathering.ts) adds this to the shared ground material on both tap paths, so one term reaches every boulder, wall, cairn, slate roof and outcrop on every island.

- **keyed on the albedo, not on a prop flag.** `weatherable` takes near-neutral mid-greys only. chroma is measured on the square root of the linear albedo, so the band reads like the palette. paint, plants, sand, straw, soil, whitewash and snow keep their colour. `weathering.test.ts` pins this against the palette: granite, slate, dead wood and driftwood weather, falu red, trim white, grass, sand, hay and soil do not.
- **patches and rosettes, not contours.** the term used to threshold the grain map twice — its high half moss, its low tail lichen — and a band of a fine field is a contour line: every boulder in the `near` frame wore a pale web like camouflage netting. moss is now broad cushions, a smooth world field at `MOSS_PATCH` (0.9 m) and a third of it (`scapeMottleNoise`, in place), on the tops and the shaded faces; lichen is rosettes, one disc per `ROSETTE_CELL` (0.34 m) of face, kept on a hash (`ROSETTE_SHARE`), at a hashed place and radius that leaves `ROSETTE_MARGIN` to the cell's edge — no search, no seam — with a darker rim. the grain map is still read once along the face, only to rag their edges. each scale lets go to its mean cover by its own width on screen. `weathering.test.ts` states it: no rosette reaches its cell edge, the cover is the share's, and no growth thresholds the grit.
- **joints a metre apart.** the two world joint sets in [`props/fissure.ts`](src/scene/props/fissure.ts) crack at 1.15 m and 1.7 m (they were 0.46 m and 0.71 m), 1.6 cm open, half the lengths tight, with a sunken lip — a boulder carries two or three fractures, not a lattice.
- **no knob.** it rides on `terrain.detailGrain`. wet darkens it and snow lies over it, in the order the world does them.
- **turf is not stone.** the terrain's olive sward is as neutral as granite by chroma, so until the turf gate (`TURF_LEAN`, `TURF_COOL`: green over red *and* over blue, on the square root) three quarters of the land's vertices weathered — the meadow in the `near` frame was crusted white with lichen and ruled with strata. every stone and timber in the palette leans red of green; the gate drops the terrain's stone share from 73% to 14% (rock and shore).
- **one albedo through the block.** the moss and the lichen are mixed over what the strata and the joints left, not over the colour the block began with — before, the strata's darkening was computed and thrown away.

### joints and crystal

a stone at the `near` frame was a smooth, evenly lit blob. real granite and gneiss are broken by *joint sets* — families of parallel fractures across the whole outcrop — and every face between them is speckled with crystal. [`props/fissure.ts`](src/scene/props/fissure.ts) is both, inside the stone block after the strata, so every boulder, dyke course, cairn, erratic, crag and outcrop gets them from the albedo alone, on every tier:

- **two joint sets** (`JOINTS`: steep world planes 0.46 m and 0.71 m apart), each wandering a hand's width off its plane, each fracture broken into lengths by the *other* set's lattice so cracks end in t-junctions (`JOINT_OPEN` of the lengths are open). a crack is a dark recess (`JOINT_DARK`) with a lip that turns the normal into it, so it is lit rather than drawn. planes in three dimensions cut every face in lines whichever way it is turned, so nothing smears down a wall.
- **crystal**: one hash per `CRYSTAL` 4.5 cm world cell, dark (mica) and pale (quartz, a little polished) in its tails.
- each scale lets go by its own screen width (`FISSURE_FADE`, `CRYSTAL_FADE`), so a wide frame keeps its tone and does not shimmer. no texture, uniform, varying or program; `fissureAt` and `jointCoord` are the cpu twins.

## every roof is laid in courses

the chapel, the farmhouses, the boathouses and the mill wore their roofs as single charcoal slabs — the largest flat surfaces left in the `near` frame. a roof in a photograph is the rhythm of its courses: the shadow line every butt drops onto the course below, the staggered joints, one shingle silvered by the weather beside a browner one, moss in the wet lines. [`props/courses.ts`](src/scene/props/courses.ts) adds it to the shared ground material on both tap paths, after the boards and before the stone term.

- **chosen by pitch and albedo.** `courseShare` takes faces pitched like a roof (`ROOF_PITCH`, normal-up 0.42..0.98) whose albedo is the shingle family (`ROOF_WARMTH`, `ROOF_LUMA`): warmer than granite, cooler than timber and peat, never pale. turf roofs stay heath; the terrain's program (`USE_COLOR_ALPHA`) never evaluates it. the stone term reads the roof share it leaves (`scapeRoof`) and stands back, so a roof is not ruled with strata.
- **geometry from the face.** the unperturbed normal gives the fall line and the pitch; world height over the pitch's sine is the distance up the slope, in `COURSE_GAUGE` 0.21 m courses; ground position across the fall is the distance along the eave, in `SHINGLE_WIDTH` 0.17 m shingles staggered half a shingle a course. the butt is a lip turned down the slope, each shingle lies a little flatter than the roof, the joints roll.
- **let go by the pixel.** lines and relief fade between `COURSE_FADE` 0.16 and 0.45 courses per pixel; the tone is zero-mean, so a far roof keeps its colour. no texture, uniform, varying or program — every tier.

## every wall is built of boards

the barns, sheds, boathouses and the chapel were flat painted cards: one colour per face and the stretched bark field. a timber wall in a photograph is the rhythm of its boards — a dark seam between each pair, one board a shade off the next, the shadow line under every course of weatherboard — and that rhythm is what says *building* rather than *block*. [`props/boards.ts`](src/scene/props/boards.ts) adds it to the shared ground material on both tap paths, after the upright grain and before the lichen.

- **two claddings, chosen by the albedo.** `boardShare` takes upright faces whose albedo is paint (chroma past `PAINT_CHROMA`) or whitewash (light), and not a plant. the dark and saturated ones — falu red, tar, brown timber — stand in board and batten, `BOARD_WIDTH` 0.22 m with rolled edges; the light ones (`LAP_LUMA`) — limewash, trim white — lap in 0.19 m courses, each lip facing down and throwing a line on the course below. birch stems get the lap's dark bands, which is what a birch has. grey stone falls to the weathering term instead, and `boards.test.ts` pins that no palette colour is both.
- **one run per board.** the board is the rain run's width (`runoff.ts`), so a shower runs down a wall a board at a time.
- **let go by the pixel, not the frame.** each fragment measures how many boards its pixel spans (`fwidth`) and fades the seams and the relief between `SEAM_FADE` 0.18 and 0.5 boards per pixel; the per-board tone is zero-mean, so a wall too far to resolve a board keeps its colour rather than shimmering.
- **no texture, uniform or varying.** a hash, a fract and a few smoothsteps on numbers the fragment holds — every tier, the phone included. it rides `terrain.detailGrain`, a config leaf (`--set`, the url) since the panel stopped carrying it.

## a cloud's shadow is its column

the shadow was a fixed 70 % multiply wherever the cut field was whole, weighed by an authored darkness and the cover, so a three-hundred-metre core and a ten-metre wisp threw the same shade, and the cover was an *opacity*: a dry week's sky was a front's cells, each half transparent. now [`cloud-shadow.ts`](src/scene/cloud-shadow.ts) does two things, on every ground, foliage and water program, every tier:

- **cover is how much of the sky is cloud.** `coverLift` moves the heaped field against the cut (`COVER_LIFT` 0.6 per unit of cover past the opening 0.5), so a dry week (`skyCover` 0.2) breaks into scattered cumulus with blue between and a front closes the gaps. the deck, the shadow, the mirror and the sunward march all read the lifted heap (`uCloudLift`), so they stay one sky; the cover's only other job is the deck's fade-in (`coverFade`, `DECK_SOLID`).
- **the shadow is the beam the column takes.** the column over a point is the cloud's height there (`cloudTall`), Beer–Lambert at the cumulus' extinction through the sun's slant (`uCloudDepth`), and what comes out underneath is the diffuse light a cloud that absorbs nothing lets down (`diffusePass`, the two-stream answer): a fringe passes most of the sun and the thickest core about a fifth. it was the scattering octaves the march uses, which light a *flank*, and read as a shadow they put every core at zero: one flat dark blot. the column is `COLUMN_REAL` 2.5 times the drawn one, since the drawn crown stops at 150 m to keep the islands in sight.
- **and it has a penumbra.** the sun is half a degree wide, so an edge a kilometre and a half up lands some `PENUMBRA` 14 m soft. the billows are read over that footprint, and the cut starts `SHADE_SOFT` earlier, so the shadow has no turrets. `atmosphere.cloudShadow` is retired; the meter's reference (`METER_REF`) is read under the mean shade (`deckMeanShade`).
- **a cloud takes the sun and leaves the sky.** the shade was multiplied into the *albedo*, so a cloud dimmed the skylight, the lamps and every wall that never saw the sun, and its strength had to be talked down by the beam's share, the hour, the moon and the front to make up for it. it is one global now, `scapeKeyPass` ([`sky-light.ts`](src/scene/sky-light.ts)): 1 in every lit program, written by the programs that stand under the deck, and read by what the key does (the direct light, the bounce off lit neighbours, the light through a crown, the sky's lean toward the sun, the sea's glint and the net on its floor). a shadow is blue because the sky still lights it. only the haze keeps the beam's share (`shadeAmount`), because the air is lit by both.

`--poses shade` carries `shade-dry`, the archipelago on a dry afternoon: before, no cloud shadow at all; now a field of separate dark cumulus shadows on the sound.

## the cumulus is a volume

the deck is a height field, the heaped cloud field over its cut, and it used to be lit one facet at a time. a turret behind a taller one caught the same sun as the crown in front of it. [`cloud-volume.ts`](src/scene/cloud-volume.ts) lights each top by what reaches it *through* the cloud. it makes two reads of the same heap at 45 and 130 m toward the sun's bearing, and wherever the field stands above the climbing ray, the ray is in cloud for that stretch, at a cumulus' extinction. a cloud scatters far more than it absorbs, so the light that gets through is a sum of three scattering octaves (Wrenninge), each weaker and softer than the last. a shaded flank is grey, lit by the sky. at a low sun one cloud shades the next. the march reads the *heap*, not the raw field: in the wide frame the raw field is the analytic bank alone and has nothing to shade with.

## one cloud, three places: over its shadow, and in the sea

from the archipelago frame the whole picture was grey. the culprit was found by zeroing knobs, not by hiding meshes: two or three cloud sheets of a private 128² alpha bake, scrolled on drifts of their own, laid white wisps over every island and the open water — and no cloud in them stood over its shadow, because the shadow was another bake. under them the sea mirrored a two-colour lerp multiplied by the cloud *shadow* at its own point, so the water reflected the shade lying on it rather than the sky above it.

- **one field.** [`cloud-shadow.ts`](src/scene/cloud-shadow.ts) splits its lookup into `scapeCloudField` (the cut field, where the cloud *is*), `scapeCloudShade` (the shadow) and `scapeCloudCover` (the field at the sky's cover), and publishes the downsun throw as `uCloudThrow`. the shadow at ground `g` is the cloud at `g - throw`, so a reader that wants the cloud over a point adds the throw back.
- **the deck draws it.** [`clouds.ts`](src/scene/clouds.ts) is one sheet, not two or three, with no bake: a `ShaderMaterial` reading the shadow's own uniforms at the cloud's place. one more read of the field `RIM_REACH` (26 m) toward the sun lights the flank the sun is on (`LIT_GAIN`) and greys the lee (`SHADE_GAIN`; both since replaced by the scene's own light, `deckLight`); the field's cut is the gap, so the sea shows between clouds. `deckAlpha` caps a core at `DECK_ALPHA` 0.5 of what is behind it.
- **the sea mirrors the sky along the reflected ray.** [`landscape/water-gleam.ts`](src/scene/landscape/water-gleam.ts) reflects the eye about the normal the swell and the ripple have bent, takes the ray to world space, and reads the dome by how high it climbs and the cloud where it meets a base `MIRROR_DECK` (90 m) up. a degree of ripple tilt drags the image metres along the ray, so a cloud's reflection is broken into the wind's streaks; the reflection lies displaced from the shadow, as a mirror displaces it. the old `skyChop` dome guess is gone; a rough patch still mirrors less (`seaFresnel`) and higher.

**the panel, two rows and a section fewer.** *the sky in the water · sea, glitter, tarns* (`water.mirror`) turns the sea's mirror, the sun's glitter (`sunGlint` = `water.sparkle` × mirror), the moon's track (a share of the glitter) and the tarns' polish (`tarn.mirror` × mirror). *glitter · sun and moon* and *the tarns* are config leaves now; *running water* joined the sea, and *fresh water* is gone.

## one weather from the shore to the hills: the deck passes over the far coast, and the wind is the sea's

**the hills cut the deck.** the deck is a sheet at `atmosphere.cloudHeight` (34 m, the height every cloud shadow is thrown from), and the far shore's hinterland climbs to 83 m. the depth test cut the sheet along the land's own 34 m contour, so in the `default` and `far` frames every far coast wore a white rim of cloud with clear ground behind it — the weather stopped at the beach. zeroing knobs found it: the rim stayed with `atmosphere.mistAmount=0` and went with the deck hidden. an orthographic frame cannot see how far along its axis a sheet lies, so the deck now slides toward the camera by `deckLift` (the far shore's `rise` less the cloud height, plus 8 m) over the axis' sine ([`clouds.ts`](src/scene/clouds.ts)): every pixel lands where it did and no hill stands in front of it. the field the deck reads, its shadow and its image in the sea are unmoved. a perspective camera would see the slide, so it keeps the sheet where it is. cost: one uniform and four vertex instructions on a two-triangle sheet.

**the wind is the sea's.** the panel had a *wind* row and a *sea state* row, and the sea is what the wind raises: a gale over glass, or a calm under whitecaps, was the one pair of settings nobody meant. the wind now rests at `wind.strength` × `water.state` (`restingWind` in [`wind.ts`](src/scene/wind.ts)), and the row is *wind & sea · gusts, swell, surf, caps, wash*. at the authored sea state of 1 every frame is unchanged. `wind.strength` stays a config leaf (the place's own breeziness) and is still what `STILL` zeroes.

## cumulus from above: the deck is heaped, and has an edge

at the archipelago frame the camera has climbed past the deck, and there the deck read the weather bank alone (the cloud map repeats too often to show, so `scapeCloudKeep` is zero): every cloud was a smooth field cut with a wide soft edge, a grey felt laid over half the sea. a cumulus seen from above is heaped — cells a few hundred metres across with turrets on them — and its edge is crisp, because the droplets end where the rising air does.

- **billows at two scales** ([`cloud-heads.ts`](src/scene/textures/cloud-heads.ts)): `sky.heads`, a map of packed round heads (height in red, its own slope in green and blue), read once for cells some 120 m across and once for the turrets on them, moves the field the cut is taken on (`BILLOW_WIDE` 0.34 in the wide frame, `BILLOW_NEAR` 0.16 where the cloud map resolves). two fetches; mipmapped, so a turret the frame cannot resolve averages away rather than to grit.
- **heads, not noise.** the billows used to be the sea's wave map. value noise has no heads in it, and its wandering contours were marbling. a rising bubble is a hemisphere, so each of the map's three levels is a crowd of them and the surface is the highest; where two meet there is a crease, and the creases are what reads as cauliflower. the height is stretched to the mean and spread the old map had, so a cover is still that much cloud.
- **as opaque as it is deep** ([`cloud-volume.ts`](src/scene/cloud-volume.ts)): the deck's alpha is `opticalCover` of the cloud the eye's ray goes through (beer–lambert), and a cumulus' outer 32 m (`EDGE_DEPTH`) thin linearly to nothing, for the eye and for the march toward the sun alike.
- **a body** is the next section: the deck was a sheet with this heap drawn on it until it was given a height.
- **relief and occlusion.** the billows' slope heaps turrets on the broad facet the sun lights; the hollows between them keep `HOLLOW_LIGHT` (0.4) of theirs, sun and sky both. a sunlit deck stands about three stops over the land the iris is set for, so shade taken off the key alone left both sides of every turret at the same paper white and the deck a flat cut-out; the core is opaque (`DECK_ALPHA` 0.9).

the shadow on the ground was left soft; it is not any more (next section).

## the clouds stand up: one height, and three rays through it

the deck was a flat sheet with a cloud drawn on it. its height was three numbers that never met: 1400 m a unit for the sun's march and the shadow, 160 for the slope of a facet, and none for the eye. so the opening frame, half of it cloud, was cotton cut-outs lying on the sea. from a slant a cumulus is a heap on a flat base, and the heap is what shows.

- **one height** ([`cloud-volume.ts`](src/scene/cloud-volume.ts)): `cloudTall`, a dome 150 m high over the cut. the shadow's column, the sun's path and the eye's all read it.
- **the eye's ray** (`eyeHit`, [`clouds.ts`](src/scene/clouds.ts)) comes down through that slab in six slices and stops at the first top it gets under. crowns lean up the frame, hide what is behind them, and end in an outline rather than a contour of the noise.
- **filtered, then sharpened.** a turret is narrower than a slice, and a march that saw it drew every slice as a terrace. the ray is asked of the cells alone, filtered to its own stride, and the turrets are put back where it landed.
- **a turret is a ball**: round from wherever it is seen. so the turrets are looked up square to the eye, where the ray crosses the middle of the slab, and not where it landed. a lookup by landing place was sheared by the height under it, which drew every head as a swirl.
- **light by height** (`BASE_LIGHT`): a crown sees the dome, a base sees its neighbour's flank. it is also what separates the winter's cloud from the snow under it.
- **no read asks for its own derivative.** a ray lands far from its neighbour's at every silhouette, so every lookup down the ray carries the sheet's footprint (`textureGrad`).

cost: no draw, program, texture or uniform. a cloud fragment takes 28 texture reads where the sheet took 26, and clear sky 6 where it took 5. `atmosphere.cloudDrag` is now the constant `CLOUD_DRAG`.

**and the surf is drawn to a point** ([`water-surf.ts`](src/scene/landscape/water-surf.ts)): past two hundred metres of view the lace is under a pixel, and a crest it had let go of printed as one even stroke with round ends. `SURF_TAPER` narrows a crest by how little it has broken, a wider tear (`TEAR_TILE`, 61 m) opens it at the zooms the lace cannot, and a roller thinner than a pixel is averaged over it. one more read on a fragment inside the surf.

**and the coast wears it.** every second wave broke at the depth the biggest one does, which on these shelves is a hundred metres out, and the shore had no white at all: loose commas adrift round a bare island. two things changed. most sets break on the inner bank and only the rare big one out on the shelf (`SURF_SETS`). and the wash is measured past the shelf's foot (`WASH_REACH`), not from the waterline: the bank drops to its foot inside two texels of the mask, so a wash on the bank alone was a metre wide and no frame drew it. it runs widest where the coast faces the swell, and a lee keeps a thin line. a whitecap goes through the same lace, where the biggest used to be a white egg.

## a cloud is a hill before it is a heap: lit flanks and blue lees

every turret had its light and the cloud had none. the facet's broad slope was read across the *eye's* bearing over 40 m, a few hundredths against a billow's own slope of one or more, so a cloud half a kilometre wide printed one white from end to end.

- **the flank faces the sun** ([`clouds.ts`](src/scene/clouds.ts), `flankSlope`): one read of the raw field, `FLANK_STEP` (110 m) toward the sun, against the middle of the eye's ray. the light asks for no other bearing, so the read across the eye is gone and the count is the same. the slope saturates at `FLANK_STEEP`, so a steep side keeps its turrets.
- **a crown has a summit** (`CROWN_OVER` 0.55): at 0.4 every wide cloud reached the 150 m ceiling a little way in and was a plateau from there.
- **the lee is lit by the zenith** (`LEE_HUE`): the hemisphere light is averaged with its hazy rim, and a crown stands above the haze. luminance of one, so the hue moves and the depth of the shade does not.

no draw, pass, program, uniform or texture read was added. `scapeCloudOver` is the field over its cut, lifted by the cover, and the deck's rays, the shadow's column and the heap all start from it.

## one sky: the cloud stands beside its shadow, and the air under it is out of the sun

three readers of one sky disagreed about its shape. the deck drew turreted cumulus; the shadow on the ground and the sea's mirror read the weather bank cut with a wide soft spread — a blurred grey blot under a crisp cloud. and the shadow was thrown from the deck's drawn 34 m, seventy metres at the tour's hours, a few pixels of a 1400 m frame: it lay under its own cloud, and the deck hid it. zeroing `atmosphere.cloudShadow` moved **0.3 %** of the archipelago frame.

- **one heaped field** ([`cloud-shadow.ts`](src/scene/cloud-shadow.ts)): `scapeCloudHeap` is the raw field plus the two billow scales (`BILLOW_TILES`, off `sky.heads`, a shared cloud uniform), and `scapeCloudField` cuts it at `CLOUD_CUT` over `CLOUD_EDGE` at every zoom — `CLOUD_SPREAD` is gone, the billows are the detail it stood in for. the deck reads the same heap (its slope too) and cuts it narrower (`DECK_EDGE`), so wherever the deck draws a core the shadow is full, and a gap in the deck is sunlight on the ground (`clouds.test.ts` states it). its private billow fetches are deleted.
- **the base is not the sheet.** `atmosphere.cloudHeight` is the cloud base the shadow is thrown from, 150 m; the sheets that draw the sky — the deck, the shafts' column, the bolt, the starfield and the aurora above it — stay at `DRAWN_DECK` (34 m, `drawnDeck`), because an orthographic frame sees where a shadow lands, not how high its cloud is, and the camera at full zoom-out stands eighty metres up. at the wide frames' hours each cloud now stands beside the slate patch it casts.
- **the air in the shadow is out of the sun** (`AIR_SHADE` 0.6): the archipelago frame is mostly haze and mirror, not albedo, so a shadow that darkened albedos alone could not show there. the haze's colour is shaded by the shadow over the fragment — three-fifths as hard as the ground, the sun's share of the airlight — through a define (`SCAPE_AIR_SHADE`) the four shadow-taking programs set and the fog chunk reads ([`aerial.ts`](src/scene/aerial.ts)). no uniform, no program.

cost: two billow fetches on each shadow-taking fragment (the ground, the foliage, both lakes), off one shared map; no draw, triangle or program. `far` moved 60 % of its pixels, `default` 27 %, `noon` 21 %; `near`, `night` and `winter` under 1 %.

**the panel, one row fewer.** *indirect light* goes: occlusion and ground bounce are the light of the place, measured at one. `look.ao` stays a config leaf.

## the deck takes the sun: a front's tops are white, and a core is opaque

from the archipelago frame the deck printed as dirty cotton: grey-brown smears over the far coast, a rain front a grey felt over the sound. two numbers did it. the deck's light was the horizon colour times `LIT_GAIN` 1.22 — and under a front the horizon is the overcast's grey, though the tops of a front stand in the sun (the veil is what a cloud does to the ground under it, not to itself). and its opacity was cover × reveal: at the `default` frame every core was **53 %** transparent, so a cumulus over land was land seen through cloud.

- **a surface in the scene** ([`clouds.ts`](src/scene/clouds.ts), `deckLight`): a top is lambertian at a thick cumulus' albedo (`CLOUD_ALBEDO` 0.85) under the *unveiled* key and the dome (`SKY_FILL`, now exported from [`sky-light.ts`](src/scene/sky-light.ts)), in the units every lit material is shaded in — several times the turf under the same light, through the same exposure and film. the lee takes `LEE_SKY` 0.6 of the dome and `LEE_KEY` 0.14 of the key diffused through the cloud. the night needs no case: the key is the moon's
- **a silver lining**: a Henyey–Greenstein forward lobe (`LINING_G` 0.75) on the thin fringe, from the cosine between the camera's axis and the sun — zero with the sun behind the eye, a glowing rim when the camera looks into a low sun
- **a core is opaque**: cover and the climb fade the deck in up to `DECK_SOLID` (0.25 of cover × reveal); past it a core hides what is under it. how much sky is clouded stays the field's cut (`skyCover`)
- **refactor:** `LIT_GAIN`, `SHADE_GAIN` and the horizon-to-white tint are deleted; the aerial chunk's three veils (haar, ground fog, sea smoke) are one glsl `aerialVeil`
- **cost:** one `vec3` uniform and one multiply-add on the deck's fragment; no draw, texture or program

## the sea reads as water

at every frame that resolves the swell the sea was marbled with closed contour rings, and a pale ruled bar ran off the lee of every island. both were found by zeroing knobs: `water.mirror=0` and `water.waveHeight=0` each took the rings away, `shoals.reach=0` the bars.

- **the deck along the ripple's ray.** the mirror read the deck along the ray the *swell* had bent, and a degree of tilt drags that image `2 · deck / rise²` metres: the swell folded the cloud field into caustic rings. the deck is now read along `deckNormal`, the ripple's alone ([`water.ts`](src/scene/landscape/water.ts), [`water-gleam.ts`](src/scene/landscape/water-gleam.ts)); the swell shades the mirror through the dome's gradient and its own faces. past the frame that resolves a facet (`GLINT_RESOLVED`) no image is read at all: each pixel's slopes point at many clouds, so the sea takes their mean (`MIRROR_MEAN_COVER`), and a cloud base is half the horizon's brightness, because the sea sees it from below.
- **the wide sheen glitters.** the sun's lobe over a wide sound was an even glow, which prints as fog. it is broken into flashes a pixel or two across, a long-tailed draw that averages one (`GLITTER_GAIN`), so the light is the same and it reads as sun.
- **the wind sea.** between the seventy-metre swell and the glitter there were no waves: the phone's lake had no ripple normal at all, and the desktop's was a 34 m tile of noise. `scapeChop` ([`water-chop.ts`](src/scene/landscape/water-chop.ts)) is a window of three octaves that follows the frame, as the ground's breakup does: the shortest waves a frame resolves, two crossing trains to a length, each with a sharp crest and a long trough, running down the wind at `sqrt(g / k)`. past about nine metres a wave loses its steepness, since no wind here has the fetch to raise it. three reads of `water.wave` bend the crests and gather them into groups. one normal chunk serves every tier: the desktop drops its four-read ripple. `water.rippleStrength` is how steep it stands.
- **spits laid by a drift.** the shoal banks ([`shoal.ts`](src/scene/landscape/shoal.ts)) meander off their axis, scallop at the flanks, and sink seaward (`DEEPEN`), so the shallow tint fades along them instead of ending in a ruled tip.

**the panel, two rows fewer.** lightning rides *far squall* (`storm.strength` and `storm.fork` are shares of `squall.strength`); the carried lamp rides *lamps* (`cursorLight.intensity` is a share of `windows.glow`).

## the wide sea loses its ruled bands

from three hundred metres out the sound was ruled in bright and dark bands, one per rank of each swell train. `water.waveHeight=0` took them away. `water.mirror=0` and the swell's albedo shade did not. the term was the swell's tilt on the shading normal, at 3.84× the slope of the geometry it shades. at this camera's grazing rise that swings the reflected ray from the horizon to the dome.

- **the swell tilts at twice its true slope** (`SWELL_TILT`, `SWELL_STEP` in [`swell.ts`](src/scene/landscape/swell.ts)). at exactly the true slope the sound read as glass. at twice it, the swell reads as a long, low lineation. a real sea at that distance shows its swell only faintly, because each pixel averages the ripple riding on it.

**the panel, two rows fewer.** hail rides *rain & hail* (`weather.hail` is a share of `weather.rain`). the seals ride *wildlife* (`haulout.ashore` is a share of `birds.flight`).

## the coast across the water is a mountain range

from the archipelago frame the far coast — a quarter of the picture on both flanks — read as radial brush strokes: the sweep had four rings over the six hundred metres of hinterland, so every colour and normal there was stretched along the bearing between rings 150 m apart, and its rock faces were one flat grey. and over the sea, the cloud shadow tiled at 92 m, so the open water was spotted like a leopard with sixteen shadows across the frame.

- **a denser sweep.** [`landscape/skyline.ts`](src/scene/landscape/skyline.ts) draws 27 rings a bearing, not 15: ten inland (~60 m apart, under the massif's finest octave) and seventeen on the face (~19 m). the massif gains a third, 38 m octave carrying a sixth of the relief — the finest the one-degree mobile sweep holds without streaking. 10k → 19k triangles on the phone, one draw as before.
- **every steep stone is bedded.** [`props/strata.ts`](src/scene/props/strata.ts) is a fragment term inside the stone block of `weatheringFragment`, so it reaches the far range, the island cliffs, the stacks, the crag and every boulder from the albedo alone. beds every `BED` 8.5 m that wander ±6 m over a couple of hundred metres, laminae every `LAMINA` 0.9 m inside them; each parting dark at the foot and lipped at the top, the lip turning the normal to the sky so the beds are lit rather than drawn. each scale fades to the profile's mean (a seventh) by its own pixel width, so a far face keeps its tone. no texture, uniform, varying or program.
- **cloud shadows at the size of clouds.** `atmosphere.cloudScale` 92 → 210 m: a few banks across the `default` frame and one shadow edge at `near`, read by the ground, the sea and the light shafts alike.

**the panel, three rows fewer.** the night bank is a share of the mist (`haar.strength` × `mistAmount / HAAR_MIST`), so *mist · ground, sea smoke, night bank* is one row; the moon's track is a share of the sun's glitter (`moonGlint`), so *glitter · sun and moon* is one row; the fall runs at a share of the beck (`force.flow` 2.9 × `beck.flow`), so *running water · beck and fall* is one row.

**the panel, five rows fewer.** the far shore's lamps are a share of the farmstead's (`shoreLights.glow` 1.05 × `windows.glow`), so *lamps ashore* turns both coasts; the halo is a share of the bow (`haloStrength`, `halo.strength` 0.54 × `rainbow.strength`), so *rainbow & halo* is one row. a kiln's draw, a cart's haul, the windows' occupancy and the carried lamp's reach are the place's physics, and live on as config leaves for `--set` and the url.

## the film, on every tier

the phone tier has no post chain — it loses its context linking one — so the frames most people see went out ungraded: no contrast about mid-grey, no shoulder, no stock, no split tone. the grade lived in the lens pass as a 33³ lookup texture, one of seven recipes, and a lookup needs a pass to sample it in.

the lookup was only ever a closed-form function baked into a cube. [`film.ts`](src/scene/film.ts) is that function again (`FILM_GLSL`, with `film()` beside it for the tests), and it runs in whichever stage the tier has:

- **with a chain**, the lens pass calls it on the composed frame, where the lut fetch was.
- **without one**, it is three's `CustomToneMapping`: every material develops its own fragment, then runs the one tone curve (AgX). no render target, no pass, no extra program — the grade rides in programs the tier links anyway, which is the one place the context-loss budget has room.

**the strength rides in the exposure.** a bare renderer hands every program exactly one global uniform at that stage, `toneMappingExposure`. `packExposure` puts the grade's strength in multiples of four above the exposure (which is always under four), and `look.lens` in multiples of *that*, and the shader takes them apart again, so `look.lens` is live on the phone with no uniform plumbed through eighty materials. the panel turns both from one *camera* row: the grade is `gradeAmount(look)` — `look.intensity` scaled by the lens up to one — so the grade and the glass are one decision.

**the frame has a place on the phone.** the vignette and the grain are functions of where a pixel is, not of its neighbours, so they are the film's and not the lens pass's. every fogged program's vertex stage already runs the aerial chunk; it hands down the clip position in one `vec3` varying (`FRAME_VARYING`), the tone-mapping stage divides it for the pixel's place and reads the frame's aspect off the same varying's screen derivatives — no resolution uniform. the phone gets the cos⁴ falloff (`LENS_VIGNETTE`) and a grain pinned to the pixel grid (`LENS_GRAIN`; the stage has no clock), both on `look.lens`. the grain is a share of the light it lies on (`grainGain`): added to linear light, as it was, it is several times a shaded wall's own, and every dark board printed as black pepper. a program with no fog has no place and takes no vignette. the iris (`atmosphere.ts`) keeps its own value and never reads the renderer's back.

**one curve.** the frame used to be developed twice: a display-space s-curve "stock" (square root, contrast about half, squared back, a teal cast, a lifted black) and then ACES on top. two toes and two shoulders in series crushed every wall in shade to the same charcoal and drained the turf to grey — on the phone `near` frame the chapel's shaded weatherboard printed at 53 of 255 and the falu-red barn at 81/67/66, a red no one would call red. the curve is AgX alone now, on both paths (`renderer.toneMapping` with a chain, `CustomToneMapping` without), and the grade ahead of it is only what a print adds: contrast as a power about mid-grey (`CONTRAST_REACH`, so black stays black and no shade under the pivot is clipped), the chroma AgX takes back (`FILM_SATURATION`), dye density and the split tone. AgX walks a highlight toward white itself, so the film's own shoulder is gone too. the camera is white-balanced to the light, so there is no cast.

**one toe.** the grade's contrast is a power about mid-grey, and it ran on into the blacks under AgX's own toe: shade three stops down printed at 29 of 255 where the curve alone puts it at 40. under `CONTRAST_TOE` (0.09, a stop under the pivot) the grade is a constant gain, so a stop of shade stays a stop. both film paths, phone and desktop.

**a print, not a log image.** AgX lays sixteen stops on the screen with room to spare, and is meant to be printed; a coast at noon spans six or seven. with a weak grade on it the `near` yard ran from 24 to 187 of 255 and the daylight frames averaged a chroma of 0.15 to 0.23, so everything looked photographed through a dirty window. `CONTRAST_REACH` is 0.6 (from 0.24), `FILM_SATURATION` 0.4 (from 0.16), and `DYE_DENSITY` 0.32 (from 0.2) so the deeper colour still prints darker rather than neon. paint under the metered light is over three stops above the card, which a test holds. the corners fall off by a sixth rather than a fifth (`LENS_VIGNETTE` 0.22): with a real black in the frame the old one read as a filter.

**cost.** mobile census unchanged — near 87 / 0.90M, default 139 / 0.95M, 30 programs — plus about forty scalar operations per fragment. desktop near 222 / 4.82M, 63 programs; the lens loses a 3d fetch and the app a 144 kB texture and its bake. what the direct path cannot do is anything that reads a neighbour: defocus, halation, micro-contrast and the vignette stay the lens's.

## the eye in the dark

a moonlit island was a dim daylight one: every frame was developed as if the cones never rested. under a moon, or the blue hour of a polar noon, the rods take the picture, and rods see no colour and see it shifted — their sensitivity peaks at 507 nm, so a falu barn goes to near black, the sea and the spruce keep their light, and the land reads grey-blue (the Purkinje shift). a lamp is bright enough to keep its cones, so a lit window stays warm against a blue yard: that contrast is what a night looks like.

`mesopic` in [`film.ts`](src/scene/film.ts) is the first thing the film does, on both paths: the rod luminance (`ROD_WEIGHTS`, V′(λ) over the rec. 709 primaries) through the eye's blue (`BLUE_SHIFT`, luminance-normalised), mixed in by `rodShare` — up to `MESOPIC_REACH` of the pixel, times how far the day has fallen (`nightAmount`, off `daylight.day`), spared over `ROD_LUMA`..`CONE_LUMA` of scene luminance. it scales with the grade, so a raw sensor (`look.lens` 0) has no eye. no knob: the night is the sun's height.

- **one uniform, four fields.** the direct path's `toneMappingExposure` was already exposure + grade + lens; it is a mixed radix now (`RADIX`) with the night on top, the exposure span the 3 the calibrated iris uses and the grade in 40 steps, under 2¹⁵. the lens pass takes a `uNight` uniform (`post.ts` reads the sun's height off the config).
- **the air sees it too.** three mixes the fog in *after* the tone-mapping stage, so on the direct path the haze never passed through the film: `atmosphere.ts` sees the fog colour through `mesopic` once a frame. a chain grades the fog with the surface in the lens.
- **light sources keep their cones.** an additive glow is tone-mapped one layer at a time, and each layer alone is dim enough for the rods — the chapel's windows went grey on the first try. `lightSource(material)` gives an emitter the `SCAPE_LIGHT` define and the eye skips it (the window lamps, the beacon).

## the dye of the film

a screen makes a colour vivid by adding light; film makes it by laying down dye, and more dye is less light. `dyeDensity` takes up to 20% of a fully saturated colour's light (`DYE_DENSITY`) and none of a grey's, on every tier — a moss green rather than a neon one. a highlight past paper white runs off toward white in the tone curve itself (AgX), so the film has no shoulder of its own.

## the sky in the puddles

wet ground was two multiplies: the albedo down, the roughness down. [`props/puddle.ts`](src/scene/props/puddle.ts) gives the shared ground material the water that stands, and the sky in it is the one every standard program already mirrors (`SKY_MIRROR`, see *a sky in every surface*):

- **one mirror, not two.** the puddles used to add a sky sheen of their own at eight times the fresnel (`SKY_SHEEN`), written before the programs had a sky to reflect. on top of the mirror it doubled the sky, and with every field smoothed to a 0.12 film a rained-on island read, from the default zoom and against the light, as an island under snow. the sheen, its two uniforms and the material's own daylight sample are gone.
- **the water that stands.** where the ground is level (`PUDDLE_LEVEL`, world normal y 0.85..0.95) and low, the film becomes water. the hollows are the wear map, read once more at `PUDDLE_TILE` (six times finer, a few metres a patch), with a 0.3 share of the broad wear and the grain ragging the shoreline. the water line `puddleLevel(wet)` rises through them with the front's own wetness, so no knob is added: about a tenth of level ground stands in water in the authored shower and under a quarter when soaked. the bed goes dark, the normal goes back to the geometry's and the roughness to a mirror
- **only on the ground.** the props draw with the ground's material, and the first cut filled flat stone tops, roof ridges and fence rails before the yard. the bare terrain's height is already on the gpu, in the sky map's blue channel, so a fragment more than 0.18..0.4 m above it (`PUDDLE_BED`) holds none.

## rain on the walls, and a film only where there is no leaf

[`props/runoff.ts`](src/scene/props/runoff.ts) is the wet film, in the kit, for every ground-material surface — terrain and every prop:

- **the walls take the weather.** the film used to be weighted by the snow's `lie` alone, so in a shower every wall, boulder flank, post and gable stood bone dry beside a soaked yard. an upright face now takes the film too (`wallWet`): all of it on the face turned into the wind (the drift compass, `vScapeFace.z`), `LEE_DAMP` 0.35 of it in the lee, and laid in **runs** — streaks `RUN_WIDTH` 0.22 m apart along the face's own horizontal (the world normal turned a quarter, so a wall on any bearing streaks across itself), a hash per run deciding which carry water (`RUN_SHARE`), each with a drip line every `RUN_FALL` 2.4 m of height and wetter toward its foot. no texture, no uniform, no varying: one sine, one hash and a fract on numbers the fragment holds.
- **leaves bead, bare things film.** grass, moss and heather hold rain as beads on the blade: they go dark and stay matt (`WET_LEAF_ROUGHNESS` 0.8). soil, sand, stone, timber and slate take the film (`WET_ROUGHNESS` 0.28). on the terrain the plant share is its rough-ground vertex alpha (what the hummocks stand in); on a prop, how green the albedo is (`leafShare`). a shower now darkens the fields and puts the sky in the paths, the strand and the stone.
- **wet is deeper, not dimmer** (`wetAlbedo`). the film was a flat ×0.52 on every albedo, and the sward and the gravel each took a second private darkening on top, so a shower turned the lights down. now two physical steps, per channel: the grey a dry rough surface scatters off its first facets (`SURFACE_SCATTER` 0.04 linear, achromatic, so it is what desaturates a dry colour) goes under the film, leaving the body colour (never below `BODY_FLOOR` of it); and a porous surface — soil, sand, stone, timber — traps what its grain sends back under the water's underside by total internal reflection (Lekner & Dorf: `A (1 - r) / (1 - r A)`, `FILM_TRAP` 0.45 at n = 1.33), which takes a larger share from a dark channel than a bright one. a blade only loses its sheen. so wet turf is a deeper green, wet earth a deeper brown, and a limewashed wall keeps most of its white.
- **sleet wets the ground it melts on.** the weather took the film off by the sleet share, so the opening midwinter yard stood bone dry under a falling shower; where snow lies the season paints it over the film anyway. and a shower films the ground in minutes and dries in hours (`soakAmount`, `1 - (1 - fall)^4` in `weather.ts`), so `weather.wet` (now 1) is how far the film covers, not how dark it is.

the full ground program (desktop, ultra) gets puddles: one more wear fetch and one sky-map fetch. the one-tap program (mobile, minimal) gets the film and the walls and stands no water, so a phone shows a graceful absence rather than a different look. `puddle.test.ts` measures the cover over the real wear and grain bytes: none dry, monotonic in the wet, 3..16 % at 0.62 and under a quarter of the ground at the authored 1.

**six knobs fewer.** the rainbow's and the halo's band width, saturation and reach were sliders, and none is a decision about the place: the band widths and spectra are the optics of a drop and a crystal (`BOW_WIDTH`, `BOW_SATURATION` in `rainbow.ts`, `HALO_WIDTH`, `HALO_SATURATION` in `halo.ts`), and the two were always meant to hang at one distance, `SKY_OPTIC_REACH`. the sky panel keeps strength, the outer bow, the mock suns, the pillar and the lead.

## the meter and the front's light

exposure was a constant 0.98, then an iris on the clock alone (0.92 by day, 1.16 by night) — so a noon under a rain front, a winter noon with the sun nine degrees up and a clear midsummer noon printed at the same stop, and since nothing dimmed the sun under the front either, a squall fell through hard sunlight. [`exposure.ts`](src/scene/exposure.ts) is two physical facts now:

- **the front veils the key.** `frontVeil(weather.fall)` takes up to `FRONT_VEIL` (0.8) of the key's intensity — full once the fall reaches `FRONT_SHUT` — and `FRONT_SCATTER` hands a share of it to the hemisphere. `overcast` takes the dome, the haze, the hemisphere and the key toward their own grey by the same veil, brightness kept, so the sky the sea mirrors is the cloud's too. the floor's bounce (`ground-bounce.ts`) is fed the veiled key. a squall is soft light under a grey sky, not streaks over a sunny frame.
- **the camera meters what falls on the focus.** `incidentLight` is an incident meter: the key on a level card through the veil and the deck's mean shade (`deckMeanShade`), plus the sky, as the rig casts them. `meteredExposure` corrects `METER_GAIN` (0.75) of the ratio to `METER_REF` — the clear midsummer noon — between the noon stop and a ceiling (`OPEN_STOPS` 1.9 over noon from civil twilight up, `OPEN_DAY`; `NIGHT_STOPS` an eighth in the dark), so a polar noon opens until its snow prints as snow and a night only as far as an adapted eye.
- **then it reads the ground it is pointed at.** an incident reading prints every surface at its true reflectance; a camera averages the frame and places it at the card, and so does the adapted eye. `groundKey` opens the iris by `CARD_GREY` over the floor's albedo (`groundAlbedo` in [`ground-bounce.ts`](src/scene/ground-bounce.ts): the turf with the snow lying on it), and never closes it for a bright ground — snow stays white, the stop a photographer dials in by hand. phone `near` median 68 → 82; the winter and night frames are untouched (snow, and the night ceiling). in a close frame (`landShare`, all ground under 40 m of view and none past 260) it also counts what a real yard keeps: `GROUND_RETURN` 0.45, the `dry` frame's mean reflectance inverted through the film (0.059) over the turf's flat albedo (0.132) — grain, hollows, shade and walls —. phone `near` median 58 → 79, `dry` 55 → 71.
- **the meter is calibrated to a grey card.** a lambertian card of reflectance ρ under an irradiance E returns ρE/π (three's diffuse is `albedo / π`), so the stop that prints the `CARD_GREY` 18 % card as linear 0.18 — where AgX puts its middle — is π/E whatever ρ is: `EXPOSURE_NOON = π / METER_REF` ≈ 1.43. it was a picked 0.92, two thirds of a stop under, "to keep the snow" — which is the film's shoulder's job, not an iris held shut on everything else; the phone `near` yard printed at a median of 56 of 255. the direct film's packed exposure spans 10 (`EXPOSURE_SPAN` in `film.ts`, the grade in 40 steps) so the widest stop over snow fits; an exposure at the span would carry into the grade and print black, so `PACK_MARGIN` keeps it off.

**everything with a body is developed.** three adds tone mapping and the srgb encoding to its own materials and not to a `ShaderMaterial`, so on the phone, which has no chain, chimney smoke, gulls, rain, the squall and hail wrote linear light straight to the screen: smoke was a black blot. they end on `MATTER_FRAGMENT` ([`film.ts`](src/scene/film.ts)) now — the colour of the light on them times the share a scatterer returns (`MATTER_SHARE`), then the film. a test holds every raw shader that is not additive to it. the additive glows stay outside, being light laid over a developed frame.

`atmosphere.ts` eases `toneMappingExposure` toward the reading at 1.4 e-folds a second — an iris, not a cut. a scrub of the clock (a jump of more than 0.02 of a day in one frame) is metered at once, so a capture at `--time 0.95` is the night's exposure and not a drift toward it. it lives on the renderer, not in the lens, so **every tier has it**, mobile with no chain included, and it costs no draw, program or uniform.

**one knob fewer:** `look.godRays` is retired. the sun's shafts are the same scattered light as the bloom and the streak, so they ride the camera row's glare (`glareAmount`, `GLARE_RAYS` in `post.ts`); at 0 the pass is not built.

## the lens, in one pass

the end of the optical chain used to be seven full-screen passes on desktop — two separable tilt-shift pairs, a grade, a lut and a grain pass — each one a read and a write of a half-float frame, and between them a picture that looked rendered: a gaussian smudge where a lens draws a disc, a smoothstep ring where glass falls off by cos⁴, and edges as clean in the corners as in the middle. [`lens.ts`](src/scene/lens.ts) is one pass that does what one piece of glass and one piece of film do:

- **no defocus** — there was a Vogel disc off a focal plane read from the depth, and it is gone (see *a photograph, not a model* below).
- **lateral chromatic aberration** — red and blue a fraction of a pixel either side of green, growing with the square of the distance from the centre, added as the difference it makes rather than re-sampling the frame per channel.
- **natural vignetting** — the cos⁴ law of a lens whose half-diagonal sees about 40°.
- **contrast-adaptive sharpening** — the four-tap cross over the whole frame, weighted by the cross's headroom (`sharpenHeadroom`, the shape of AMD's CAS) so flat turf and haze crisp up and a roof against the sky does not ring into a pale halo; clarity is the same cross five pixels out at `CLARITY_RATIO` 0.5 of it.
- **halation** — the film's red ring round whatever is brighter than paper white ([`halationSource`](src/scene/lens.ts)): eight turned taps at 16 px on the highlight excess, tinted `HALATION_TINT`, so sun glints, lit windows and the sun's disc glow warm at their edges and the rest of the frame is untouched. desktop and ultra only. it rides `look.lens`, as does the grain: **`look.grain` is retired** and the panel's film-grain row with it. the grain's clock is the wind's, so `wind.speed=0` holds it for stills.
- **veiling glare** — the light the glass scatters over the whole image, `VEILING_GLARE` (3.5 %, ISO 9358's range for a good lens) of the frame's mean: the lens measures the mean on a fixed 4×4 grid of taps (every fragment reads the same sixteen texels, so the cache serves them), the direct film takes the grey card the meter prints the frame at, opaque programs only (an additive layer would add the floor once per layer). it is why a photograph's shade is never a render's black.
- **the grade and the grain** — contrast as a power about mid-grey, saturation, dye, then the split tone, ahead of the one AgX curve — one function, [`film.ts`](src/scene/film.ts) — (shade a touch cool, light a touch warm, mid-tones untouched, luminance-preserving, at the stock's `FILM_GRADE` so it adds no knob). the grade reads the *print*: it runs through the iris (`scapeFilm`'s `exposure`), so its pivot and the split tone's bands sit on the metered grey card rather than half a stop above it, then grain that is strongest in the mid-tones, where film shows it.

**one knob, one uniform.** `look.lens` reaches the pass as `uLens` and every strength of the glass is a constant share of it in the shader; it was seven uniforms, seven fields and seven products of the same number. it drives the fringe, the vignette, the sharpen, the halation, the grain, the grade (`gradeAmount`, `FILM_GRADE` at a full camera) and the glare (`glareAmount`: the veil, bloom, streak and the deck's rays) together — `look.intensity` and `look.glare`, two config leaves that only ever multiplied this row, are retired, because they are one optical decision — how much glass is in the picture — and four sliders for it let a reader dial a lens no one ever made. at 0 the scape is a pinhole on a raw sensor; at 1 the default camera; at 2 a cheap wide-angle. `look.tiltShift` and `look.vignette` are gone.

**cost.** mobile and minimal have no post chain and are untouched. on desktop the chain is six passes shorter, and with the defocus gone it has no focal pass and no depth read for the lens: a fixed fourteen fetches a pixel (eighteen with halation).

### a photograph, not a model

the lens made the scape look like a miniature for the reason a tilt-shift photograph of a real town does: a depth of field far too shallow for what it frames. six runs narrowed it — a disc that closed with the frame (`apertureReach`), a focal plane read off the depth (`focal.ts`), three pixels at a twelve-metre frame instead of five — and every one still found sheep and wall stones going soft along the bottom of the desktop `near` frame. a camera that frames twelve metres of yard from where this one stands has a hyperfocal distance shorter than its subject: the right amount of defocus is none.

- **the disc, the focal pass and the focus band are deleted** — `focal.ts`, `apertureReach`, `vogelDisc`, `LENS_BLUR`, the pointer's `pointerScreenY` and the post chain's focus easing. `quality.lensTaps` is `quality.halation`, a switch for the one tapped ring left.
- **the sharpen runs everywhere** and adapts to the cross's contrast instead of fading out of a focused band.
- **one fewer knob.** `look.glare` replaced `look.bloom` and `look.anamorphic` earlier; now it *is* the camera row (`glareAmount` in [`film.ts`](src/scene/film.ts)): the leaf is retired.

### depth in the grey

the grade's contrast is `CONTRAST_REACH` over the grade's strength rather than a constant, and the frame gets clarity — the micro-contrast cross again at five pixels (`CLARITY_RATIO` of it) — so a haze-flattened frame keeps mid-scale relief. both live in the one lens pass; no knob was added.

## the dark at the foot of things

props stood on the ground without touching it. the first answer was screen-space: the focal pass wrote a second channel, ten golden-angle depth taps within 0.7 m of each pixel, and the lens multiplied it in. **it is gone.** at the archipelago frame 0.7 m is a tenth of a pixel, every tap read its own pixel, and the rise it measured was the depth buffer's quantisation step, so the desktop `default` frame was ruled in horizontal bands wherever the quantised depth ticked over. at the yard frame it was an undenoised per-pixel spiral: a screen door over the whole picture and a pale rim round every stone. contact shade now lives in the materials, on every tier ([`contact.ts`](src/scene/contact.ts), *every thing meets the ground*), and the focal pass is the defocus alone: one depth fetch a half-resolution pixel instead of eleven.

## the tile that was still there

the weather bank stopped the *cover* repeating, and the section above took that as the sky no longer repeating. it was not true, and the default frame said so to anyone who looked: under the bank, every comma it let through was still the same 92 m tile on the same perfect lattice. the ground carried sixteen rows of identical prints, and the sea carried a regular grid of pale "3"-shaped figures, about forty across the frame. that grid turned out to be the **sun shafts**: every sheet in the stack reads the cloud map once, so every sheet stamped the tile's holes onto the sea in rows. finding it took eight captures, each with one family switched off (`--set atmosphere.mistAmount=0`, `atmosphere.cloudShadow=0`, `water.whitecap=0`, `water.waveHeight=0`, `terrain.detailGrain=0`, then `--skip rain`, `--skip shafts,squall,clouds`, `--skip shafts`). it is written down because the next lattice will be found the same way.

[`textures/untile.ts`](src/scene/textures/untile.ts) is the fix, and it is one GLSL function. `scapeUntiled(map, uv)` reads the map where it always did, and once more on a second lattice **turned 23.5° and scaled 0.73**, starting from a shifted origin. the sum of two periodic fields repeats only where both lattices come back together. the turn and the ratio were picked by search to keep that from happening inside a frame: `nearestRepeat(8)` is 0.127 of a tile, and across the sixteen cloud tiles the world holds it never drops below a sixteenth. `untile.test.ts` states this as a fact about the lattices, with the identity as its control.

**summed around the mean and divided by √2, not averaged.** averaging two independent noises keeps the mean and loses about a third of the spread. that would quietly thin every cloud the shadow cuts, because the cut would be crossed less often. this is the cheap half of Heitz & Neyret's histogram-preserving blend, and for a roughly gaussian field it is the half that matters, so coverage did not move.

**four places read through it:**
- the cloud shadow's detail, in all four ground programs
- the shafts, which have to stand in the same holes the ground is lit through, so they cannot keep a single read once the shadow drops it
- the sea's albedo sheen, in both lake programs
- the two ripple-normal reads in the full lake

the chunk is guarded with `#ifndef SCAPE_UNTILED` because the lake compiles both the cloud shadow's chunk and its own.

**what it did not touch, on purpose:** the cloud deck bakes the cut into its alpha, so there is no field left up there to sum around a mean. the whitecaps are a cut on `water.wave` with a measured percentile table and a test that holds them to one read on the phone's budget. both are follow-ups, not oversights.

## the pattern the frame can resolve

the camouflage over the default frame — every island and the whole far shore printed with the same brown blotches — was not the ground grain and not the wear map. setting both to zero left it exactly where it was; setting `atmosphere.cloudShadow` to zero took it away. it was the 92 m cloud tile, repeated fifteen times across a 1400 m frame and cut hard at its edges. close in, that tile is a cloud passing over the farm. at the archipelago frame it is a print.

[`frame.ts`](src/scene/frame.ts) reads how many repeats of a tile the frame is wide, off the projection (`2 / projection[0][0]` metres for an orthographic frame, whatever the zoom), and every world-space reader lets its tile go between two counts:

| reader | tile | kept to | gone past |
|---|---|---|---|
| ground grain, its relief march and normal fetch | 7.5 m | 300 m frame | 900 m |
| wear | 53 m | 270 m | 750 m |
| cloud shadow detail | 92 m | 550 m | 1470 m |
| the sea's swell faces (shade and normal) | 70 m crest | 700 m | 1540 m |

a tile goes to its **mean**, not to nothing: the grain's dirt term keeps its average darkening, and the cloud field past the band is the weather bank with the deck's own billows heaped on it (`scapeCloudHeap`), so a wide frame keeps the share of shade a close one has, in the shapes of the clouds over it. the count is the same for every fragment, so the branches are uniform and the wide frame skips the relief march, the normal fetch, the wear fetch and both cloud-detail fetches outright.

the swell was the same fault on the water: three plain sines thirty crests across the archipelago frame ruled the whole sea in diagonal stripes. past the band its shade and normal go flat (`SWELL_REPEATS` in [`swell.ts`](src/scene/landscape/swell.ts)) and the three wave reads are skipped; the vertex swell stays, sub-pixel there. the falling weather has the same rule on another axis: rain streaks and hail stones are screen-sized marks, right in the farmyard and a column of white confetti over open sea, so `fallMarks` in [`squall.ts`](src/scene/squall.ts) fades them out on exactly the curve the squall on the water fades in, and past it both layers are hidden.

with the print gone the far shore showed what it was underneath: one tan blend from `seaRock` to `scree`. [`skyline.ts`](src/scene/landscape/skyline.ts) now paints it as a northern coast — wet rock at the water, `palette.farForest` over the lower slopes and the vales, heath in the clearings, and scree only above a treeline at 62–100 % of `farShore.rise`. the stands now come from world-space noise and the rock from the slope the normals give, so neither draws spokes (see *a range, not a cutout*).

**the hinterland forgets its bearing.** the strokes outlived the extra rings because they were never the sampling: past the ridge the ground was the bearing's crest times a share, so every summit and col of the skyline was extruded a kilometre inland as a radial ridge or trough, and the gullies — ridged noise *along the bearing* — ran unbroken from the strand to the vale. now the crest hands over to a plateau read from world-space noise (`plateauAt`, 42–74 % of `farShore.rise`, a 460 m field) across the vale; gullies are cut only where a 150 m catchment field says water gathers, and only on the face; the massif's 38 m octave fades to its mean inland, where the rings are ~60 m apart and it aliased; the stands' finest octave is 120 m, not 31; and the spurs of the fells are bare rock (`reliefAt` with no drainage), so the outcrop pattern reads at a kilometre. one draw, the same triangles, built once.

## every texture, in one list

[`textures/catalogue.ts`](src/scene/textures/catalogue.ts) is the roster. it exists because maps were being built wherever they happened to be needed — a seamless noise in `material.ts`, two more in `water.ts`, a baked field in each of `clouds` and `aurora` — with the size, frequency and wrap mode written out again each time, and no way to answer *what does this scape sample, and how much of it is there* short of grepping for `Texture`.

**tiling maps are built here and shared**, so a second consumer costs a lookup rather than another upload, and the whole set is disposed as a unit by whoever built the catalogue. **maps baked from the survey stay where their data is** — a bathymetry mask belongs next to the height field it samples — but they are registered here with the module that owns them, so the list is the whole answer either way.

the rule is that a texture anywhere in `src/scene` has an entry. `catalogue.test.ts` is what makes that keepable rather than aspirational: it walks the scene source for texture constructors and fails on a module the roster has never heard of.

**`ground.normal` is the one map derived from another.** [`textures/normals.ts`](src/scene/textures/normals.ts) is pure — bytes in, bytes out, no `three` and no DOM — and the `DataTexture` around its result is built here, which is what keeps the roster's rule intact without exempting anything. it is also the only entry that carries two things at once: `rgb` is the grit's tangent normal and `a` is the height that normal was taken from, because the parallax march needs a height and a map already bound is a cheaper place to keep one than a second fetch. the grain field it comes from is generated twice with the same seed and thrown away once — two calls agree byte for byte, which is what lets the normal builder take its source without reaching into the catalogue's own cache.

## the ground, and everything upright on it

the terrain's grain has always been one texture read six ways, weighted by `scapeFlat` — how horizontal the face is — because a world-space projection smears streaks down anything vertical. two things were wrong with that.

**the broad octave was the fine one read slowly.** a single field sampled at two frequencies is self-similar by construction, so the metre-wide patches landed exactly where the centimetre-wide grit was already darkest and the two reinforced into a lumpy weave instead of reading as two different histories. `ground.wear` is now its own noise — few octaves, because wear is smooth — and it also *dulls* the roughness where it is damp, which is most of what tells wet ground from dry at this distance. the albedo barely moves.

**and the `1 - flat` case had never been written.** every wall, gable, hull, jetty timber and granite face in the scape had no surface at all: flat-shaded colour, and nothing at the scale of a plank or a grain of stone. two materials carry the whole place, so "the props have no texture" was really "the injection only ever handled the ground". `prop.bark` is the other half, with the projection turned on its side to match — the horizontal coordinate wraps several times around a stem or along a wall while the vertical one crawls, which is what makes the read run *along* a board rather than across it. one fetch, weighted to nothing on ground the soil terms already own, so the two never argue over the same fragment. it was its own knob, `terrain.propGrain`, until the run below folded it into `terrain.detailGrain`.

**and then it smeared the faces the eye sees.** the upright read was one diagonal plane, `(x + z, height)`, constant along any face turned to `(1, 1)` — at the camera's 45° yaw, every wall, bank and crag face turned *to the eye* was drawn as vertical streaks of one texel column. [`props/upright.ts`](src/scene/props/upright.ts) reads the world's zy and xy planes, weighted by the normal's horizontal parts to the fourth (biplanar), and the lichen and moss take the dominant plane's run. [`props/cut.ts`](src/scene/props/cut.ts) closes the other half: the terrain's colour is painted by what the ground is, not by its slope at the metre, so every face past 70° wore the turf above it as a green curtain. past `CUT_GATE` the terrain leans to a weathered gneiss grey (keeping some of its own lightness) *before* the weathering block — so the strata, joints, lichen rosettes and lee moss reach every cut face, stack and bank with no new term.

**the normal it perturbed by was the inverse of the surface it came from.** the grain reached the lighting as a finite difference — `vec3(grainX - grain, 0.0, grainZ - grain)` — and the normal of a height field is `(-dh/dx, 1, -dh/dz)`. both signs wrong, so every grain of soil in the scape was lit as a pit. it is a baked map now: [`textures/normals.ts`](src/scene/textures/normals.ts) takes the gradient once, at full texel resolution rather than across a seven-texel stride, with the sign the physics has, and the shader reads **one texel where it read six**. `normals.test.ts` measures both formulas over the real grain field and holds them within a fifth of each other, so what changed is the sign and the cost and not the amount of relief.

the macro octave keeps its albedo and its roughness and deliberately loses its normal. a metre-wide patch of wear is *damp* ground, not raised ground — there is nothing there to catch the light on, and the two fetches it took to say so were two fetches spent agreeing with a flat surface.

## stone, worn rather than cut

every stone in the scape was a deformed icosahedron with one normal and one colour per face: erratics, field stones, cobbles, cairns, every dyke course, the weir, the mole, the howe, the shieling walls. it shaded as cut gems, and at the farmyard zoom the near frame read as a low-poly diorama however good the light on it was. a real erratic was rolled under a mile of ice, and a dyke stone was handled by every generation that rebuilt the wall. their edges are gone.

**[`props/soften.ts`](src/scene/props/soften.ts) shades the edges round without adding a triangle.** at every point it splits the corners into smoothing groups. two faces share a group when a chain of faces links them with every step turning by less than a crease. each group gets one area-weighted normal *and* one averaged facet colour, so the light rolls over the stone and its colour grades across it rather than jumping from facet to facet. a crease line through a point splits it in two, so a real joint keeps its edge. `STONE_CREASE` is 50°, just above the 42° a regular icosahedron turns at each edge. the talus block alone uses 24°, because it split off a face last winter and has not been rolled since.

**`stonePart(rock, place)` in [`props/stone.ts`](src/scene/props/stone.ts) is the one way a stone gets into the scape.** it is `soften(part(chisel(rock), place))`, and it takes the rock already built on purpose. the first version took the rock's *options* and built it inside, which drew the placement's rng before the rock's and moved every cobble in the archipelago. the census caught it (a cobble family that should have been size-culled at the `far` pose was drawn), and `soften.test.ts` now pins the rng order.

**and the upright grain got relief.** the bark grain that tints every wall and stone face is broad and stretched, too smooth to light. so the six-tap path reads the soil's normal map once more on upright faces, along the face and four times coarser than the soil (`PIT_TILE`), and lays its tangent on the face's own horizontal and vertical. that gives a board's figure and the pitting on a granite face. it is let go with the soil grain (`scapeGrainKeep`), so the archipelago frame neither fetches it nor shimmers with it. the phone path keeps its single fetch and gets the round stones without the pitting.

**and no two of them are alike.** a scattered family is one geometry drawn hundreds of times, and an instance matrix varies only where, which way and how big — the pack ice was one fractured floe rotated 420 times. [`props/loose.ts`](src/scene/props/loose.ts) is the third shared material, `materials.loose` (the ground's program plus a vertex term): each instance's distance from its axis is scaled by the second and third harmonics of its bearing (`LOOSE_OVAL` 0.17, `LOOSE_LOBE` 0.08) and its height on its own (`LOOSE_SQUAT` 0.2), the normal carried through the same scale. the roll is a PCG hash of the bits of the **instance colour** — fixed at build and copied into every scatter tile — not of the index (a tile's index is not the world mesh's, so the outline would pop at `lod.wide`) nor of the place (a floe works with the wind, so it would melt). the families are `LOOSE` in `dressing-helpers.ts` (erratic, talus, fieldStone, cobble) and the pack ice, which now writes a per-floe white with a trace of old blue. one program more, compiled only where a loose family is drawn; the shadow-map depth pass draws the unwarped instance, under the map's softness.

**and the stones were cut along their joints.** softened, a deformed icosahedron is a smooth blob: every boulder read as a pebble scaled up. [`props/chisel.ts`](src/scene/props/chisel.ts) runs on every rock before `part()`. two **joint planes** per stone — a hashed bearing, one leaning on a side and one shearing a top corner, at 58–80% of the radius — flatten what lies beyond them into faces that meet the body past `STONE_CREASE`, so `soften` keeps them as edges. stones of a metre or more (`CHISEL_SUBDIVIDE`: the erratics) are subdivided once and **pitted**: two octaves of value noise cut *inward* along the radius, never out, so no stone grows past the hull its prop placed (the sea arch's clear opening is the test that caught the first, outward version). a fresh talus block (`worn` false) keeps its facets and gets only the joints. keyed on position alone — no rng is drawn, so nothing in the archipelago moves; corners shared by two triangles agree to the bit, so the shell stays watertight. cost: the erratic goes 140 → 380 triangles, +33k across its 136 instances on every tier; field stones (461 instances) are under the threshold, because subdividing them tripled the phone's triangle count.

**one knob fewer.** `terrain.propGrain` (0.82) is gone: `terrain.detailGrain` drives both halves at the ratio they were authored at (`PROP_GRAIN_GAIN`, 2.4). nobody wanted grit on the ground without grain on the walls standing in it. the panel's *soil grain & relief* and *timber & stone grain* become *surface grain & relief*.

## the ground stands up

a normal map lies about a surface it cannot move. at the zoom this camera reaches, that shows: a cart rut is a painted stripe you can see straight through, and grit sits on the ground like printing.

the third thing the same map can do is **occlude**. the baked normal carries the height it came from in its alpha, so the ray from a fragment to the eye can be walked down through that height until it first goes under the surface — and wherever it does is the texel that should have been there. the near wall of a rut hides its floor, grit occludes the grit behind it, and the whole read shifts as the camera orbits instead of sliding about like a decal. no vertex, no draw call, no second texture.

**how deep it goes is `terrain.detailGrain`, and there is deliberately no other knob for it.** the relief and the grain are the same field, and a scape with two numbers for it could describe deep grit with no contrast on it — which is not a surface, it is a bug with a slider. 0 is flat, unlit paper, and it is the switch.

**how *finely* it goes is `quality.reliefSteps`,** a count and not a strength: each step is one more tap of a map already bound. `desktop` walks six and `ultra` twelve; both phone tiers walk none: the one-tap path spends its single soil read on the grain and the relief normal that lights it (`SOIL_FRAGMENT`), so a phone gets lit grit that stays put rather than a two-step approximation of deep soil. the horizontal step is clamped at about fourteen degrees of incidence, under the camera's own shallowest tilt: at grazing angles the offset goes to infinity and the march walks off across the island.

**and between the grit and the mesh, the ground has a shape.** the mesh is a vertex every 0.7–2.3 m with smoothed normals, and the grit is centimetres. rough grazing is neither: it is tussocks and frost hummocks about a metre across and a hand high, and in the `near` frame a field with nothing at that scale read as felt. [`props/hummock.ts`](src/scene/props/hummock.ts) builds that form in the terrain's own fragment, from where it stands. it uses two octaves of value noise with analytic derivatives (`HUMMOCK_SPAN` 1.4 m, `HUMMOCK_HEIGHT` 0.12 m, the second octave rotated and 2.17× finer), squashed so crowns are round and hollows sharp. the slope turns the normal (`HUMMOCK_RELIEF`). the height paints: a crown is lighter and rougher by up to `HUMMOCK_CROWN`, a hollow darker by up to `HUMMOCK_HOLLOW`. the dark side is the strong one, because under this coast's usual overcast the normal barely shows and what reads is the cavity. in a shower the hollows hold the water first (`HUMMOCK_POOL`, on `uWetAmount`). the crowns are the last thing the snow covers and the first a thaw bares (`scapeCrown`, read by `snowpack.ts`), so a thin cover shows the tussock tops a metre apart and a full one buries them. sandy albedos (beach and track) take a fifth of it, because a path is trodden flat. it rides `terrain.detailGrain` and lets go between 22 and 70 repeats across the frame (`HUMMOCK_REPEATS`), so the archipelago frame skips it on a uniform branch. **only the terrain takes it.** the ground material also draws every prop, and a roof with hummocks in it is wrong. so `markRoughGround` in `terrain.ts` gives the terrain's vertex colour an alpha, which is a program parameter in three (`USE_COLOR_ALPHA`): the terrain compiles its own variant of the ground program, and the alpha is the rough-ground share. cost: one program on every tier (mobile 30 → 31), about 60 scalar operations and eight hashes per terrain fragment in the close frames, no texture, no draw, no triangle.

**and bare earth has stones in it.** a farmyard or a cart road on a glaciated coast is soil with stones lying proud of it, and the `near` frame's yard read as tan felt. [`props/gravel.ts`](src/scene/props/gravel.ts) lays them in the same terrain variant, after the hummocks. two lattices, pebbles (`PEBBLE_CELL` 0.2 m) and cobbles (`COBBLE_CELL` 0.8 m, rotated 30°), each cell holding at most one stone that never leaves its cell (radius at most a quarter of the cell; `gravel.test.ts` proves it), so a fragment reads only its own cell's three hashes: no voronoi search, which is what lets the phone have it. each stone is an elongated, turned ellipsoid cap whose slope turns the normal (`STONE_RISE`), takes a grey of its own (`STONE_ALBEDO`, never the soil's lightness, which hid every stone in the yard) leaning warm or cool by its hash, darkens the soil at its foot (`STONE_FOOT`), and in a shower smooths (its colour is the film's, `wetAlbedo`). keyed on the albedo (`scapeBare`, shared with the tread below, saturating by 0.4): warm, unvegetated and not pale, so the track, the yard, trodden ground, peat, mud and the shore take it and turf, snow, scree and blown sand do not. density wanders by one octave of the hummock noise, so there are stony and clean patches. it rides `terrain.detailGrain` and lets go between 70 and 170 pebble cells across the frame (`GRAVEL_REPEATS`). cost: no program, texture, draw or triangle; the mobile tour census is unchanged.

**and bare earth is trodden.** with the stones alone the yard still printed as one beige: nothing at the half-metre a hoof, a boot or a puddle makes. [`props/tread.ts`](src/scene/props/tread.ts) runs first inside the same bare-ground block. *damp hollows*: two octaves of the hummock noise at 2.4 m and a third of it (`DAMP_CELL`) are the ground's micro-relief, and the low half is darker and smoother (`DAMP_DARK`), darker still in a shower (`DAMP_WET`) — dry crust and dark mud. *pits*: the gravel's own one-cell lattice (`scapeStone`) turned over at `TREAD_CELL` 0.42 m, the slope inverted so a print's walls are lit the other way from a stone's, denser in the damp, a paler rim and a cavity floor, and in a shower water stands in the deepest — levelled, dark and glossy. each scale lets go with the frame (`TREAD_REPEATS`, `DAMP_REPEATS`). cost: no program, texture, uniform, draw or triangle.

**and what stands keeps a margin.** hooves and wheels keep a yard bare, and they cannot reach the foot of a fence, the angle of a wall, the lee of a boulder or the eaves of a byre — so in a real croft a strip of rank grass runs along every one of them, and in the `near` yard every post stood straight out of bare earth. [`props/margin.ts`](src/scene/props/margin.ts) asks the contact shade's slots (`contact.ts`, already binned round the frame: fences and dykes as capsules, stones as spheres, buildings as blocks) one more question — `scapeNearest`, the level distance to the nearest footprint — and within `MARGIN_WIDTH` (0.75 m, ragged by two octaves of the hummock noise) tints bare soil a rank green at its own lightness (`MARGIN_GRASS`), so the sward after it combs blades into the strip and the gravel after it finds less bare ground, and darkens and greens turf (`MARGIN_RANK`). nothing grows in the swash (`MARGIN_SHORE`), the season's snow lies over it, and it lets go with the frame (`MARGIN_REPEATS`). the sky bake's 1.5 m texels were tried first and found nothing: a fence is thinner than a texel. cost: no program, texture, uniform, draw or triangle — one walk of the cell's slots on the ground program in close frames.

**and what grows is stalks.** the grass, the marram, the cordgrass, the reeds and the corn were five copies of one loop, a blade a closed 28-triangle box and the corn a row of cones 15 cm thick. [`props/tussock.ts`](src/scene/props/tussock.ts) is the one helper: a `TussockSpec` says how many stalks, how tall, how far they lean and what head they carry, and a stalk is a three-sided taper of 15 triangles that leaves its root upright and goes over with the square of its height, a cantilever under its own load. a new plant of the kind is a spec, not a loop.

**and a crown is sprays, not a solid.** a spruce was four paper cones, a birch four balls, a juniper five — the least real things left in the close frames. [`props/spray.ts`](src/scene/props/spray.ts) is the one leafy shape: a folded kite of four triangles that carries its own coordinates in `uv` (past the 0..1 a solid part uses, so no other prop needs a flag), and `SPRAY_FRAGMENT` in the foliage program cuts it into a bough of needles, a fan of them or a twig of leaves. the cut follows the frame: each time a needle or a leaf goes under four pixels the pieces merge two by two (`sprayCut`), so a bough stays broken at a mid zoom and closes only where nothing would resolve. where the target holds samples the cut is a *coverage* (`alphaToCoverage`, off `quality.msaaSamples`), so its edge is as fine as they are; with none it is a discard. a spray is dark at its root and full at its tip, and is lit half by its own face and half by the crown's round. [`props/woodland.ts`](src/scene/props/woodland.ts) builds every crown from two arrangements — *whorled* (spruce, sapling) and *massed* (pine, birch, juniper, heather) — over a dark core, but for the birch, which sheds. snow lies on what faces the sky (`FOLIAGE_LIE`) and only on the ribs and tips that would hold it (`scapePerch`), so a spruce in january is white on its boughs and dark under them. a leafy spray drops its leaves as the first snow lies (`SHED`) and keeps its twigs. each has a `far` form at about a third of the triangles, drawn under `lod.coarse` pixels.

**and it stands on a bole.** [`props/trunk.ts`](src/scene/props/trunk.ts) is the one trunk: rings up a bent axis, flared at the root, the bark running from the foot's colour to the tip's over a stretch and patched on the way. it is marked in `uv.y` (`BARK_BASE`, metres up the bole), and the foliage program reads that twice: `sprayBark` cuts it into plates with fissures between, or dark bands on a pale bark, and `scapeWood` lights it as a rough solid. it used to be lit as a leaf, sun shining *through* it, which is why every pine glowed orange whatever colour it was given. a pine was a brown pipe with an orange pipe on it. a tuft is cut into two layers of small shoots with needles round each (it was one fan of nine rays, a palm frond), and every spray is torn by a coarse clump noise that still works when its needles are under a pixel and the fine cut has closed.

**and the grass stands.** the sward below is drawn in the ground's fragment, so a pasture was still a sheet. [`landscape/turf.ts`](src/scene/landscape/turf.ts) plants it, through [`landscape/stand.ts`](src/scene/landscape/stand.ts): one instanced draw of ten-blade tufts ([`props/blades.ts`](src/scene/props/blades.ts)) that follows the camera, `quality.turfTufts` of them at most. a tuft is sown on the terrain's own triangles, so it takes the drawn height and the ground's own colour and grows only where that colour is green (`leafiness`). the contact casters say where things stand: grass is short in the open, long within 0.8 m of a fence, wall or stone, and absent inside a building. a 4 m cell's tufts are a sequence fixed by the seed, and the budget decides how long a prefix is drawn, so panning away and back finds the same blades. it thins out between 34 and 64 m of view, where a blade is under half a pixel. the sway in `WIND_VERTEX` is turned back through each instance's yaw, so a field, and every tree over it, leans the way the wind blows.

**and the corn stands thick.** barley was a drill of stalks scattered every few square metres over six islands, so a field was straws on a bare hill. [`landscape/corn.ts`](src/scene/landscape/corn.ts) sows it through the same `stand.ts`: up to `CORN_DENSITY` clumps a square metre on the fields under corn in the frame, a `CORN_SHARE` of the tier's `turfTufts`. it is broadcast, so there are no drills but the rigs'; it ripens in patches; and over about a tenth of a field the wind has lodged it, all one way. it thins between 70 and 130 m of view, where an ear is under a pixel and the ground's own paint carries the field. the grass gives way to it (`claim`). a new plant of the kind is a `Sower`: where it grows, and what stands at a place. the year works it (`cornStature`): up from bare ground in the spring, cut to stubble in the autumn, and gone under the snow. the grass sinks into the snow the same way (`TURF_BURIED`), so a stand is dealt again as the weeks move it.

**and grass has blades.** turf was the largest surface in the `near` frame and the last that read as felt: a tint over the grit, under the hummocks. [`props/sward.ts`](src/scene/props/sward.ts) lays the grass itself in the same terrain variant, after the gravel — its green opposite. strands 6 cm across and 17 cm long (`STRAND_WIDTH`, `STRAND_LENGTH`) in columns along the prevailing bearing (`uDriftDir`, the compass the drifts already lie on, so no new uniform), each column swirled by one octave of the hummock noise so the comb wanders, staggered by its own hash, and each strand its own width and place inside its column so no line runs on. a strand is rounded across and lies over downwind, so it turns the normal (`STRAND_ROUND`, `STRAND_LIE`); the gap beside it and its root are cavity, its tip is lit, and in patches a few metres across the tips are straw — dead grass, lighter and warmer than the live blade, which a northern pasture carries all summer. over them, tussock tufts in a rotated 0.55 m lattice, one dome per cell that never leaves it (`sward.test.ts` proves it): the crown lifts and lights, the ground between darkens. keyed on the albedo (`leafiness`, the heath's greenness past `LEAF_KEY`), so the turf the terrain carries takes it and the trodden yard, the track, peat, stone and snow do not; weighted by the rough-ground share. wet, the blade smooths, and deepens with every other surface (`wetAlbedo`). each scale lets go with the frame's repeat budget (`STRAND_REPEATS`, `TUFT_REPEATS`) to the mean it would average to (`STRAND_MEAN`), so the field's brightness does not step with the zoom. cost: no program, texture, uniform, draw or triangle; four hashes and two octaves per turf fragment, every tier.

**and a hillside has patches.** every ground term above is metres or less, and each lets go with the frame, so at the `default` and `far` frames the ground was its vertex colour alone — and on the far shore the vertices stand 35–60 m apart: fells as smooth as felt, snowfields with no rock in them. [`props/mottle.ts`](src/scene/props/mottle.ts) is the last term of the ground fragment, after the year, on **every** ground program (terrain, far shore and props alike): a smooth world field (`MOTTLE_FINE` 26 m with two finer octaves on every tier, a broad rotated 83 m octave on the six-tap path) that never lets go, applied by what the albedo already is (`mottleClass`). on **snow** it cuts near-black wet rock (`BARE_ROCK`) where the wind would take the snow — the crests the massif's relief draws (`scapeRelief`, `SCOUR`) and the steep faces (`MOTTLE_STEEP`), the noise only breaking the edge (`SCOUR_FIELD`) — and a hollow holds it; the first version cut rock wherever its own noise ran low, which from the archipelago frame was a leopard print of even blots knowing nothing of the land (`scourShare` is the cpu twin). a conifer stand under snow lays the massif's canopy back over the white — snow on the crown tops, needles and shade in the gaps, about two fifths of the open field (`ladenCanopy`) — the darkest ground on a winter coast after the sea; on **turf** it lays peat hags and bleached straw; on **stone** lichen-pale crowns and dark wet streaks (`STONE_SWING`). value noise computed in place, not fetched: the grit map is unmipmapped centimetres, and the first version, read at tens of metres, was salt. it rides `terrain.detailGrain`. cost: no texture, uniform, program, draw or triangle; twelve hashes per ground fragment on the phone, sixteen on desktop.

**and there is something to see at every distance.** each ground term is a size in metres and lets go when the frame outgrows it, which left a gap between thirty and three hundred metres of view: a pebble is under a pixel, a moor is half the picture, and a strand or a bank was vertex colour blended smooth, airbrush. real ground has structure at whatever size the eye just resolves. [`props/breakup.ts`](src/scene/props/breakup.ts) is a window of three octaves that follows the frame (`breakupWindow`): the finest is a cell in 220 across the picture, an octave fades in at one end as another fades out at the other, and each is fixed to the ground, so a zoom finds more in the same place and nothing swims. every octave leans the normal by the same slope, so the light finds relief at every zoom. it swings the lightness of bare ground, frays the edge where turf meets soil (a half-way vertex colour is pushed to one side or the other), and puts marram on the warm banks of the islands. terrain and far coast only, every tier: three value noises, no texture, no uniform, no program.

**a bank runs down its fall line.** the breakup is round in plan, and on a slope that read as smeared watercolour. on warm banks the field is now the mean of five taps along the way water would run (`RILL_RUN`), so it cuts thin rills with marram between them. taps, not a stretched coordinate: a stretch needs one direction for the whole bank and shears wherever it turns. only a bank pays for it.

**and an edge is resolved.** the phone draws straight to its canvas, with one sample a pixel until now, and most of what stands on an island is narrower than that: every rail, trunk and dyke stone either owned a pixel or was missing from it, and an island at 140 m was black pepper. `quality.msaaSamples` is the one antialiasing decision: the post chain's targets take the samples where there is a chain, the canvas where there is not (`canvasAntialias`), never both. the desktop used to multisample a canvas it only ever drew one quad to. `minimal`, the tier a lost context lands on, takes none.

**and a mountainside has slopes the mesh cannot draw.** the mottle colours the far coast, but it cannot *light* it: a surface with no slope finer than its vertices — 14 m along the shore, 35–60 m inland — has nothing for a low sun to catch, and from the archipelago frame the largest surface in the picture read as one olive-grey sheet with the cloud shadows on it. [`props/massif.ts`](src/scene/props/massif.ts) draws the relief in the fragment: an eroded value-noise field (`MASSIF_SCALES` 96, 41, 18 and 8 m, each octave damped by the slope above it — knob-and-lochan ground, the shape a glaciated upland has) whose analytic gradient bends the shading normal (`MASSIF_GAIN`), each octave's slope let go by the pixel's footprint (`fwidth`) before it can alias. the cover reads the *whole* field at every zoom: hollows darker, crests paler, tarns where a hollow lies level (a peat-water body under a glossy face, so `SKY_MIRROR` puts the dome in it, with a pale strand of sedge round it), and forest crowns with their own normals and dark gaps where the vertex says forest, faded to their mean under a few pixels. a ridged fold was tried first and drew crater rims: the iso-lines of value noise are closed loops. only the far coast takes it: it marks itself in its vertex alpha (`MASSIF_MARK` plus its forest share, `massifAlpha`), which also puts it in the terrain's `USE_COLOR_ALPHA` variant; the islands' alpha is their rough-ground share (0..1) and every term that reads it clamps it, so the surveyed islands keep their drawn relief. the same change took the second haze out of the coast's vertex colours (`paintRing` lerped 30% toward `palette.fog` past the ridge — `aerial.ts` already puts the air between the eye and the ground). cost: four gradient-noise octaves and two crown octaves per far-coast fragment; no texture, uniform, program, draw or triangle.

**and the islands' banks have knolls.** the islands' own height field is mounds of 18 m and broader, sampled by a mesh with a vertex every 0.7–3.3 m, so between the hummocks (a metre) and the hill every bank shaded as one smooth facet. the massif field now runs on the island terrain too, at a share of each octave (`ISLAND_SHARE`: none of the 96 m, a fifth of the 41 m, 0.6 of the 18 m, all of the 8 m) — the octaves the islands' height field does not draw, so it lights no hill the silhouette lacks: knolls about a metre high leaning the banks a tenth to a fifth, their hollows damper and their crowns drier (`ISLAND_COVER`, 0.8 of the far coast's tint). no tarns and no canopy — the far coast's cover stays keyed on its mark. the 96 m octave and the crowns are branched off on the islands (the two meshes never share a fragment), so the island fragment pays three gradient-noise octaves. no texture, uniform, program, draw or triangle.

**and on a slope the patches run down the fall line.** round patches on a mountainside read as a camouflage print — the `winter` frame's far shores were exactly that. snow lies in the gullies and the rock between them is bare in ribs, and scree and wet streaks run the same way, so the field a face is tested against is the **gully field** (`gullyField`): a narrow 9 m octave averaged over three taps laid down the fall line, spread by the face's lean (`GULLY_REACH` 16 m on a vertical face). the fall line is the smooth world normal turned downhill (`nonPerturbedNormal` back through the view matrix, already in scope), so the taps follow the face however it bends; on the level they coincide and the gully is the plain octave, mixed in at `GULLY_LEVEL` to break a patch's edge up. the level also holds its snow deeper (`LEVEL_HOLD`) — rock shows on the faces and crests, not on a flat — and the snow line on rock is a crisp edge (`BARE_EDGE`), not a soot smudge. eight more hashes a ground fragment, every tier; nothing else.

## every prop stands on the ground rather than beside it

every scattered thing in the scape used to be raised with `rotate: [0, yaw, 0]` — spun about its own axis and otherwise plumb, whatever the hillside under it was doing. on flat ground that is right and invisible. on a fifteen-degree slope it is a boulder standing to attention, a cobble hovering on its downhill edge, and a line of stumps that reads as fence posts because every one of them is vertical in a landscape where nothing else is.

**`HeightField` answers *which way* now, not only *how steep*.** `slopeAt` and the new `normalAt` share one central difference rather than writing it out twice — and the composite field over the archipelago shares it too, where the same four probes had been copied.

**[`align.ts`](src/scene/landscape/align.ts) turns a normal and a yaw into the euler that stands a prop on it.** the composition is `tilt * yaw` and the order is the whole of it: the prop is spun about its *own* axis first and the result is tipped, so a rock turned to a new bearing still sits flush. tipping first and yawing after spins it about the world's vertical and slides it off the slope it was just placed on. level ground short-circuits out of the quaternion entirely, because a round trip that ought to come back as `[0, yaw, 0]` comes back as `[-0, 1.3699999999999999, -0]`, and that is every prop on a flat field moving by a rounding error for nothing.

**how much of the lean a prop takes is a question about what the prop is.** stone was left where it rolled and takes all of it; timber the sea put down takes nearly all; a bale somebody set down takes half; a spruce grows toward the light whatever it is rooted in and takes almost none. the dead spruce sits with the placed things rather than the growing ones on purpose — a trunk that is still alive corrects toward the light every year, and one that is not has stopped.

**and placements read the ground *as drawn*.** `heightAt` is the continuous field the terrain's vertices were sampled *from*, not the chord they were joined into, and the two differ by tens of centimetres wherever the ground curves. that gap is what the `- 0.1` under every scattered prop was quietly paying for: sink everything far enough and nothing floats, at the price of everything on level ground being buried a little. the sink is a quarter of what it was. the *tilt* still comes from the continuous field — a chord's normal is constant across a quad and then jumps at the diagonal, so two cobbles a hand apart would lean at visibly different angles.

## one wind

there were five. `wind.strength`/`wind.speed` drove the foliage sway and the mill; `atmosphere.mistWind` drove the fog banks; `atmosphere.cloudSpeed` drove the deck; a drift vector hard-coded in `props/material.ts` drove the shadow that deck casts; and `rain.ts` integrated a heading of its own. every one of them was a wind, and **no two of them agreed which way it was blowing** — so a gust crossing the grass never reached the mist standing in it, a cloud crossed the sky one way while its own shadow crossed the island another, and the fall leant on a bearing unrelated to either.

[`wind.ts`](src/scene/wind.ts) is the fourth clock, and deliberately the same shape as the three before it: a phase, a speed, and everything else derived. it is mounted **ahead of the landscape**, so the instant every other module reads has already been resolved for the frame in flight — two samples in one frame are two different gusts.

**`travel` is the load-bearing part.** one integrated distance that every scrolling surface multiplies by its own response, rather than each integrating `elapsed × its own rate`. that is what makes a gust *one* wave passing over the whole scape instead of four unrelated scrolls that happen to speed up together. each consumer keeps only a dimensionless factor — `CLOUD_DRAG`, `mill.spin`, the gulls' wingbeat — and no rate at all.

**it gusts and it veers.** three incommensurate sines rather than one, for the reason the lake's glitter uses two noise fetches: a single sine is a period the eye finds within two cycles, and wind that pulses on a metronome reads as machinery. the veer is its own slower wander rather than the gust curve reused, because a wind that only ever swings when it strengthens has one degree of freedom and every gust then arrives from the same new quarter.

**the front has no rate of its own.** a harder wind brings its squalls through faster, so `wind.speed` carries the gust clock as well as the travel — which is one knob instead of two saying the same thing, and which is why `wind.speed=0` freezes the front along with everything else it stops.

**the aurora is the one deliberate exception** and keeps `atmosphere.auroraSpeed`. an aurora is a current in the ionosphere eighty kilometres up. it does not blow on a coastal wind, and giving it one would be a tidier config that lied.

## the juniper the heath grew

the uplands had heather over the whole moor and the conifers on the ridges, and nothing of any size in between — the dry, open, rockier ground the trees will not root on was bare. [`buildJuniper`](src/scene/props/woodland.ts) fills it with the plant that actually grows there: a low, spreading evergreen bush.

**it is built to read as *not a small spruce*.** a spruce is one axis of stacked cones and reads as tall; a juniper is a spreading mound of squashed, noise-roughened balls set off their own short splayed legs, and it ends up broader than it stands. `vegetation.test.ts` states exactly that as a fact about the geometry — `max(size.x, size.z) > size.y` — because the moment the footprint stops out-reaching the height the shrub has quietly turned back into a conifer, and a silhouette bug is invisible in a determinism test.

**where it grows is one pure rule.** [`juniperRule`](src/scene/landscape/dressing-zones.ts) takes ground that is clear of the composition, higher than the shore scrub (`> water + 1.6 m`), and up to a steeper slope than a spruce will take (`0.95` against the conifer's `0.6`–`0.7`) — which is what keeps it out on the moor rather than in among the forest. a height-weighted roll thins it toward the open upland the heather already claims, so the two read as one plant community rather than two scatters that happen to overlap.

it is also the one rule in the scape that reads the treeline **backwards** — see the section below. juniper is not a tree failing to be tall; it is the plant that inherits the ground the trees gave up, so a closed canopy over it takes a third of its odds and the bare tops are where it wins.

**it costs one `InstancedMesh` and answers to the same wind.** placed as a structural scatter through the existing solver — 140 before the tier scales it, spaced at 0.55 m — so it pays the spacing check the trees and boulders do and nothing more. it is in the `FOLIAGE` set, so one gust crosses the grass, the heather and the juniper together, and `wind.speed=0` stills all three for a capture.

## the treeline the wind drew

the scape had trees from the first island and no **treeline** until the run this section arrived with. `layout.forestBias` scaled the conifer roll by how near a point stood to a ridge, so the wood came out as an even sprinkle from the beach to the summit, thinning a little in the hollows. that is the one thing a northern island does not look like. a wood at this latitude has an *edge*, and 38% of this archipelago's land stands in the first metre over the water while the tail runs to twenty-two — so a wood with no edge is a wood covering every part of a range where three completely different things should be growing.

**the edge is not a contour.** [`treeline.ts`](src/scene/landscape/treeline.ts) is two lines rather than one, and what mixes them is **fetch**: how far the wind has run over open water before it arrives. the walk goes *upwind* from a point — the direction opposite `wind.bearing`, seventy metres of it in fourteen weighted steps — and counts how much of what it crosses is sea. ground with land upwind all the way out carries spruce to `treeline.sheltered` (8.5 m); ground with nothing but water upwind gives out at `treeline.exposed` (1.8 m). on this seed the farmyard sits at an exposure of 0.10 and the croft on its free islet at 0.93, which is the gap the whole system is drawn by.

**seventy metres is the scale shelter is decided at here, and it was chosen against the ground.** at twenty the whole coast reads as sheltered because the beach itself is dry; at three hundred every island reads as exposed on every bearing because they all sit in open sea. the walk is weighted toward the near end for the obvious reason — the sea immediately upwind of a point matters more to it than the sea sixty-nine metres out.

**it is one number doing two jobs.** `vigourAt` comes back 0..1 and is both a probability and a size: the conifer roll is multiplied by it, so the wood *thins* toward its edge rather than ending at one, and the tree that is planted is scaled by `stuntedTo` down to half height at the very margin. that pairing is deliberate. a margin of full-height trees standing further apart reads as a felled wood; a margin of small trees at full density reads as a plantation. krummholz is both at once, and this is the one scale the scape can show it at.

**the salt is the other end of the same fact.** an exposed coast is scoured twice a day and salted the rest of the year, so its trees start well back from the water even where the ground behind them is good. `treeline.saltBand` takes up to 80% of a tree's vigour at the waterline and none of it by two and a half metres up — scaled by the *same* exposure the upper line is, so a sheltered shore grows birch to the high-water mark and a weather shore is scrub.

**three plants read it, and one of them reads it backwards.** spruce, pine and the dead spruce take it straight. birch takes `v(1 - 0.35v)`, which rises with vigour and then bends back down — it is the wood's pioneer, thickest *at* the line and shaded out of the closed stands behind it. juniper takes `1 - 0.35v`, because it is what inherits the ground the trees lost. without that last one the whole run would have been a subtraction: the summits lose their spruce and get nothing, which is a clear-fell rather than a treeline.

**there is no rng in `treeline.ts`, and that is what lets the instrument check it.** the module is pure the way the prop builders are — a height field and a config in, three numbers per point out — so [`scape:map --stats`](scripts/scape-map-landforms.ts) runs `planTreeline` against the same composite field the dressing does and prints the same lines. the alternative is a rule in the dressing and a second copy of it in the readout, which is how a stats block ends up describing a wood that is not there. the roll that decides whether one dart lands a spruce stays in the dressing, which owns the shared stream.

**the roll is always drawn.** every treeline-gated rule rolls `rng.next()` *before* it consults the vigour, and never after. the dressing draws from one shared stream and only an accepted dart draws a yaw, a scale and a tint — so a rule that short-circuits past its own draw moves every prop stamped after it, and a treeline would arrive as a reshuffle of the entire archipelago. it is the same trap `onCauseway` documents, arriving through a different door.

**it is surveyed off the composite field, not per landmass.** the fetch runs over the sea *between* the islands, so a shore in the lee of the next island along is sheltered by ground that is not in its own patch — a patch-local walk would have called every coast in the archipelago exposed.

**every length in it is metres and stays metres.** a spruce gives out at the height a spruce gives out at, and the fetch that decides where is a distance over water. neither is a fraction of the world or of the frame, so a world that grows again leaves all of `config-treeline.ts` alone. that is the audit the scale rule asks for, written at the knob rather than discovered later.

**the tree budgets went up by about a third with it, and that is a restoration rather than a thickening.** a budget is a number of darts, and the treeline halved the ground they may land on — mean vigour over this archipelago's land is 0.59. leaving them alone would have kept the wood's new shape and thrown away half the wood. draw calls are unchanged: it is the same one `InstancedMesh` per prop type, and the tier's `scatterScale` still divides everything by three on mobile.

**and no pose in `tour` could see any of it.** a treeline is a hillside-scaled subject — shore to summit on the home island is about seventy metres — and the tour is either the whole archipelago at better than half a metre to the pixel or `near` at ten metres, standing in the farmyard with no skyline in frame. so [`scape:shot --poses wood`](scripts/scape-shot.ts) is three frames that are: the home hill from shore to summit, the *same* frame with the wind turned right around, and the northern island whose peak stands two and a half times the sheltered line. the second is the whole claim as a picture — whatever the line does, it has to do it on the other side of the hill there.

## the camera, between sessions

**where the reader was.** [`camera-state.ts`](src/ui/camera-state.ts) keeps the last settled pose — a ground point, a view size and a heading — under its own storage key, beside the card's and apart from the graphics snapshot. that snapshot is derived from the control list and typed against the config it writes into; a camera pose is none of those things. it is not a knob, nobody authored a default for it, and inventing config fields for it would put two copies of the camera's position in a module built specifically to avoid that.

it is written when the chase *lands*, not per frame — the settle is its own debounce, so it is at most one write per gesture. and it is parsed rather than cast: a stored pose is applied straight to the camera before the first frame, so one `NaN` from a hand-edited key is a scape that opens looking at nowhere and never recovers, and the failure would read as a broken build rather than as bad data.

**and where they want it to go.** [`camera-path.ts`](src/scene/camera-path.ts) is a waypoint tour. a stop is captured by flying the scape somewhere and pressing add, not typed: nobody knows what heading they want in degrees, and the frame they are already looking at is the answer.

the tween is a uniform catmull-rom — the same spline the routes are smoothed with, and for the same reason: it passes *through* its control points, so a stop the reader placed is a place the camera visits rather than one it leans toward. headings are unrolled onto one continuous number line first, by accumulating the *shortest* step between consecutive stops, because interpolating compass degrees directly is how a tour from 350° to 10° swings the long way through every heading it was not asked for. a looping path keeps the unrolling going across the seam, so a tour that genuinely circles twice still circles twice. a path that does not loop eases in over its first leg and out over its last; a loop does not, because the one place the reader cannot see a join is the seam, and easing there is how it becomes visible.

**it drives the same target a drag does.** there is one integrator in `camera-controls.ts` and the tour writes `target` exactly as the boat follow and every gesture do — a second tween beside it is how two things end up disagreeing about where the camera is. any manual input stops the tour, and stops it *where it is* rather than snapping to where it was heading, because a tour you cannot interrupt by grabbing the scape is a cutscene. escape is the documented way out of all three: the tour, the boat chase and the idle orbit.

## the shape of the island

a radial falloff draws a perfect disc, and nothing in the sea is a disc. `sinkToIsland` warps the falloff itself with a three-octave noise on the bearing, so the island grows headlands where the value is high and cuts bays where it is low — and because *every* other part of the scape is written against that function rather than against a radius, all of them inherit the shape without being told: the beach shelves along it, the foam follows it, the placement searches respect it, the mist's land mask is cut by it.

the fix is deliberately not "add detail to the height". roughening the terrain under a circular falloff gives a rougher coastline that is still round. **the falloff is the coastline.**

`islandInner` and `islandOuter` stopped being shorelines the moment the coast started wandering. they are where an *average* bearing starts and finishes falling away; the coast moves either side of that band by `COAST_REACH` of its width. so there are three radii worth naming, and confusing them is how a wall ends up in the sea:

| | what it is |
| --- | --- |
| `landRadiusOf` | dry whichever way you walk — `islandInner` less the whole coast reach |
| `liftRadiusOf` | the mean coastline, and how far the central massif reaches |
| `islandOuter` + reach | the furthest a headland can get, and what the islets must clear |

every placement search that assumes solid ground uses the first. the pasture search uses the second, because unlike the others it *verifies* its ground — `ringIsDry` walks the whole enclosure — so it can go looking on a headland and be told no.

**the hills are what an ice sheet leaves.** the relief was a value-noise fbm at an 18 m wavelength carrying the whole amplitude: one round mound after another, with a ruggedness mask low-passing half of them back down. [`landform.ts`](src/scene/landscape/landform.ts) replaced both. the hills are broad (`BROAD_WAVES`, 108 m and 47 m) and lie one way on every island, because it was one ice sheet (`ICE_BEARING`, `ICE_STRETCH`); an s-curve fills the hollows and grinds the tops, so the fall is on the slopes between and a farm has level ground to find; the finer relief grows with the height (`ROUGH_FLOOR`), smooth till below and rough rock above. it is gradient noise, which has no height at its lattice points, so no hill sits on a grid.

**a coast is steep in places and long in others.** the falloff climbs out of the sea at one pitch, so an island of level ground was a cake with the same bank all round. `SHORE_RUN` is how far inland the ground takes to reach its own height, 2 m to 34 m by a slow field round the coast. the crag still finds the steep end of it.

**the level places are cut, not hoped for.**

- **the farmyard** is whole past the radius its buildings stand inside (`YARD_SHELF`), with a bank whose edge wanders. it used to let go at 0.62 of the radius, and a yard spanned 3 to 16 m of height; now 0.4 to 1.6 m.
- **the fields** are graded by `plotGrade`, which lets go over a hillside's width. on the paint's hard edge a field stood on the hill as a table.
- **the footpaths and the courts** are benches ([`benches.ts`](src/scene/landscape/benches.ts)): a tread level from side to side on a smoothed long profile, and a pad under the churchyard, the smokehouse, the shieling's fold and the watermill. it wraps the surveyed field, since the paths are traced over that field: `survey.field` is the ground as drawn, `survey.found` the ground the sites were searched on. the beck, the pool and the peat face keep their own levels.

**the paint follows the ground.** straw, heath, scree and lichen were contour bands. `soiled` in [`terrain.ts`](src/scene/landscape/terrain.ts) compares a point with the ground round it: a hollow is moss, a crest is heath over bare rock, and the dry swards lie in patches.

**the massif is what makes a big island an island.** the fbm averages to nothing at any size while the falloff still has to bring the whole rim down to the same sea, so a larger island built from noise alone is a larger *flat* island — and a flat island has no upland for a pasture, no hillside for a beck, and no reason for the farm to be where the farm is.

**things sized in metres do not survive a change of scale.** growing the island exposed every constant that was really a fraction wearing metres: the sky and cloud decks tiled half again as often and turned to wallpaper, the sea-ice floes did the same, the pasture's distance score outranked the height it was supposed to be breaking ties on, and the probe grids searched the same number of points over twice the ground. all of them are expressed against `terrain.size` now.

## islets

`terrain.isles` are raised *after* the island falloff, never before. the falloff's whole job is to drown the terrain plane's rim unconditionally so its square edges never read as the edge of the world; anything meant to survive out there has to come later.

their profile is a **plateau with a skirt, not a dome**, and that decides whether they read as islands at all. the seabed is seven metres down and the crown a couple of metres up, so the blend has to reach roughly 0.7 before the ground breaks the surface — and a smooth dome only gets there near its very centre. an eleven-metre islet surfaced as a one-metre pebble. holding the blend at 1 across the inner 55% puts the waterline out at about 0.72 of the radius, which is an island with a beach on it.

there are fifteen, grouped rather than evenly spread — a close western pair, a southern chain thinning as it runs out, one substantial north-eastern outlier, skerries filling the gaps — because a ring of like-sized islets at even bearings reads as decoration however well each one is modelled. each clears the mainland's *warped* shore and its neighbours' skirts, which is the difference between an archipelago and a reef. they get the same coast warp the mainland does, sampled in each islet's own frame seven times tighter: at world scale the warp is nearly constant across a disc eight metres wide and would only nudge the whole islet sideways.

## holms: wild islands in the open water

an island in `config-landmasses.ts` is a holding: a farm, a jetty, a mill, a chapel and a survey to site them. the water between the six had nothing in it but rocks. a **holm** ([`holm.ts`](src/scene/landscape/holm.ts), placed by [`config-holms.ts`](src/scene/config-holms.ts)) is an island nobody lives on: four metres' to a dozen metres' crown, beach, heath and wood, and no survey.

- **in world space.** it stands between the patches, so it is folded into the composite field as a maximum, like the rocks. the sea's bed and surf, the ferry routes, the shelter map and the scatter read it there and were told nothing.
- **a coast sized on itself.** the shore wanders by three octaves of noise whose sizes are shares of the holm's radius, so the smallest has headlands and coves as the largest does.
- **the island painter draws it** with a layout whose yard and track are off the edge of the world, into the one terrain mesh. trees and stones land on it because it is a region of the spot sampler, area-weighted.
- **it keeps clear.** `assertHolmsClear` throws where a shelf would run up an island's shore or off the world. rocks keep off its shelf.

the bar of shingle that joined the two northern islands is gone, and they are two islands again. the ferries' circuit is a quarter shorter for it.

## the guard out in the open sea

`terrain.isles` belong to an island: they are raised inside one patch's own frame, out of that patch's own falloff, and every one of them is authored as a position and a radius in that island's config. the water *between* the islands had nothing in it at all. the archipelago is fifteen hundred metres across, five patches of it are inhabited, and the rest was one flat seabed quad nine metres down with a lake drawn over it — which at both pulled-out poses is most of the frame and reads as paint.

`config.skerries` is a **guard**: chains of bare rock standing out in that water, in [`landscape/skerry.ts`](src/scene/landscape/skerry.ts).

**it is the second landform built in world space, and the second for the same reason.** the patches deliberately do not overlap — `assertSeparate` is what keeps a height query dispatching to exactly one of them — so anything between them has to be a term added *after* the composite field has dispatched, exactly as a holm is. it folds in as a **maximum**, never a minimum: a rock may raise the seabed it stands on and must never cut into an island it happens to lie off.

**almost none of what a skerry does is written in `skerry.ts`.** the guard is in the one height field, and every reader of that field picks it up for nothing:

- the bathymetry mask bakes off it, so each rock arrives with the depth tint over its shelf and the surf breaking white on whichever side the swell is running at — which is the thing that actually fills the empty water, and not a line of it is authored
- the ferry navigation grid is baked from it, so the boats route around the guard by the clearance test they were already running. there is no rule anywhere that says "avoid skerries"
- `scape:map` samples it, so the rocks draw in ascii without the script being told they exist

**the profile is two curves with the waterline as the seam, and the islets are why.** the first cut was one smoothstep dome from the seabed to the crown, which is the mistake the islets section above already records: the seabed is nine metres under the water and a rock carries one or two metres over it, so the waterline crosses that dome at ninety-two per cent of its height. every rock was a two-metre cap on a forty-metre shoal, and `--stats` reported all of them safely above water, because at the centre they were. `SHELF` is where the seam sits — the outer 42% of the radius is drowned shelf and the rest is dry crown. neither half is a smoothstep, because a smoothstep is flat at both ends and two of them either side of the seam put a bench of dead-level ground exactly at sea level all the way round every rock, which is the one height a bench must never be: the water plane is drawn over it.

**where the rocks go is a rejection, not a construction.** a chain picks a head at random, walks a wandering bearing and drops a rock every `spacing` metres; a step that lands on an island patch, on the bar, or on a rock already standing there is *skipped* rather than nudged somewhere legal — a chain that has run out of sea ends there. so the count is an outcome and not a setting, and `--stats` reports the chains that took alongside the ones asked for, because a run that quietly halved the reef would look identical at every pose but the one nobody takes.

**`clearance` is the number the ferries depend on.** the network is planned over the field the rocks are already in, and `createWaterways` throws rather than sail a boat through one — so a guard dropped across a harbour mouth is a failed build, and a guard dropped just outside one is a route that survives by taking the long way round every rock in the world. seventy metres is comfortably more than `boats.routeCell`, which keeps every landing's water several navigation cells wide before the planner ever runs. the five legs, the 2,516 m of route and the 0.55 m of minimum clearance are all unchanged with the guard in the field, and `skerry.test.ts` states that as a fact rather than leaving it to a screenshot.

**the rocks were bare, and that was the sampler rather than a rule.** `createSpotSampler` draws candidates from the landmass discs and their islets only, never from the open sea, so no scatter budget could reach a skerry — no reeds growing in the middle of the ocean, and no cost. giving the guard a tidal band meant giving it a sampler of its own; see [the tidal band](#the-tidal-band) below.

**they cost no draw call.** each rock is a small patch sampled from the composite field and merged into the same single terrain geometry the islands and the bar are in. `SKERRY_DETAIL` is the fells' argument at a different number: a rock looked at from four hundred metres up does not need the island's two metres to a quad, and forty-nine of them drawn at that density would cost more triangles than the home island does. 0.45 was the first cut and `--poses guard` refused it — five and a half metres to a quad leaves the crowns visibly faceted at `reef-near` — so it is 0.7, three metres to a quad, which the whole guard pays for in about 22k triangles against 1.84M.

## the tidal band

forty-nine rocks stood in the open sea with nothing on them. the guard had solved where they go and what shape they are, and left every one of them a bare grey cap — which at `reef-near` is a blank pale lozenge in the middle of the frame. `config.littoral` is what grows on them.

**a littoral zone is one fact: how far above the water a thing is standing.** so the section is written as a zone rather than as two more scatter counts. `weedDepth` and `weedRise` are the band the weed holds, either side of the waterline; `lichenBase` is where the crust starts, kept clear of `weedRise` so a strip of bare stone stays between them. nothing in the section says "skerry" — which is what would let the same three numbers dress an island shore the day somebody points them at one.

**the band is painted *and* modelled, from the same three numbers.** a rock forty metres across seen from two hundred does not show individual weed, it shows a dark ring at the waterline — so the ring is a tint in the rock's own vertex colours, and the clumps stamped into the same band are what the close zoom finds on top of it. both read `config.littoral`, because two answers to where the tide reaches is weed hanging in mid-air the first time either moves. zeroing `weedDepth` collapses the paint and empties the scatter together, and that is the one switch: there is no boolean beside it.

**the paint is a tint and cannot be more than one.** at the capture tier a skerry patch is about three metres to a quad and a rock's exposed cap is nine metres across, so the cap is three quads wide and a vertex-colour band is smeared across a single interpolation. that is a real ceiling rather than a tuning problem — resolving a sharp tideline in the mesh means multiplying `SKERRY_DETAIL`, which the guard's own run already measured and set at 0.7. so the paint does what a low-resolution colour can honestly do, a soft darkening of the rim, and the clumps carry the detail.

**the sampler is the whole reason a budget lands.** `createSkerrySampler` draws from the rocks themselves, area-weighted, and stops at the waterline seam rather than at `Skerry.radius` — the radius runs out to where the stone has fallen back to the seabed, and most of that circle is metres under water. forty-nine rocks are about a thousandth of a fifteen-hundred-metre field, so a uniform dart lands on one roughly never; `SKERRY_WATERLINE` is exported from `skerry.ts` for this, because a second copy of 0.42 is a scatter that drifts off the stone the first time the profile is retuned. an empty guard returns `null`, and the absence is what stands in for a second flag.

**the count is a count of the guard, not of an island.** `budget()` grew a `spread` argument for it. every other scatter in the scape is dressing islands and takes `areaScale`, the summed island area; sixteen chains are thrown whatever that area is, so a guard budget that took it would have been multiplied by five islands it has nothing to do with. naming the scale is cheaper than discovering it as five times the weed nobody asked for.

**two props, two instanced draws, and no texture memory.** [`props/littoral.ts`](src/scene/props/littoral.ts) is its own file for the reason `shore.ts` and `upland.ts` are: nothing else in the scape grows where these do, and nothing in `vegetation.ts` would last a tide. the wrack is five straps bent past a half turn so the clump finishes *below* its own holdfast — a frond bent by less than that still spends most of its length going up, and the first cut read as grass standing in the sea. `littoral.test.ts` states the resulting silhouette, broader than it is tall, as the fact that separates the two. the lichen is four discs two centimetres proud, which is a stain rather than a thing standing on the rock, and one patch in four is drawn rust so the crust is not one flat colour repeated forty-nine times.

**every tier gets it.** the counts go through `quality.scatterScale`, so `minimal` takes 16% of them and `ultra` 150%, and the geometry is small enough that the cheapest device still gets weed on its rocks rather than a coarse substitute.

## the seals on the guard

the guard had rocks, a weed band round the bottom of them and a lichen crust on top, and nothing on it had ever been alive. `config.haulout` is what uses it: a colony of grey seals hauled out on the rocks, in [`landscape/haulout.ts`](src/scene/landscape/haulout.ts) and [`landscape/seals.ts`](src/scene/landscape/seals.ts).

**which rock is the whole of the search, and it is three rules rather than a flag.** a seal is particular in a way that is easy to state: a rock that never dries is a shoal and there is nothing to lie on (`sill`); a rock standing too proud is a cliff an animal coming out of deep water on its belly cannot climb (`reach`); a rock too small is a perch and a two-metre animal does not fit (`stone`). twenty-three of the fifty-nine rocks pass all three. there is no fourth switch anywhere saying "this one has seals on it" — the search either finds ground or it does not, and a `reach` under the `sill` empties the guard the way `weedDepth = 0` scours it.

**where on the rock is the interesting half, and it is what makes this a system rather than a scatter.** a seal hauls out at the water's *edge*, not on the summit — it came out of the sea and it means to go back — so the animals are dealt across the outer band of the dry crown, and the deal is squared toward the bottom of it so most of the colony is on the ledges nearest the water. by the skerry profile those ledges are barely over mean water. so the tide works the colony for free: `scape:map --stats` reports **246 animals ashore at low water of springs and 189 at high**, and not one line anywhere integrates a clock to make that happen. it is a subtraction — the ledge the survey left, minus the level the published tide says the sea is at.

**the outer edge of the band is a length, not a fraction, and that was a finding.** the first cut placed the animals at a fixed fraction of the crown, which on the widest rocks put them with their heads out over the drop — `prop:map` cannot see that, because it is a fact about the placement rather than about the mesh, and `--poses haulout` caught it on the first close frame. what decides how near the edge an animal can lie is how long a seal is, so `NOSE` is 1.3 m of stone between its middle and the waterline seam, read against the rock's own **warped** radius at that bearing. a skerry's outline is two cosine lobes deep; measuring against the mean radius is an animal standing in the sea on one side of the rock and buried in it a quarter turn away, and reading the warp is also what makes the ledge exactly the height the terrain draws rather than nearly it.

**the bearings are golden-angle, and that is the determinism rule rather than taste.** dealing them as `head / count` makes the tier's budget part of every animal's position, so a phone with four seals would put them somewhere a workstation with twelve does not. any prefix of a golden-angle sequence is spread evenly round the circle, so the cheap tier's animals are the first few of the expensive tier's, in the same places.

**the tide has one authority and the colony reads it.** `seals.ts` takes the published `TideState` — the same record the lake moves its own plane from and the fleet floats on — rather than resolving the hour a second time. a colony reading a different instant of the same tide from the water it is lying in is a seal standing in a hole in the sea, and it would show at exactly the two ends of the swing. an animal whose ledge the water has taken slips: it scales out and sinks a quarter of a metre over `emerge`, which is a ramp rather than a step because a rockful of them popping together on the flood is what a diff catches.

**one draw for the whole archipelago, and a switch that is a number.** the colony is a single `InstancedMesh` of the `seal` prop against the shared ground material — 246 instances of 220 triangles on the desktop tier, no texture, no material of its own. `quality.sealCount` is animals *per rock* rather than per world, because a number dealt across a fifteen-hundred-metre sea would put two on each and photograph as nothing; it is capped again by how much stone there is, so a wide rock takes the budget and a narrow one takes what it can fit. `minimal` gets 0 and the system is **absent** rather than cheap. `haulout.ashore` is the switch — the share of the colony out of the water at all, 0 being a guard whose seals are all fishing — and `haulout.shuffle` is the basking roll, which is in `STILL` because a rockful of animals lying at a different angle in every frame is a guard that cannot be diffed.

**the tour cannot see any of it, and no camera arrangement would fix that.** a seal is two metres long on a rock three hundred metres off the origin every frame in `tour` is aimed at. worse, the thing worth photographing is not the animal but *how many* of them there are, which is a difference between two states of the sea and cannot be in one picture. so `--poses haulout` is four frames rather than three: the whole rock at low and at high water of one spring tide, and the same pair again on its seaward edge at a zoom where an animal is an animal. the two hours were solved rather than chosen — week 0.687 is where `springAmount` reaches 1 with the sun still well up, and 0.35 and 0.6 of that day are the low and the high inside it.

## the causeway the tide takes

fifteen islets stood off the home island and every one of them was reached by boat. the nearest of them — the broad north-eastern outlier the light already stands on — is **thirteen metres of water** from the mainland's own warped coast, which is a distance people walk rather than row. `config.causeway` is the shingle bar across it, in [`landscape/causeway.ts`](src/scene/landscape/causeway.ts).

**it is built inside a patch.** [`holm.ts`](src/scene/landscape/holm.ts) and [`skerry.ts`](src/scene/landscape/skerry.ts) stand ground between the islands, and both have to be world-space terms folded into the composite field after the dispatch, because the ground between two patches belongs to neither of them. an islet is not between patches — it is raised inside one, in the frame that island's yard, coast, beck and landing all agree about. so the crossing can be **surveyed** rather than merely drawn, and that buys three things a world-space bar could not have had:

- it is sited *against the boats*. the landing and the harbour are found first, on the island as it is, and the search is told to keep `causeway.clear` metres away from both. a bar laid across the water the jetty stands in is a bar the ferry cannot get past, and the fleet finds that out by failing to route rather than by looking wrong.
- it is folded into that island's **own** height field, so the island's terrain patch draws it at the island's own resolution. no geometry, no material and no draw call of its own — the crossing is a handful of quads of a patch that already existed.
- everything downstream inherits it for nothing, exactly as the inlet does. the bathymetry mask bakes off the field so the water knows the bar is there, the altitude bands paint it as shore because that is the height it is, the ferry lanes test depth so they round it, and `scape:map` samples it so the crossing draws in ascii without the script being told.

**the crest is measured against the tide, not chosen.** `causeway.crest` is 0.22 m over mean water at the lowest point of the bar. half the spring range is 0.4 m, so the springs close over the middle of the crossing for a little under a third of every cycle; half the *neap* range is 0.18 m, so at the quarters of the month the sea never reaches it at all. that band is the whole design — a crossing the sea covers twice a day is a ford, and one it never covers is a mole — and the two numbers that define it live in different sections, which is why `causeway.test.ts` states the band as a fact rather than the readme stating it as a claim.

**nothing implements the covering.** the water surface rides the tide and the ground does not, so a crest authored in the same metres as `tide.range` is covered and uncovered by arithmetic the scape was already doing. what the run had to add was a way to *say* how much: `causewayCover` is a closed form — the sea stands above a freeboard for `acos(freeboard / amplitude) / π` of a semidiurnal cycle — so the stats line and the test read the same function instead of two marches over the same cosine. `tideAmplitudeAt` was split out of `tideAmplitude` for the same reason: the two ends of the month are worth asking for without inventing a date that lands on them.

**the bar sags in the middle**, by `causeway.camber`. a shingle bar is highest where it is anchored and lowest where the swell washes over it, and the sag is also what makes the sea take the crossing as a widening gap rather than as a strip that vanishes all at once.

**the raise is upward-only**, which is the mirror of the rule the fjord's carve is written to. a heap of shingle may raise the seabed it lies on and must never lower the island it runs into — which is also what lets both ends simply disappear under the rising shore instead of needing a join.

**nothing roots in it**, and `onCauseway` in [`dressing-zones.ts`](src/scene/landscape/dressing-zones.ts) is what says so. that is a fact about the place first — the springs close over the crest twice a month and a heather bush would not last the year — and a discipline second: every scatter draws from one shared rng and only an *accepted* dart draws a yaw, a scale and a tint, so ground that took darts nothing had taken before would move every prop stamped after it. the test is stated once, in `scatterCover` and `tryPlace`, rather than folded into each of the two dozen acceptance rules; and it goes **after** the caller's own rule, never before, because some of those rules roll the shared rng themselves and short-circuiting one is a draw the stream does not make.

**it is on the light's rock, and that was found rather than authored.** the search scores the shortest crossing against the broadest islet, and the broadest islet near enough to walk to is the same one `beacon.ts` wanted for the reason it wanted it — it is the biggest thing out there. so the scape gets a seamark you can reach on foot on the ebb, which is what a tidal light actually is. `causeway.minIsle` and `causeway.gap` are the two knobs that would send it somewhere else.

`gap` at 0 is the switch and the only one: a bar that will bridge no water is already no bar, so there is no boolean beside it. five of the six holdings have no islets at all and get no causeway however it is set — `null` is the common answer here, the way it is for the smokehouse and the croft.

## the drowned valley in the sound

five islands, and every one of them the same idea: a warped disc with a farm in the middle of it. the coastlines differ in how ragged they are and not in what kind of thing they are, and at the two pulled-out poses — which is four of the tour's six frames — that reads as a set rather than as a place.

`terrain.fjord` cuts an inlet through two of them, in [`landscape/fjord.ts`](src/scene/landscape/fjord.ts). the sound gets one — the island whose name was already asking for it — and the fell the other; the remaining three inherit `depth: 0`, and there is no second flag anywhere saying they have no inlet. the section is on `terrain` rather than at the top level because a fjord belongs to a *coast*, and `landmassTerrain` is the machinery that already knows how to give one island a different answer about its own ground.

**it is the first landform in the scape that is cut into an island rather than added between them.** the bar and the guard are world-space terms folded into the composite field *after* it has dispatched, because they lie in water no patch owns and nothing is ever surveyed there. an inlet is the opposite: it is in the one part of the world where everything is surveyed. so it cannot be a term on the field — by the time the field exists the yard, the plots, the track, the pasture, the beck, the paths and the jetty have all already been sited on a hillside that did not have a trench in it.

so the carve goes into **`baseAt`, the raw ground**, which `layout.ts` exports and which every placement search and the height field both read. that reading was already duplicated: `height.ts` had its own `sampleHeight` call with the same five arguments, and the two agreed only because nobody had yet given them a reason not to. the fjord is that reason, and the fix is the one the file's own note has always asked for — one reading of the ground, and the searches avoid the water for nothing. `fjord.test.ts` states it as a fact about the survey: the yard, every plot, all nine steading buildings and the jetty are on dry land.

**the shape is a real one.** a glacier cuts deepest where it was thickest and drops its moraine where it stopped, so a fjord is not a ramp — it is an overdeepened basin behind a bar at the mouth, with a dry valley climbing out at the head. `--stats` reports the depths that say so:

```text
fjord sound  len 115m  sea 11.7m  sill 5.5m  basin 16.3m  head +2.8m  OVERDEEPENED
```

**the sill had to be measured from the shore rather than from the mouth**, and that was the one thing about this shape that could not be authored. the profile was first written at fractions of the inlet's own length, which put the bar out in the falloff band — where the island drowns everything toward the seabed, the trench floor included. the bar was pulled down with the hillside around it and the scape had a fjord with nothing across its mouth. `shoreShareOf` is how much of the length is spent crossing that band, and every number in the profile is measured inland from there.

**both lengths are measured, not chosen, and by different constraints.** the sound's harbour bank sits 43 m out on the same side, and the smokehouse on it needs half a metre of dry ground under all four corners of its footing: an inlet reaching past about 125 m cuts into that bank, the harbour moves a metre, and the island loses its smokehouse — which is a green build, an unchanged screenshot at every pose the tour takes, and a finding only `smokehouse.test.ts` and `--stats` would ever have made. on the fell it is the landing search instead: `findLanding` walks out from the yard for the nearest bank with navigable water off it, and an inlet reaching further inland *becomes* that bank, which moves the jetty into the fjord and takes the harbour, the gull ring and a ferry leg with it. at 115 m both islands keep the whole composition they had — same jetty, same harbour, same smokehouse, same mill, same pasture, same chapel, same peak.

**it costs nothing.** there is no geometry: the trench is a hole in a terrain patch that was going to be built anyway, so the draw calls, the instance counts and the texture memory are all unchanged on every tier, and the mobile tier draws the same island with a bay in it. what it costs at *build* is two dot products and a smoothstep pair per ground query on the three islands that have no fjord — which is why `depth <= 0` returns on the first line.

**what it does not do is show up in the water's colour.** the depth channel of the bathymetry mask saturates at `MAX_DEPTH`, a few metres, so the sill, the basin and the open sea are painted the same blue however far apart they are in metres — and `createCompositeField` floors the composite at the seabed anyway, because the guard answers with the seabed wherever it has no rock. neither matters to anything today, and both are why `fjordStats` reads the island's own field. a run that wanted the sill to read *pale* would be a run about the depth response, not about the landform.

**the scatter across the whole archipelago re-dealt itself, and that is worth knowing about.** `createSpotSampler` is one rejection-sampling stream shared by every island, so removing land in the far south changes which darts are accepted and re-deals every tuft, stone and sapling drawn after it. the home farmyard at ten metres is 15% different pixels for that reason alone — buildings, fences and ground identical, grass moved — and it is also most of what the `fjord` poses measure, so those percentages are not a clean reading of the landform. forking the sampler per landmass is the fix and it would re-deal everything exactly once more, which is a run of its own.

**`--poses fjord` is turned off the default heading, and that was measured too.** an inlet photographed along its own axis is foreshortened into a nick in the coast, which is what the first cut of these poses came back as. four of the five sit at 135°, where the sound's trench is broadside and its walls are in the light; the fell's runs the other way and its frame is the one left at 45°.

## the beck, and the inlet it cuts

a beck springs on the highest interior ground the farm is not standing on, falls through a channel cut into the hillside, and flares out at the shore into a tidal inlet reaching a good way inland. it is the first feature whose *shape* is found rather than authored — everything else is sited by a search and then drawn, and this one is traced.

**it costs no draw call and no material.** the lake is already one plane spanning the map, drawn wherever the baked bathymetry mask says there is water under it — so anything carved below the waterline fills itself, with the swell, depth tint, shore foam and glitter the sea already has. the beck is a hole in the terrain, and the terrain was one draw before and is one draw now.

**the course is a steepest-descent walk, because water only goes one way.** [`creek.ts`](src/scene/landscape/creek.ts) fans twenty-four bearings at every step and takes the cheapest, where the cost is the ground it lands on less two bribes: one for holding the heading it already had, and one for heading seaward. the first stops a quantised fan tracing a staircase. the second gets it out of the closed hollows the raw fbm has inside `islandInner`.

**a nudge is not enough for the deep ones.** a stream that cannot descend out of a basin fills the basin and leaves over its lowest lip — so the seaward bribe grows with every step the walk fails to get further out and collapses the moment it makes ground. that turns "usually terminates" into "always terminates", because every stalled step raises the price of staying until no rim is worth it. before it, two of four candidate courses ran out the step limit going round in circles.

**the springs are not `layout.ridges`.** the obvious thing was to start from the wooded high points the conifers cluster onto, and it produced five-metre stubs: those are ranked on the raw fbm over a square grid whose corners reach past `islandOuter`, so most are already under water once the falloff has had its say.

**the beck is resolved last, and routes around the farm.** teaching three searches the shape of a channel that does not exist yet is three chances to disagree about it; handing the beck one list of discs it has to miss says the same thing in one place. that is why adding a watercourse moved nothing that was already in the scape.

**the channel is carved after the track, never before.** the road grade is sampled from a ground with no channel in it and then smoothed, so levelling the track second would fill the crossing back in. carved second, the beck cuts *under* the road, which is what leaves a gap for [`landscape/crossing.ts`](src/scene/landscape/crossing.ts) to measure a span across — a deck sat on the carved ground under it is a bridge lying in the beck.

**the long profile is clamped to fall the whole way.** the descent obeys the raw fbm and the ground it is carved into is not that: the shore shelving lifts the bank, an islet across the mouth's path raises the seabed. left alone the scape gets a stream running up over a bar and back down. a running minimum over the smoothed profile is the one rule water has.

`creek.mouthFlare` decides whether the scape gained a stream or a sound; below about 2 the lower reach never resolves on the mobile tier, where a terrain quad is two metres across and the whole channel is five.

## the water in that channel

the channel was cut for six runs before anything was standing in it. the terrain painted its floor as wet gravel and the tidal reach filled itself from the lake, so a beck read as a damp crease above the waterline and as sea below it, with nothing in between — and the sixteen metres in between are the part that is a beck.

[`beck.ts`](src/scene/landscape/beck.ts) is the sheet lying in it: one ribbon per island, merged into **one draw** with one material, about 2.6k vertices for the whole archipelago.

**a colour on the terrain could not have done it.** the ground's vertices are already there and already painted, and making them read wetter is one line — but water lies *flat across* its channel and falls *along* it, and a colour on the terrain's own vertices necessarily follows the V of the cut. that is a wet-looking hollow. the thing that makes a stream a stream is that it has a surface at a level, and a level is geometry.

**so every cross-section is laid at one height**, taken from the drawn bed under the centreline and lifted by `beck.depth`. the width is not authored twice: it is `creek.halfWidthAt` — the channel floor's own half-width — times `beck.fill`, so the water opens out threefold toward the mouth because the channel does, and a run that retunes `creek.mouthFlare` moves the water with it.

**the profile is a running minimum, for the reason the channel's own is.** the drawn terrain is a grid, and a grid puts lips in a bed that falls smoothly — so a sheet laid straight on it would have reaches standing higher than the reach above them, which is the one thing water does not do. taking the running minimum means a lip leaves the surface briefly *under* the bed rather than over it, and buried water is invisible where floating water is a shelf hanging in the air. that is the safe direction for the error to go.

**it stops at the tideline, and that is not tidiness.** past there the mouth is dredged below the waterline and the lake's own plane is already drawing it. two surfaces at one level is a z-fight the whole width of the estuary, and the beck has no business being the one that wins it. the last cut is kept rather than dropped, so the sheet tucks *under* the sea rather than ending on a visible edge above it.

**where it breaks white is the bed's business, not a slider's.** the local fall is measured at build time and baked into the ribbon, so `beck.riffle` can only ever brighten the water where the ground is already steep. no setting of it puts rapids on a pool, and the middle reach is white on this seed because the middle reach is where the hill drops.

**the surface scrolls in the channel's own frame.** each vertex carries three numbers — metres across, metres down the course, and the fall under it — and the texture is a value noise in the first two, translated by `beck.flow` in the second. scrolling in world space instead would need a direction field to follow the bends; parametrised this way a streak travels *along* the beck round every corner for free, and the pattern needs no mipmap because it is not a map.

**it is opaque, deliberately.** a transparent sheet a hand's breadth over a bed it is nearly the colour of buys nothing the depth tint cannot draw, and it would put a fourth overlapping surface into a stack this scape has been bitten by twice — see [`layers.ts`](src/scene/layers.ts).

**the beck freezes after the sea does.** moving water over a shallow gravel bed holds out well past the week the sound shuts, so `beckFreeze` puts the channel's ice on a curve that starts where the sea is already half locked. it is derived from the same `season.freeze` the lake reads rather than authored beside it: there is one winter in the scape, and a second knob here would be a second winter to keep in step with the first.

**the tier decides the texture, never the water.** every device gets the sheet — two thousand vertices in one draw is not a thing a phone cannot afford. what scales is `quality.beckRipples`, the octaves of value noise on top: `minimal` gets **zero** and compiles a beck that runs smooth, with no hash in its shader at all, and ultra gets three.

`beck.depth` at zero is a dry bed, and there is no geometry rather than a sheet drawn at nothing. it is the switch, and the only one.

## the fall the beck goes over

the beck had a long profile and no step in it, and that was not an oversight — it was the smoothing. [`height.ts`](src/scene/landscape/height.ts) takes the course's ground, runs four passes of a three-tap blur over it and then clamps it to fall the whole way, which is exactly right for a channel that has to cut through a bar and is also what guarantees the fall arrives evenly, metre after metre, from the spring to the tide. a hill beck does not do that. it runs slack over the peat, meets a band of rock that will not cut, and goes over it in one drop.

two modules, and the split is the same one `tarn.ts` and `tarn-water.ts` make: [`knickpoint.ts`](src/scene/landscape/knickpoint.ts) is the ground, [`force.ts`](src/scene/landscape/force.ts) is the water. *force* is the northern word for a waterfall and *knickpoint* is the geologist's for the break in a profile that makes one, and both are here for the reason *beck*, *tarn* and *fell* are.

**it rearranges rather than adds.** the step is cut by taking the fall out of the reaches either side of the face and putting it into the face, so the total fall between the spring and the tideline is the same number afterwards and both ends of the profile come out exactly as they went in. that is not politeness. the mouth's height is what the tidal dredge, the bathymetry mask and every search that keeps clear of the estuary are written against — and `scape:map` proves it: the whole structural readout is **identical** to the run before it, line for line, with six new lines added.

**the face goes where the ground already refuses to grade.** the first version chose the window with the greatest total fall in it, which on a hillside course is wherever the profile happens to be longest and steepest at once. it moved the home island's fall thirty metres downstream, and on the sound it took the drop out from under a face the ground already had and left it flat. a step belongs where a band of harder rock is, and the only evidence of one of those a long profile carries is a reach that would not smooth out. so the search reads the *unsmoothed* ground for where, and rewrites the smoothed profile there.

**the step is bounded by the channel it is cut into, and that is the whole bug of this run.** gathering a window's fall necessarily *lifts* the reach above the face — that reach now falls at the slack rate instead of the hill's — and a bed lifted past the ground it was cut into is not a bed. `height.ts` clamps it back to the hillside, the lip quietly stops being a lip, and every number in the module goes on describing a step that is not in the ground. the sound asked for 1.9 m of drop and drew 0.83 before the ceiling was solved. seventy per cent of `creek.incision` is what a face may spend lifting its own approach, and `withinCut` is the invariant checked rather than derived: a step that cannot be cut inside the channel is not cut.

**a step cannot be shorter than the gap between two points of the course**, which on this archipelago is 2.37 m — the profile carries one level per traced point, and moving them is not on offer. so `force.run` shapes the face *inside* the interval it lands in instead, biasing the interpolation toward the middle: at the default it puts the home island's 2.03 m drop into 1.2 m of run, which its 0.94 m terrain quads can just about carry.

**the sheet is thrown, not draped.** water leaving a lip keeps the speed it arrived with and gains the fall on top of it, so the horizontal travel is linear in time and the drop goes as its square. that curve is the whole silhouette: drawn as a plain ramp between the lip and the foot the sheet reads as a wet slab lying on the face, and the one thing that separates a fall from a steep reach is the daylight behind the top of it. `force.reach` is how far past the foot it lands, and `force.standoff` keeps it out of the rock's depth.

**it re-finds the lip in the ground *as drawn*.** the carve is a fact about the continuous field, and the camera sees triangles — the two differ by tens of centimetres wherever the ground curves, which is most of a metre out of a two metre drop. so `findFall` walks the same running-minimum construction the beck's own ribbon is built on, and anchors on the *steepest* section rather than on the reach with the most fall in it. that second part is not a detail: a knickpoint preserves the fall of the window it was cut from, so on a course already breaking white end to end the total drop over the reach is the same number before and after the carve. what changes is the grade, which is what a fall actually is.

**the plunge stands above the waterline.** the beck keeps the first cut the sea has taken so its ribbon tucks under the water plane; a fall must do the opposite, because a sheet of white water standing in the sea is not a landform anybody has seen.

**every island has one.** six courses, six falls — 1.26 m on the meadow to 3.88 m on the ridge, and 2.03 m over 1.2 m of channel on the home island, forty metres up the hill from the chapel. `force.least` is the floor below which a reach is left as the riffle it already was, and an island that failed it would simply have no force, the way the ridge has no tarn.

**cost is one draw and about 330 vertices** for the whole archipelago — five columns by eleven rows per island. the fragment is `quality.beckRipples` lobes of value noise, the same tier decision the beck's own surface takes, so `minimal` compiles a sheet with no hash in it at all and gets the fall as a vertex gradient: green at the lip, white by the plunge. the spray at the foot is in that same branch, so the cheap tier pays nothing for it.

`force.drop` at zero leaves the long profile untouched and there is no step anywhere. it is the switch, and the only one.

## the pool on the high ground

the beck was the scape's one *found* landform: a steepest-descent walk that obeys the ground because water only ever goes one way. this is the other half of that sentence. standing water goes nowhere at all, so a tarn is not traced — it is **sited**, the way the pasture and the plots are, and what it needs from the ground is not a line downhill but a piece of upland flat enough to hold what is cut into it.

[`tarn.ts`](src/scene/landscape/tarn.ts) is the search and the carve; [`tarn-water.ts`](src/scene/landscape/tarn-water.ts) is the sheet lying in it — every island's pool merged into **one draw**, 177 vertices apiece on the desktop tier.

**the search is for flatness, and the surface is not chosen.** twenty-four bearings are read round a candidate at `tarn.radius`, and the water stands at the *lowest* of them, because that is the first height it could run out over. the score is the rim's relief, less a small bribe for altitude — `HEIGHT_WORTH`, the same shape of term as the beck's `HEADING_WORTH` and there for a related reason: the flattest ground most of these islands have is the ground nearest the waterline, and a pool sited there is a lagoon. `tarn.lift` is the other half of that guard.

**the ridge has no tarn, and that is the answer rather than a gap.** it is the smallest holding in the archipelago and the farm on it has already taken every level acre; what is left is hillside. the search refuses any site whose rim relief exceeds `tarn.spread`, and loosening that until the ridge got a pool would be putting standing water on a slope. four islands of five hold one.

**the carve only ever goes down.** `carveTarn` cuts a dished bowl — `BOWL_POWER` above 1, so the basin is deepest across a broad middle rather than funnelled to a point — and blends it back into the hillside over the outer quarter of the radius. that blend is what makes the pool sit *in* the ground instead of on it, and it is also what gives the water an irregular edge, because the ground it blends into is a different height on every bearing. going down only is what keeps the rim a **containment** rather than an earthwork: every point on the circle the search measured is left exactly where it was found, and the search only ever accepted a circle whose lowest point is the water level.

**the shoreline is not drawn.** the sheet is a flat disc out to the full radius, and the bank simply stands in front of it — exactly the way the sea's one plane meets every coast in the archipelago. that is what makes the edge right at any terrain resolution: the waterline is wherever the ground *the terrain actually drew* crosses the level, rather than wherever a solver in the mesh builder guessed it would. the fell is drawn at nineteen metres to a quad and the home island at seven, and neither needs a special case. the whole cost is a pair of nearly coplanar surfaces where a bank comes in flat, and two centimetres of bias settles that.

**which is why `scape:map` grew a line.** a basin that stops holding water draws exactly as it did before and vanishes behind its own bank, so `tarn (33,3.7) surface 2.59m wetted r5.9m rim 2.34m` is the only place a reader can see it. `wetted` is measured with `tarnWetted` against the carved field — the same ground the bank occludes the sheet with — and `wetted r0m` on an island that still reports a tarn is the finding.

**nothing walks into it.** the pool is an obstacle in the survey's `standing` list, so footpaths bend round it; `dressing-zones.ts` gained `onTarn`, which `clear` and the stone rule both consult, so grass, heather, trees, boulders — and the flocks, which are sited through the same `clear` — stay out of the water. the home island's eastern outfield moved from `(32,12)` to `(24,23)` on the run that landed this, which is the flock declining to graze the bottom of a pond.

**and reeds grow at both waterlines.** the reed rule used to be one height band round the sea; it is now that band *or* the margin of a pool four metres above it. the same plant in both places is the point — a reed bed is what tells a reader at the far zoom that the disc up on the shoulder is water at all.

**it freezes weeks before the sound does.** a pool a stone's throw across and knee deep on a fell has no fetch, no swell and almost no thermal mass. `tarnFreeze` runs the one `season.freeze` the lake and the beck already read through `tarn.frost`, so there is still exactly one winter in the scape and this water simply gives up sooner — and once it is ice it goes matte, because ice is not a mirror, and it takes lying snow on top.

**it does not move, and that is a decision.** nothing on a fell has the fetch to raise a wave on water you could throw a stone across, so the surface is flat and still. that also means it has no speed to add to `STILL` in [`scape-poses.ts`](scripts/scape-poses.ts) — a system with nothing to stop is a system every capture can already see.

**the two live knobs are the two a frame can honour.** `tarn.mirror` is the whole character of the thing and moves the material's roughness the other way; `tarn.frost` is how far ahead of the sea it locks. both are in the overlay. `radius`, `depth`, `lift` and `spread` are folded into the composite height field at build time and are deliberately not, for the reason `creek` and `strand` are not: a slider that needs a rebuild lies about what a slider does.

`tarn.depth` at zero is a basin with nothing to cut and no pool to draw. it is the switch, and the only one.

## the ice on the northern island

the world's northern half had been open water since the span tripled. every landmass sat on or below the middle line, so half the plane was sea the camera crossed on its way to nothing. **`shield`** is what is out there now: a 340 m island at (0, 520), and on it the one white thing in the archipelago that midsummer does not take back.

### an ice cap is a parabola, not a blanket

the tempting model is a coat of paint — take every vertex above a line and lift it a metre. it is wrong in the way that matters. ice does not lie on a hillside, it *flows*, and a body of ice that flows has one surface profile whatever the rock under it is doing: `h(d) = H·sqrt(1 - d/R)`, near flat over the middle and steepening to a wall at the margin. every ice sheet that has been surveyed has that shape, from the greenland dome down to a cirque glacier.

so [`landscape/icecap.ts`](src/scene/landscape/icecap.ts) authors a *surface* and tells the ground to take the higher of the two. three things fall out of that for free, and not one of them had to be written:

- **nunataks.** a peak that stands above the dome stays rock. nothing has to find them and nothing has to spare them — they are where the parabola is lower than the mountain.
- **a margin that follows the ground.** the ice ends where the falling dome meets the rising rock, so it reaches furthest down the valleys and stops short on the ridges, which is what an ice margin does on a map.
- **a front that stands in the sea.** where the dome runs out over water rather than into a hillside there is nothing to meet it, so it is cut off at the grounding line instead: `icecap.grounding` is how deep the bed may be before the ice would float, and the cut is the front. the shield's stands in 2.1 m of water, and the surf breaks on it because the bathymetry mask bakes off the same field.

### it is in the ground the farm is sited on, not only in the ground the terrain draws

the fjord's lesson, in the other direction. an inlet had to be cut in `baseAt` because a trench the terrain alone knew about would have had a farmyard levelled into the middle of it; a dome the terrain alone knew about would have a farmyard levelled into the *side* of it, and twenty metres of ice standing over the barn.

so `raiseIce` is applied at the same stage in both places that decide where the ground is: `sunkAt` in [`layout.ts`](src/scene/landscape/layout.ts), which every placement search reads, and `graded` in [`height.ts`](src/scene/landscape/height.ts), which the terrain is built from. after the shelving in both, and that is the front rather than a detail — the shelving grades the first metres above the waterline into a beach, which is right for shingle and wrong for a wall of ice.

five searches then refuse it, each measured against the ground it is reading: the yard by the dome's disc, because it reads the *raw* ground and cannot measure ice; the pasture, the pool and the cutting by the claim, because they read the graded ground and can; the mill and the chapel by a disc, because both hunt for prominence and the highest thing on a glaciated island is the ice. the beck is refused a spring on it and a course across it, which puts its head at the snout — where a stream coming off an ice cap actually rises. `icecap.test.ts` states the whole of that as one fact: **nothing the holding uses is under the ice, down to the last footpath point.**

### what the ice costs

nothing. no mesh, no material, no draw call, no texture: the cap is a term in a height field and a colour in the terrain painter, so it costs a phone exactly what it costs a workstation and there is no tier gate on it. the island it stands on is the cost — a sixth terrain patch, dressed at `detail: 0.42`.

### the fractures, and the two numbers that were wrong

crevasses open where the ice is *stretched*, which on a dome is where it accelerates: down the flanks, and around whatever the bed puts in its way. so the field is a noise fold gated on the surface's own fall, sampled in the dome's frame rather than the island's — radially compressed and tangentially stretched, which turns a spatter into arcs concentric with the dome, because ice being pulled apart cracks *across* the pull.

the first pair of strain thresholds was 0.06 to 0.34, and the whole dome saturated them: the flanks of a parabola this size run at half a metre in one, well past the top of that ramp. every fracture fired at full strength everywhere and the ice photographed as blue continents. the band belongs where the *ice* is steep rather than where any ground would be, so it is 0.55 to 1.2 now, and `icecap.crevasse` came down from 0.55 to 0.4.

### the shield is not on the ferry circuit

the fleet sails one loop in a fixed order at a fixed spacing, and `boats.separation` is a hard invariant: two hulls closer than seven metres take the whole survey down. a sixth port is a sixth boat *and* a reshuffled schedule for the other five, and that reshuffle is chaotic — at three of the seeds tried it put two boats within a metre of each other in open water, none of them anywhere near the new island.

`LandmassSpec.port` is the answer, and it is a fact about the route rather than about the island: the shield keeps its jetty, its harbour and its own boat drawn up on the shore, and what it does not have is a leg of the circuit. the world's five existing routes, five boats and 2515.5 m of waterway are **byte-identical** to what they were before the island existed, which is also why the diff of this run is honest about what it moved.

### what it did move

`near` — the ten-metre pose in the farmyard — came back 21% changed, and no prop on the home island was touched. the archipelago's ground cover is dealt from **one shared rng and one world-wide dart sampler**, so a sixth island re-deals every tuft, stone and sapling in the world. `dressing.ts`'s own note has said so since the sheep arrived. it is the honest cost of growing the world under the current dressing, and the fix — a scatter stream per landmass — is a run of its own.

## the sand the wind piled up

every coast in this scape came out of the water at the same angle on every bearing. `terrain.shoreBand` grades the first metres over the waterline into a beach, the coast warp gives that beach a shape, and after that one island's shore is every other island's shore turned round a bit. what was missing is the one coastal landform that is *not* made by the sea: **a dune belt**, on the shore the weather is on, standing 2.4 m of blown sand over the beach it came off with a thinning sand sheet running on behind it and marram holding the ridge together.

**it is on the weather shore, and the lee coasts get nothing.** sand is delivered by the sea and moved by the wind, so the belt is centred on the bearing the weather arrives from — `wind.bearing` read backwards, which is the same upwind sense [`treeline.ts`](src/scene/landscape/treeline.ts) walks in and read from the same base bearing rather than from this instant's gust. the two systems now say one thing between them: the coast that loses its trees to the salt is the coast that gets the sand. getting nothing on three quarters of the island is half of what makes the windward quarter read as a *side* rather than as a patch.

**the belt is measured from the coastline, not from a height.** this is the one design decision in [`dunes.ts`](src/scene/landscape/dunes.ts) that everything else follows from. every other shore rule in the scape is written in freeboard — the beach shelves over the first metres above mean water, the snow line starts a couple of metres up, the salt band is the first two and a half metres of an exposed coast — and freeboard is a fine proxy for *near the sea* and a poor one for *twelve metres in from the water*. the coast warp means the ground climbs at a different rate on every bearing, so a band written at a height is wide in the bays and a stripe on the headlands, which reads as a contour and not as a coast.

so the waterline's radius is solved once at each of 48 bearings — marched inward from open water, because an island with a fjord in it has several waterline crossings on one bearing and the one the sand is delivered to is the outermost — and every query after that is a distance *inland* of it. `foot` (3 m) is the dry strand the storms rework, `back` (24 m) is where the sand gives out, and `peak` (0.3) puts the ridge near the seaward end, so the profile is steep to the sea and long to the land. that asymmetry, plus an `apron` exponent under 1 on the landward fall, is most of what makes a ridge read as a ridge.

**the belt asks and the ground answers, and both refusals were found by the instruments rather than by eye.** `depthAt` takes a position and nothing else, and the last thing it does is ask the bed itself whether any sand is allowed there at all:

- **it must be dry.** the reach is radial and a coast is not a circle, so on a bearing where the waterline wanders — the mouth of an inlet, the inside of a bay — a distance solved from the table lands in the sea. the first `scape:map` block after this landed said `lowest ground -8.76m` on the fell, which is a dune belt built across open water. the fix is not a better table: it is a veto keyed on the ground, which cannot be wrong whatever the table says.
- **it must be low.** the reach says how far *in* the wind carried sand and nothing about how far *up*. on the two lowest islands the highest ground is inside the coastal fringe, and the map said that too — `ridge` came back with a peak 1.4 m higher than the rock under it, and `meadow` 1.3 m. an island whose summit is made of sand is not a dune coast. `dunes.climb` is 3 m, faded out by 4.8, and every island's peak went back to the metre it was.

there is a third bound, and it is the one place this landform's authored metres meet an island's size: `MAX_REACH` caps the belt at two fifths of the island's own radius on that bearing. a belt written in metres is right — a dune is the size a dune is — but the archipelago's islands are five different sizes, and twenty-four metres inland is the outer half of the home island's fringe and the whole of the ridge island.

**the ridge is cut through rather than run as a wall.** blowouts are a two-octave noise field sampled *along* the shore — the belt's own tangential axis — so a gap is a notch you could walk through rather than a dip in the sand at one distance inland everywhere. on this seed two of the home island's fifteen bearings are blown out to under a quarter of the crest, and `blowout` at zero is an embankment somebody bulldozed along the beach.

**what is laid on top of it, and what is laid through it.** the sand goes into the height field after the shore shelving, for the causeway's reason rather than the ice's: what is authored is a *thickness*, and the shelving is a multiplier on height above the water, so a ridge laid before it would quietly come out at half the sand it asked for. what comes after is everything people and water do — the farm levels whatever ended up under a plot, and the beck cuts its channel back out of the ridge on its way to the sea, exactly as it cuts through the bar it meets there. the paint follows the same order: `palette.dune` over the altitude bands and the aspect, and *under* the beck's own gravel.

**the marram is the other half of the same fact.** loose sand is ground the ordinary sward cannot hold in, so [`buildMarram`](src/scene/props/vegetation.ts) is meadow grass with every parameter pushed the other way — twice the height, half the spread, much straighter, in a glaucous green of its own. it grows on the belt's claim, and the turf stops where the ground is no longer green, which is what makes a dune read as a different *surface* rather than as a green hill of the usual kind.

**the tour cannot see it, so the run added the pose set that can.** every frame in `tour` is aimed at the middle of the archipelago or at ten metres of open farmyard, and a coastal band twenty metres deep on one bearing is a few pixels in either — `tour/default` moved 0.14%, and that number is not about the belt. `bun run scape:shot --poses dune` is four frames on the home island's weather shore, and `dune-lee` is the whole claim as a picture: the identical frame with `wind.bearing` turned right around, which has to take the sand to the far side of the island. against `origin/main` the belt's own frames come back at **10.99%** and **33.77%** changed and the lee control at **2.73%**, which is the residual of the arc's own tails and the re-dealt ground cover. `dune-winter` is the other control — lying snow whitens the whole island, and a pale band that cannot be told from snow is a pale band that is not reading as sand.

**cost: one instanced draw and no term the terrain did not already pay.** the belt itself is a solved table of 48 radii and a closed-form profile — no mesh, no material, no texture, so it costs a phone what it costs a workstation and there is no tier gate on it. the marram is one `InstancedMesh` of a 140-triangle tussock, on the same `dressing` budget every other ground cover is scaled by, so the mobile tier draws 16% of the count the ultra tier does.

## the peat bank on the moor

every roof out on the rocks is turf and every hearth in the archipelago is lit, and until this run neither came from anywhere. a peat bank is where they come from: a face cut into the wet moor, worked backwards a few metres a summer, with the stripped floor lying open behind it and the turves stood up on the bank to dry.

[`peat.ts`](src/scene/landscape/peat.ts) is the search and the carve. the rick is `buildPeatStack` in [`props/objects.ts`](src/scene/props/objects.ts), scattered into one instanced draw like every other scattered prop.

**it is sited the way the tarn is, with the bribe turned over.** there is no rule of nature that says where a man starts digging, only which ground is worth digging — flat, low and badly drained, because peat *is* the drainage failing for five thousand years. so the search is the pool's search with its sign changed: the tarn pays a little flatness for altitude (`HEIGHT_WORTH`), and the cutting pays it for the lack of any (`LOW_WORTH`). `peat.lift` is the same guard the pool has, against the same mistake — the flattest, lowest acre on one of these islands is the foreshore, and a cutting there is a hole the sea fills twice a day.

**it is the one sited feature with a bearing.** a pool is a disc and does not care which way it faces; a working face has to stand *across* the fall, or the first wet week takes the bank down onto the floor. so the orientation is read off the ground's own gradient — `fallAt` over the working's own reach, wide on purpose, because what matters is the slope over seven metres and not the slope over the half metre a surface normal is differenced across — and the cutting is worked downhill from it. ground with no downhill at all is declined rather than guessed at: a working on a table has a bearing the scape does not know.

**flat means the face, not the footprint.** the first cut of this search measured relief over the whole rectangle and came back empty on every island, which was the search being wrong rather than the world: a peat bank *wants* the ground to fall away from its face — that is the shape of the thing, a wall at the top and a floor running out from under it. only the face has to be level, because a face is cut along one line. so `groundUnder` returns two numbers, `alongRelief` against `peat.spread` and `fall` against a drainage gradient, and they are gated separately.

**the floor follows the moor down, one spit below it.** the first carve laid a level floor at `level - depth`, which is what a quarry looks like: on ground falling faster than the spade goes it bit only at the face and left the rest of the rectangle untouched. `carvePeat` now cuts `min(ground, level) - depth` — a constant depth below whatever was there, capped at the face's own height so a hummock inside the working is taken off rather than followed up. what makes it read as a cutting is therefore the **edges** rather than the floor, and they are guaranteed: the claim rises from nothing to one over half a metre at the face, so the step there is at least the full depth however the ground was lying.

**the ramps are a metre, and that is a finding.** at 1.6 m the back and the flanks ate most of an eleven-metre face from both sides and the working photographed as a soft stain rather than as a rectangle somebody cut. the terrain paint has the same problem from the other side and answers it the way the cart track's soiling does — `min(1, claim * 2.2)`, full colour across the floor with the fade compressed into the last of the ramp, because painting through the ramps at face value spreads the peat a metre and a half past the cut in every direction.

**a cutting stands in a clearing.** `dressing-zones.ts` gained `onPeat`, which `clear` consults, so grass, heather, trees and boulders stay off the floor — but a spruce rooted a metre outside the edge still stands its whole canopy over it, and the first frames of this were a dark patch behind four trees. so the solver is told about the working the way it is told about a building, at `CUTTING_CLEARING` — half again the floor's own radius. that is not tidiness: ground that grows a spruce wood is ground that drains, and `ridgeInfluence` is in the siting score for the same reason.

**the ricks stand on the bank rather than on the floor**, which is where turves are actually set out: the floor is the wet part you are still cutting. `dressing.peatStack` is a count **per working** rather than per island — the exception the flock and the drying poles already are — and the batch is stamped after the flock, on the end, where inserting it disturbs no other scatter's draw from the shared rng.

**three of six islands have one, and the three without are the answer rather than a gap.** the ridge, the meadow and the shield have no low ground level enough that the farm has not already walled it — on the shield because the ice has the high ground and the holding has the rest. loosening `peat.spread` until they did would be cutting a peat bank into a hillside — the same refusal the tarn's `spread` makes, and `2.4` was tried and taken back out because the site it bought had 2.38 m of relief under an eleven-metre face.

**`scape:map` grew a line, and the landmass rows grew a field.** `peat (29.3,-18.3) moor 3.34m face 0.82m standing ground 1.7m` — `standing` is the claim as a number, the way the pool's `wetted` is: a cutting whose face went flat is a rectangle of dark paint on an untouched hillside, identical from every pose and invisible in every still the tour takes. the carve guarantees at least `depth` there, so a reading below it is a bug rather than a siting outcome. the ascii grid gained a `T`.

**and the tour cannot see it.** eleven metres by seven, with its whole claim in a step nine tenths of a metre high: at `tour/default` that is four pixels of dark ground and at `near` the camera is over the yard facing the other way. so there is a `peat` pose set — and it is two close frames a quarter turn apart rather than one, because this is the one feature in the scape whose reading depends on the *yaw*: from the downhill side it is a wall of peat, and from over the face it is a rectangle of paint with nothing standing in it. `peat-across` is 290° rather than the 110° that is the same quarter turn the other way, because from there the wood on the seaward shoulder stands between the camera and the cutting.

**nothing here moves**, so nothing goes into `STILL` — a cut face does not blow about. `peat.depth` at zero is a working with no step to cut and no ground to paint. it is the switch, and the only one.

## the upland pasture

up the slope from the steading there is a walled hay meadow: a drystone wall, a gap facing back down at the farm with a gate in it, a meadow barn at the back, hay drying on poles. the ground inside is painted as mown grass rather than the heath the altitude bands would give it, so the clearing reads from the far zoom as somewhere kept rather than somewhere bare.

**siting it is a search over ground that does not exist yet**, and two of its rules are there because the first version got them wrong.

**a centre being on land says nothing about the ring.** sited on its centre's own height, the search picked a shoulder above a cove: five metres of dry hillside in the middle, and a third of the wall thirty metres out where the falloff had already drowned the ground. so the whole disc has to fit inside `landRadius`, and twelve probes around the wall line have to come back dry.

**it has to agree with the ground that gets built.** `height.ts` sinks the raw fbm into the island before anything else touches it, and the layout searches run before `height.ts` exists — so they were reading a height the terrain would never have. `sinkToIsland` is now that falloff, in one place, called by the height field *and* by the search that has to predict it. two approximations of the same curve is exactly how a wall gets built on the sea.

the barn is set hard against the back wall: a building's claim on the solver is a circle around its longest half, which on a twelve-metre enclosure is most of the enclosure, and pushing it back leans that circle onto the wall's own claims instead of onto the meadow.

## the flock the wall was built against

the farm has kept sheep since this run. two flocks to a farm, seven across the archipelago, standing on the rough ground between the crop plots and the moor — and the first thing to say about them is *where they are not*. they are not in the walled hay meadow. a hay meadow is shut up in spring to grow a crop, and stock in it in july is the failure the wall exists to prevent. the enclosure has had a wall and a gate for several runs and nothing on the other side of them; the flock is what the wall is against.

**where a farm grazes is a fact about the farm, not about the terrain.** [`landscape/grazing.ts`](src/scene/landscape/grazing.ts) walks out from each *yard* on twenty-four bearings rather than searching the island at large, because grazing is ground somebody drives stock onto and gathers them off again twice a day. a hillside on the far side of the island with nobody living under it is not pasture, it is a hillside.

three rules decide whether a bearing has anything on it, and each one is a failure that was easy to write:

- **a disc, not a point.** a centre test alone sites a flock on the one clear square metre in a spruce stand. what is being asked is whether fourteen metres *across* will carry animals, so twenty-five points inside the disc are sampled and 72% of them have to come back grazeable. the three rings are offset from each other so they do not stack their samples on the same eight bearings.
- **the whole disc inside `landRadius`.** the same rule the walled meadow's search keeps, and for the same reason plus one: past that radius the island falloff has begun taking height away, and it is also where the islets start. a sheep does not swim to work.
- **one predicate, used twice.** the same `createGrazingTest` that finds the ground is the accept rule the scatter throws its darts at. two readings of "grazeable" is how a flock gets sited on ground its own sheep are then rejected from, and the field carries four animals instead of twenty.

the count is the exception in the dressing budget and says so: `dressing.sheep` is head **per flock**, scaled by the flocks the survey found rather than by island area. taking `areaScale` here — which is right for trees, because trees are a fact about ground — multiplied twenty-six ewes by a seven-island archipelago and asked seven metres of hillside to hold a hundred and eighty of them, which the spacing solver then spent four hundred rejected darts declining to do.

**the flock is stamped last, and that is not a taste decision.** every placement in `dressing.ts` draws from one shared rng — the yaw, the scale, the tint and every dart the sampler throws — so a scatter inserted in the middle of that function shifts the stream for every batch after it. the first version of this change went in beside the saplings and moved every tree, stone and tuft in the archipelago by a metre: `scape:diff` reported the farmyard 10% changed by a run that had added nothing to the farmyard. on the end, it disturbs nothing, and by then the solver has reserved every trunk and boulder the animals have to keep clear of.

**the ewe grazes and the lamb looks up**, which is a composition decision rather than a whim. this scape is seen from above at a fixed dimetric angle, and the profile that reads as a sheep from the side is exactly the one that reads as an anonymous pale lump from the camera the reader actually has. head down, the neck breaks the body's outline at one end and the animal has a *direction* — a field of them reads as a flock feeding across a hill rather than as a scatter of boulders, which matters here because the ground they are on is full of actual boulders. the lamb is the second silhouette at a second scale, and it costs one more draw call and nothing else.

they do not move. an instance matrix is baked once at build, and the alternative — a hundred animals re-posed every frame — is a per-frame cost for something a metre long in a frame that holds an island. what a sheep does take from the ground is a *tilt*: `TILT.footed` at 0.2, because an animal stands square to gravity but reads as leaning slightly into a slope, its legs being shorter uphill than down. at zero it hovers beside the bank rather than standing on it.

`scape:map --stats` grew a `grazing` line — flocks found against flocks asked, and the thinnest cover among them — because every way this goes wrong is invisible in a still: a farm whose search found nothing at all, a flock a third of the way into a wood, two flocks collapsed onto one hillside. and `--poses grazing` is the third instrument, for the reason `beacon` and `coast` were: a ewe is 1.4 m long, which is three pixels at the tour's default frame and nothing at all pulled out.

## the wall between the farm and the hill

five of the six islands now carry a head dyke: one drystone march running right round the high ground, with the farmstead outside it and the fell inside. it is the largest built thing on any of them — two hundred and eleven metres of it on the fell island against the twelve-metre hay meadow enclosure — and it is the first wall in this scape that encloses nothing. the other three wall *ground with a use*. this one divides.

the line is [`landscape/dyke.ts`](src/scene/landscape/dyke.ts), the stones are laid in [`landscape/dressing-enclosures.ts`](src/scene/landscape/dressing-enclosures.ts) beside the pasture's and the churchyard's, and the knobs are [`config-dyke.ts`](src/scene/config-dyke.ts).

**the line is found rather than drawn.** the search takes the island's own summit, picks a height a share of the way back down toward the farm, and walks outward on every one of ninety-six bearings until the ground drops through it. that is a contour, and a contour is what a hillside actually gives you to build along.

**the first crossing outward, not the last**, and that is the difference between a ring and a starfish. a contour on real ground is met again on every spur the hill has, so a walk that keeps the furthest crossing comes back with radii swinging from ten metres to fifty. the first crossing is the shape of the hill itself. six passes of `[1, 2, 1] / 4` round the ring then take the single-bearing spikes out of it — measured rather than guessed: at two passes the home island's line still swung fourteen metres between neighbours, and at twelve it had rounded into a circle that no longer touched the contour anywhere.

**a share of the island's own rise, not a height over the sea.** `dyke.headroom` is 0.38 of the way from the ground under the farmyard up to the summit. written as a height it would put the shield island's wall on the shore and the ridge island's on the cairn; written as a share, one number stands a dyke in the right place on a six-metre island and on a twenty-six-metre one.

**it stops rather than bends.** a wall that detours round a byre is a wall somebody surveyed. so every station that falls on ground the composition has already taken — the graded farmyard, the walled meadow and its own wall's width, the churchyard, the mill, the pool on the fell, the peat cutting — is simply not built, and the run picks up again on the far side. two more things bar it outright rather than merely claiming it: the beck's channel, because a wall across running water is a dam, and the ice, which is where `tarn.ts` and `peat.ts` already refuse to put anything.

that is why the readout carries two numbers. `scape:map --stats` reports **`Nm built of Mm`**, and the ratio is the finding: the circuit is a fact about the ground and moves only when the terrain does, while the built share moves whenever anything else steps onto the contour. a dyke whose circuit holds and whose built length has halved has been eaten by something — a churchyard that grew, an ice front that advanced — and none of that is visible in a still, because what changed is the wall that is no longer there.

**it opens where people already walk.** the dyke is the last thing the survey resolves, and the only one that reads the *paths*. every other search runs before the routes are traced and hands the tracer something to bend around; this one runs after them and bends around nothing. where a worn route or the cart track crosses the ring, three metres of wall comes out and a gate goes in — and where the crossing lands on ground that was never going to carry stone anyway, nothing is placed, because a gate into a gateway is not a gate. the home island gets one, the sound gets three, the ridge and the meadow get none.

the claim is a test rather than a screenshot: no standing run of wall crosses any route on any island, checked segment against segment. the crossing itself is bisected onto the ring rather than snapped to the nearest bearing — a leg that meets the wall obliquely, which is most of them, is a station or two out that way, and a gate a station out is a gate with a length of wall still standing across the path.

**`null` is an answer, and the shield is the island that gets it.** its contour at any headroom runs under the ice cap, and a drystone wall under a glacier is not a wall. told there is no ice, the same island walls itself — which is what the test asserts, so a later run that loses the shield's dyke for some *other* reason fails rather than passing quietly. the ridge island is the other near miss: below thirty metres of standing wall the thing on the hill is a sheepfold that has lost its shape, and it clears that by three.

**cost is vertices, not draws.** the whole ring merges into the steading's single hero geometry the way the pasture wall already does, so five hundred and fifteen metres of new wall is zero new draw calls. what it *is* is about forty thousand triangles of granite, which is more running stone than everything else in the scape put together — so the station spacing is a tier decision, `dykeSpacing`, from 0.64 m on ultra out to 0.98 m on minimal. the floor is set by the stones rather than by taste: a course is a rock about `height * 1.09` long, and a wall is only a pile that happens to be long, so spacing them further apart than a stone stops the run interlocking and draws a dotted line of boulders. the test states that as a fact about every tier.

## the mill on the shoulder

out on the exposed rise the farm never built on there is a post mill: a boarded buck on a single oak post, four stone piers and two crosstrees under it, a stair down the back that reaches the ground, and four common sails turning off the sea wind. the geometry is [`props/mill.ts`](src/scene/props/mill.ts), where it stands is [`landscape/mill.ts`](src/scene/landscape/mill.ts), and the wheel that turns is [`landscape/mill-sails.ts`](src/scene/landscape/mill-sails.ts).

**a mill is sited by a question the rest of the farm never asks: is there any wind here.** the yard search wants the flattest sheltered ground the island has and the pasture search wants high ground the farm is not already using — a mill wants neither of those, it wants the open shoulder. so `findMillSite` scores *prominence*: the ground's height less the mean of a ring of eight probes twenty-two metres out. the mean rather than the lowest of them, because a shoulder with one gully cutting into it is still a shoulder, and scoring it by the gully moves every mill on the coast back into the middle of its island.

**it is sited last, after the beck, and that is the finding this feature turned up.** every other search runs before `createCreek` and hands the water a disc to miss, which is the right order when the thing being sited cannot move. a mill *can* move — it is the one feature in the scape that could stand almost anywhere — so putting it in that queue meant the beck was routed around it, and the first working version moved a spring that had been on the same ridge for four runs and lengthened the course by fifteen metres. what does not negotiate goes first. the mill now takes the beck's own centreline as a line to keep off, at the trestle's footing plus a channel width.

**the trestle has to be on dry level ground; the sails do not.** the sweep is held clear of the field plots, the pasture and the cart track, but the wheel is allowed out past `landRadius` and over the water — a headland mill with a sail tip over the sea is what a headland mill looks like, and holding the whole eight-metre sweep inland is what stopped the smaller islands qualifying at all. what the *trestle* needs is a metre and a bit of level, measured as the spread of four probes at pier spacing, because four dry-laid piers tolerate a slope a barn's sill does not.

**`null` is an answer.** at the default seed the home and meadow islands each build one and the ridge island does not: every shoulder it has is too steep under a four-metre footing. `scape:map --stats` says so per island rather than leaving it to be noticed. `mill.prominence` is the switch — raise it past what the ground offers and the mills go, which is the same shape as every other absence in this scape and for the same reason.

**the wheel is the one part of a building here that cannot be merged.** everything else in the settlement is baked into one geometry at build; sails turn, so they are their own `InstancedMesh` with one instance per mill and one draw for the archipelago. its bounding sphere is *given* rather than derived, because three computes an instanced bound from the geometry at the identity and these hubs are three hundred metres apart — without it two of the three mills are culled from most poses. the rate is `mill.spin` scaled by `wind.strength`, so the knob that already says how hard it is blowing turns the wheel too, and a still day stops it with nothing else set. a stopped wheel writes no matrix and uploads no buffer.

**the hub is one number in two places, so it is one constant.** the windshaft is modelled into the mill and the wheel is placed by a different module entirely; `MILL_HUB_HEIGHT`, `MILL_HUB_REACH` and `MILL_SINK` are exported from the prop and read by both, and the test that says no sail tip reaches the ground is stated against those constants rather than against a screenshot.

## the chapel on the knoll

on a rise between the farm and the sea there is a chapel: a limewashed boarded nave with tarred corner boards, a stepped chancel with an east light over the altar, and a bell tower with an open belfry and a shingled spire — ten metres to the iron cross on top of it. round it is a drystone wall with a gate in it, and inside that twelve leaning markers, half granite slabs and half wrought iron crosses. the geometry is [`props/chapel.ts`](src/scene/props/chapel.ts), where it stands is [`landscape/chapel.ts`](src/scene/landscape/chapel.ts), and the walls and the graves are raised in [`landscape/dressing-enclosures.ts`](src/scene/landscape/dressing-enclosures.ts).

**it is the only white building in the scape, and that is the point of it.** the steading is falu red because falu red is what a farm paints the buildings it walks past every day; the meadow barn is bare because nobody paints a hay store. a chapel is the one thing a coast this poor puts limewash on — so from the far zoom, where the farmstead is a red smudge and the pasture is a grey one, the chapel is the thing the eye lands on. the `grime` pass every other prop is merged with is nearly off here for the same reason: everything else in the kit is darkened toward its base because everything else is worked.

**a chapel is sited by two questions that pull against each other.** the mill wants the open shoulder and pays for it in distance from the farm — `findMillSite` scores prominence and subtracts nothing. a chapel wants to be *seen*, which is the same rise, and to be *walked to* on a winter morning, which is not. so `findChapelSite` is the mill's search with the sign of the distance term flipped, plus one rule the mill has no use for: `chapel.reach` metres from the yard is a refusal rather than a penalty. a knoll at the far end of the island is a fine mill site and a useless church, and scoring it down merely makes it lose to a better one — refusing it is what says nobody carries a coffin up a headland.

**the socle is a foundation, not a stilt.** the mill tolerates 1.3 m of fall across its footing because a post mill is four dry-laid piers that can be packed level. a chapel is a continuous granite course, so the search refuses ground that falls more than 0.9 m across half the nave's length — which is the same number as `PLINTH_REACH` in the dressing, seen from the other end: that one decides how much fall a foundation will bridge, and this one refuses the ground that would need more. the chapel is also the only outlying building that is *plopped* rather than merged, for exactly that reason: the mill and the lighthouse are happy baked at one height, and a nave baked at one height shows daylight under a gable.

**the door is in the west face, and no other building in the kit is.** everything else here is modelled fronted on local `+z`, which is what `yawAlong` and `faceToward` assume. a chapel is entered up its axis, so the tower and the door are on local `-x` — and `chapelYaw(bearing) = π - bearing` is the rotation that turns *that* face toward the farm. it is a quarter turn and a reflection away from `yawAlong`, so feeding a chapel to the helper every other prop uses stands the church broadside to the path worn to its door. the same function resolves the standing the dressing raises it on and the standing `windows.ts` carries each pane out through, because a second copy of it is a second chance to get the sign wrong — and a sign wrong there is lamplight on the inside of a wall.

**the churchyard is the pasture wall's twin, and now they are one function.** both are a ring of drystone stations opened by `layout.pastureGateway` degrees on one bearing, built as a single hero geometry, reserved against so the scatter does not seed a spruce through the wall, with a gate standing across the gap. that seam is what [`dressing-enclosures.ts`](src/scene/landscape/dressing-enclosures.ts) is: the churchyard pushed `dressing.ts` past the 666-line ceiling, and the honest split was not "move the new thing out" but "the walled ground was always one idea".

**a chapel is walked to; it is nothing else's landmark.** a field's gate is cut toward the nearest *anchor* — the neighbour the network is going to join it to — and naming the church before the gates were cut turned one of them round to face it. that moved the field's only leg onto the cart track, where the tracer correctly refuses to wear a second line beside the road, and left the field with no way in. the waypoint joins the list after the gates are cut. `footpath.test.ts` is what caught it, from the claim it already made: the tracer may drop a leg, but not the *last* leg to somewhere.

**it is measured against the land, not the sea beside it.** `prominenceAt` averages a ring twenty-two metres out and subtracts, which is the right question inland and the wrong one anywhere near a coast this ragged: half that ring is water, the seabed is nine metres down, and every point on every shoreline reads as a hill. the first cut duly sited the chapel on a tideline spit — scored at 3.95 m of prominence — with eight of its fourteen graves in the sea. `landProminenceAt` hands a probe that lands on water the candidate's own level, so it neither raises the score nor lowers it. the mill still reads the raw ground on purpose: a headland is where a mill goes, and the drop is its fetch.

**the markers all face the same way.** each is raised on the *chapel's* yaw rather than on its own bearing from the middle — a ring of stones turned to face outward reads as a stone circle, and a churchyard reads as a churchyard precisely because the rows agree. they are laid on two arcs in the band between the building's footing and the wall, and the arcs start `APPROACH` radians clear of the gateway, so the walk from the gate to the door is not over the plots. one builder rather than two props, with the seed picking a slab or a cross: a yard of nothing but slabs is a rockery, and one of nothing but crosses is a decal repeated twelve times.

**`null` is an answer, the way it is for the mill.** at the default seed five of the six islands build one and the ridge does not — nothing inside `chapel.reach` of its farm stands proud enough or lies level enough. `scape:map --stats` reports the site, its prominence and its distance from the yard, or says which of those it could not find.

## the smokehouse above the harbour

a few paces up the bank from the boats there is a smokehouse: a squat log hut on a granite socle, roofed in sod rather than shingle, with a cowl on the ridge that the smoke leaves through and a stack of alder billets against its blind gable. the geometry is [`props/smokehouse.ts`](src/scene/props/smokehouse.ts), where it stands is [`landscape/smokehouse.ts`](src/scene/landscape/smokehouse.ts), and the plume is the hearth system's, unchanged.

**it is the one building on the island sited against the harbour rather than against the farm.** the yard is found by shelter, the pasture by unused height, the mill by wind, the chapel by a rise near the farm. a smokehouse is where the catch is landed, so its search is a ring sweep out from the harbour bank — the shortest search in the scape, and the only one with no landscape term in it at all. it scores two things: nearness to the bank, and how level the ground is. every term it does *not* have is a term that cannot pull it up the hill away from the boats.

**no bearing is privileged and the farmyard is not fenced off.** the sweep goes the whole way round the bank and the freeboard test throws out the half of it that is water, which is the same answer a landward half-plane would give on a straight coast and a better one in a cove, where "behind the bank" is not a direction. and the yard is left open on purpose: `findBank` walks outward *from the yard*, so the harbour bank is by construction the nearest water to the farm, and on a compact island the shore and the bottom of the farmyard are the same few metres of ground. a rule that kept the hut off the yard's graded shelf took the home island's smokehouse away with it.

**it is a shore building, and its standards are its neighbours' rather than the chapel's.** the boathouse's deck sits at the waterline plus five centimetres and the net rack asks for half a metre; `smokehouse.freeboard` asks for 0.6. demanding the chapel's two and a half metres here reads as caution and is really a refusal — at 1.4 m no bank in the archipelago qualified and every island came back with nothing. the gate that actually bites is the fall across the footing: a shore bank is the steepest ground anything here is built on, and the home island's harbour shelves at about a metre in four for seventeen metres before a socle can stand on it.

**a footing and a clearing are different questions.** the harbour's arrangement moved out of the dressing and into [`landscape/landing.ts`](src/scene/landscape/landing.ts) when a third thing needed to know where the boathouse and the net rack ended up, and splitting in two came with it. the *footing* is the ground the thing itself stands on and is what another building has to miss; the *clearing* is the wider ground kept free of scatter so a spruce is not seeded through the slipway. reading the clearing as a footing is not a conservative mistake but a disabling one: the boathouse's eight metres plus a hut's own footing walled off every bearing within nine metres of the bank, and the search came back `null` on all five islands.

**it is plopped, not merged, for the chapel's reason.** a shore bank slopes and a merged geometry is baked at build time at one height. the socle takes up what is left of the fall the search already refused to exceed. it costs one draw per island against the same material, which is what the five farmstead buildings already cost and for the same reason.

**and it is walked to.** the door is on local `+z` like every building but the chapel, so `faceToward` turns it at the water and `doorstepOf` finds the place the network is worn to — no yaw helper of its own. adding a third outlying place is also what finally took the positional `['landing', 'harbour']` name list out of `network.ts`: a waypoint whose name came from its index in an array is a waypoint that gets renamed `shore-2` the moment anything is added beside it.

## the pier out to deep water

alongside the boathouse in three of the six harbours, a trestle walks out into the water: two driven piles to a bent, three metres to a bay, one level deck of sawn boards, a bollard on each side of the head and a ladder over the edge. where the line goes is [`landscape/pier.ts`](src/scene/landscape/pier.ts), the timber is [`props/pier.ts`](src/scene/props/pier.ts), and where it is rooted comes from the same [`landscape/landing.ts`](src/scene/landscape/landing.ts) that already knew where the shed and the net rack stood.

**it is the first thing in the settlement sited by the bottom rather than by the ground.** everything the harbour had stops at the waterline, and all of it is sited by one question — where does the ground break the surface. the jetty is seven metres of deck on six short piles; the boathouse hangs its floor over the shallows on a slipway. that is the right question for a rowing boat and the wrong one for anything with a keel, and a coast whose whole economy is the sea had nowhere for one to come alongside. so the pier asks about the water instead, and it asks three times.

**where does the water start.** the run is rooted a shed's footing and a working gap along the bank from the boathouse, because a trestle on the shed's own centreline is a deck through its roof and out over the slipway. but a bank is a point on a curve, and five metres along that curve is inland as often as it is wet. so the root is *seated*: the search walks each bearing until the ground goes under, up to ten metres, and starts the pier there.

**where does the shelf end.** a pile is driven, and past `pier.piled` of water there is no driving one, so the trestle is carried out bent by bent while the bed stays inside it and the last bent that stood is the head. **on this archipelago every pier that gets built comes out at the three-bay minimum**, and that is a fact about the coast rather than a coincidence: these shores are rock, and the bottom goes from boot-deep to twelve metres of open sound inside a couple of bays. the length is measured rather than authored — a shelving bank would take the full twenty-seven metres `pier.reach` allows — and on this seed the ground has the same answer everywhere it has one at all.

**is there anywhere to go from it.** the rule that halves the count, and the one no picture makes: a run that stays wet the whole way has not necessarily gone *out*. the first cut of this had no offing test, and the home island's pier crossed its harbour cove and stopped three metres short of the far shore — a pier in every still and an unfinished bridge to anyone looking at the water past it. so the head needs `pier.offing` metres of navigable water still ahead of it on the same bearing, measured at `boats.clearance` rather than at the berth depth: a berth is where a hull lies still and the offing is where it is under way.

**`null` is an answer, the way it is for the mill, the chapel, the smokehouse and the croft — and here it is half the finding.** three islands build one and three do not, and the three refusals are all the same shape: **a harbour is sited for shelter, and the most sheltered cove on a coast is often the one with no way out of it.** the home island's is an enclosed shallow bay; the sound's is dug into a fjord basin whose sill is a metre down and whose floor is sixteen. there is no switch beside `berth`, `piled` and `offing`. `scape:map --stats` reports the head, the run, the bent count and the depth under the boat, or says no bearing found a berth with a way out of it, stamps the head `P`, and carries the run and the berth on every island's summary line.

**the landing bank is the better-looking site and it is the wrong one.** every landing in the survey is *proved* to reach open water — `findLanding` accepts a bearing only when `reachesOpenSea` finds a boat-width corridor submerged all the way out of the island's radius — so rooting the pier there gives all six islands one, with runs from nine metres to twenty-seven. it is also the **port**: every ferry in the archipelago enters the water at a landing. a trestle beside one stands in the fairway, and both hands of the jetty fail differently — on the side the water entry is laid out to, the router came back `no water-only route joins two island jetties`, and on the other the nearest leg passed within 0.1 m of a pile at every reach down to twelve metres. teaching the router to go round it is a change to the boat network rather than to the settlement, and it is the follow-up rather than this run. the harbour is the cove nothing is routed to, which is exactly why it is the one to build on: the nearest ferry leg to any pile in the archipelago is 5.0 m, against a hull radius of 1.85 m and a deck half-width of 1.2 m, and `pier.test.ts` measures it rather than assuming it.

**it is neither a prop nor a plop.** every builder in `props/index.ts` is a pure `(rng, palette)` factory whose result is a fixed shape standing on `y = 0`; a pier is a length the shelf chose, with every pile cut to the bed under its own bent, so it takes the shape `buildFenceRun` and `buildStoneWallRun` already took — a parametric run in world coordinates handed straight to the merged hero draw. **it costs no draw call on any tier.** what `quality.pierBoards` buys is the deck's board pitch, from 0.9 a metre on `minimal` to two on `ultra`; the piles, the stringers, the bollards and the ladder are the same on all four, because an island whose harbour changed shape with the hardware is worse than one planked coarsely.

**the deck is level and the piles are not.** that is the whole reading of a trestle: piles of one length following the bottom down would be a ramp into the sea, and a deck that followed the bed would be the same mistake seen from the other end. both look plausible in a still at the far zoom, which is why `props/pier.test.ts` states them as facts about the vertices. the deck is solved against *mean* water like the jetty, the freeboard and the littoral band, so it clears the spring high water the tide reaches rather than moving twice a day.

## the trap the ebb leaves full

on the other hand of the home island's harbour from the boathouse, a low wall of wrack-stained stone runs fourteen metres out across the flat and ends in a ring four metres across with a gap in one side of it. at high water the sea is over the top of it. at low water the flat is drained, the wall is standing three quarters of a metre clear of it, and there is still water inside the ring. it is a fish weir, and it is the oldest thing anyone on this coast has built. the search is [`landscape/weir.ts`](src/scene/landscape/weir.ts), the stone is [`props/weir.ts`](src/scene/props/weir.ts), the knobs are [`config-weir.ts`](src/scene/config-weir.ts), and it is raised beside the trestle in [`landscape/dressing-harbour.ts`](src/scene/landscape/dressing-harbour.ts).

**it is the first thing in the settlement that is built for the sea to take away and give back.** everything else on this waterfront answers one question — where does the ground break the surface — and answers it once. the jetty stops at the waterline; the boathouse hangs its floor over it; the pier walks out past it to a berth. a trap is built in the one band where that question has two answers, the ground that is dry at low water and under it at high, and the whole structure is a way of spending the difference. the flood covers the wall and the fish come in over it; the ebb takes the water back out from under them and leaves them in the pound.

**`tide.range` is the switch, and there is no boolean beside it.** the band is half the spring range either side of mean water: above it the ground never covers and a wall there is a wall on a beach; below it the ground never drains and the pound behind the wall never empties. a tideless coast has a band of zero width, no bearing off any bank has a station in it, and every island comes back `null`. that is the correct answer for a sea that does not move rather than a degenerate case to guard against — a weir *is* a tide, built in stone.

**it is the pier's complement, and on this seed that is literal.** the trestle needs the shelf to fall away to a berth with a way out of it, and three islands in six have one. the trap needs the exact opposite: water so shallow for so far that it dries. the one coast in the archipelago that has that is the home island's harbour — the enclosed shallow bay `landscape/pier.ts` refuses, in the passage above, on the grounds that a run across it would be an unfinished bridge. the cove with no way out of it is the cove worth trapping, and `weir.test.ts` states that as a fact rather than as a coincidence: the islands that lay one are the islands that build no pier.

**the search asks three things and every one of them is about the band rather than about the depth.** where does the flat *start* — the root is seated at the first ground along the bearing that is in the band at all, because the wall is rooted a shed's footing along the bank and a bank is a point on a curve. how far does the flat *go* — the leader is carried out while the bed stays inside the band and stops the moment it leaves, in either direction, because water that never drains and ground that never covers are the same finding. will the flat *hold a pound* — the ring is set at the head and drawn in from `weir.pound` until the whole of it lies in the band too, and if it has to come in past `weir.least` the leader is pulled back a bay and the ring tried again.

**the leader is carried as far out as it can be, which is the opposite of the pier's rule.** a trestle is turned as little as the coast allows, because it belongs to the harbour it serves and a deck turned sixty degrees off its own cove is a deck pointing down the shore. a weir belongs to the *flat*, so the sweep is allowed eighty degrees either side, the pound is set at the seaward end of whatever it finds, and the score is the pound rather than the leader — a trap is judged by what it holds, and the wall is only how the fish get there. on the home island that comes out at thirty degrees off the harbour's bearing, fourteen metres of leader and the full four-metre ring.

**the gap is the mechanism and it is one number.** a closed ring is a tank: the flood fills it, the ebb empties it, and nothing that swam in is any worse off. `weir.mouth` leaves ninety degrees of the circle open, facing back down the leader, so a fish running off the wall on the ebb meets the opening side-on and then cannot find it again from the inside. at 0 the ring closes and the trap stops being one.

**no picture of it at one hour is worth anything.** this is the only structure in the settlement that is not there all day, so the poses are a *pair* — `weir-low` and `weir-high` are the identical frame at the low and the high of one spring tide, using the two hours the haul-out already solved. a wall the tide never covers and a wall that never shows are both two identical pictures, and that is the failure this set is built to catch. `scape:map --stats` carries the other half: the leader, the pound, the turn, and `standing`, which is metres of crest over low springs and the one figure that is true at every state of the tide.

**the stone is `buildStoneWallRun`, unchanged.** a weir is a drystone wall that happens to be underwater half the time — laid course on course on whatever the bed does, exactly the way the head dyke is laid on whatever the hill does — so the builder is shared and the only thing passed in is what grows on it: wrack and shingle rather than lichen and dry granite. what is new here is the wattle. a trap of loose stone alone leaks fish at every joint, so the pound is staked, and those stakes are the whole silhouette at any distance: a bare ring a third of a metre high reads as a stain on the water, and a ring with a fence standing out of it reads as something somebody built. `quality.weirStakes` is the only tier handle, and it is allowed to reach zero — a ring of stone with no stakes in it is a *ruin*, which is a graceful absence rather than a broken-looking cheap weir. the stonework itself follows `quality.dykeSpacing`, because the argument about station spacing against stone length is the same argument on the flat as it is on the hill.

**it costs no draw call on any tier**, like the trestle beside it: both are parametric runs in world coordinates handed straight to the steading's one merged hero geometry. every station on both runs is reserved against the scatter, for a sharper version of the reason the boathouse is — the littoral band seeds wrack and driftwood along precisely the depth the weir stands in, so the one structure on this coast built *in* the wrack line would otherwise have bladderwrack growing out of its own crest.

**the waterfront moved out of `dressing.ts`, and that was overdue rather than caused by this.** the shed, the rack, the trestle and now the trap are four things raised in a fixed order off one bank, with the two water runs rooted a fixed offset either side of the shed's own line, and they were four nested closures in a module already at the 666-line ceiling. [`dressing-harbour.ts`](src/scene/landscape/dressing-harbour.ts) is the same seam `dressing-enclosures.ts` cut for the walled ground: a subject, moved whole.

## the light on the outer rock

on the furthest skerry the ring has, there is a lighthouse: a battered stone tower with a painted band round its middle, a corbelled gallery with an iron rail, a glazed lantern room, and a cap with a vent finial on it. after dark the lamp comes up and the optic turns, sweeping two beams over the water on the desktop tier and three on ultra. the geometry is [`props/beacon.ts`](src/scene/props/beacon.ts), where it stands is [`landscape/beacon.ts`](src/scene/landscape/beacon.ts), and the light itself is [`scene/beacon.ts`](src/scene/beacon.ts).

**a seamark is sited by the one question no other search here asks: what is the last thing a boat passes.** the yard wants shelter, the pasture wants unused height, the mill wants wind. this wants *reach* — distance from the island's own centre — and everything else it needs is a threshold rather than a preference: `beacon.minRock` metres of islet radius to hold masonry, `beacon.freeboard` metres of rock between the plinth and the water. at the default seed that puts it on isle 5, the substantial north-eastern outlier, 74.7 m out with 6.69 m of freeboard.

**the outermost rock is not automatically the one that gets it.** two skerries stand further out than the chosen islet and neither could hold a tower: one is under the radius, and one is broad enough on paper but has water inside the footing once its own coast warp is applied. so the footing is *probed* — eight bearings at `BEACON_FOOTING`, all of which have to come back dry — rather than inferred from the islet's authored radius. the test in `landscape/beacon.test.ts` states that as a fact about the ground: every rock further out fails on radius, on freeboard, or on a wet footing.

**the crown is searched for, not assumed at the centre.** an islet carries the same detail fbm the mainland does, so its high point is a metre or two off the middle of its disc. six probes at 30% of the radius find it, which is what keeps the gallery clear of the rock behind it.

**the tower is eleven and a half metres, and that is a composition decision rather than a modelling error.** a real coastal light is thirty; at this scale, where a farmhouse is five metres and the whole island is 196, thirty metres reads as a chimney stack dropped into a model village. eleven and a half makes it the tallest thing in the archipelago without making it the only thing in it. the shaft is five courses rather than one tapered cylinder, because a lighthouse wall is *battered* — the taper steepens toward the foot — and one cone from foot to gallery is a silo.

**the tower is merged, the light cannot be.** the masonry goes into the same merged settlement draw as the mill and the boathouse. the optic turns, so it is its own `InstancedMesh` with one instance per lantern and one draw for the archipelago, and its bounding sphere is *given* for the reason the sails' is.

**a beam is two crossed fans, not a cone**, and that is the finding this run turned up. the first version was a five-sided cone at a flat tint, and it photographed as a plank of cream-coloured timber: a cone's surface is all silhouette and no axis, so nothing about it gets brighter toward the middle, and additive blending saturated the whole shape into a solid slab. two ruled fans crossed at right angles have a middle — they are brightest where they intersect, which is the axis — and the colour is graded per *vertex* down the length and out to both edges, so the beam dies into the night at `beacon.beamReach` instead of ending in an edge. both grades are deliberately gentle: a steep one across the width leaves a bright wire with nothing either side of it, which is a laser rather than a lantern. the material writes no depth and takes no fog, because fog would mix a beam toward the fog colour and then *add* it, which puts a grey cone in a hazy sky.

**brightness is most of whether it reads as light at all.** the same geometry at `beacon.lamp` 0.62 is a solid shape and at 0.34 is a glow (now `beacon.lamp` 0.358 × `windows.glow` 0.95: the lamp is a share of the lamps row), because additive fill over near-black water saturates long before it looks bright. that is why the default is low and the slider goes to 2.

**the bloom was never handed the lamp.** the material carries a note saying the haze around the light is the bloom's business rather than the mesh's, which was the
right intent and did not happen: measured at the same pose with `look.bloom` (now the camera row, `look.lens`) on and off, **not one pixel of three hundred thousand differed by more than two levels**.
the arithmetic says why. the optic's warm white is `#ffdca8`, about 0.76 in linear luminance, and `beacon.lamp` opens it at 0.34 — so the frame saw about 0.26
against a bloom threshold of 0.94, a quarter of what it needed, and no combination of the existing knobs could get it there.

**so the lamp is overdriven above white, and the threshold does the rest.** `beacon.glow` scales the optic's *material* colour, because `bakeFacetColors` clamps a
vertex colour to 0..1 — right for an albedo, wrong for a light. scaling multiplies through the grade the geometry already bakes, so the core crosses the threshold
first and only the base of each blade follows it over; the far end stays under and dies into the night as before. after: 855 pixels change with the bloom on, by up
to 45 levels. it is gated on a tier that *has* a bloom, so on mobile the lamp is left exactly as it was rather than clipped to a white dot — which is why the tour,
which pins mobile, still reads `same` on all six poses. no new pass, no new geometry, the same 158 draw calls.

**the lamp answers to `1 - day`, not to `dark`.** `dark` is the deeper threshold, the one the stars come out at — and a light is lit long before that, from the moment the sun is off the water. it also means a midsummer midnight at this latitude, which has no day in it and no dark either, has the lamp burning. squared, so it comes up through dusk rather than switching on.

**it is mounted after the atmosphere, because that is where the day is resolved.** the landscape publishes `lanternHubs` — where every lamp is, in world space, lifted by `LANTERN_HEIGHT` and sunk by `BEACON_SINK`, both read from the prop rather than defaulted — and the light layer consumes them. a module mounted before the atmosphere reads the hour it was on the previous frame.

**the plinth is a zone as well as a claim.** the placement solver keeps trees, saplings, erratics and cairns off the light's footing, but ground cover never asks the solver anything — measured, the first version had grass and heather growing up through the masonry, one tuft 0.4 m from the tower's centre. `onBeacon` joins the yard, the track, the paths, the plots and the pasture in the `clear` test, which is the one place that question is asked.

**while the sun is up the system is not drawn at all**, rather than drawn at zero opacity: a transparent mesh still costs a sorted draw, and the beams are most of a hundred metres of fill. `quality.beaconBlades` is the tier's answer and 0 is a graceful absence — the lantern still glows, it simply throws nothing, which is a fixed harbour lamp rather than a broken sweeping one. `beacon.turn` is turns per minute and 0 stops the sweep where it stands, which is what puts it in `STILL` and lets a capture be taken twice the same way.

## the croft on the outer isle

on the nearest rock to the harbour that the light is not already standing on, somebody lives. the croft is a boarded, tarred hut on a course of dry-laid stone, roofed in turf like the smokehouse, with a stone flue standing through the ridge, two small windows and a pair of oars leaned against its blind gable. the geometry is [`props/croft.ts`](src/scene/props/croft.ts), where it stands is [`landscape/croft.ts`](src/scene/landscape/croft.ts), and both the plume and the lamplight are the systems that already existed.

**it is the first building in the archipelago that is not on an island.** everything built before it answers to a steading: the five farmstead buildings are arranged around the yard, the smokehouse to the harbour behind it, the chapel to a knoll within walking distance, the mill to a shoulder with wind on it. the croft answers to the *fishing*, which is offshore — so it stands out in the ring with no path to it, reached the way the seamark is, by boat. nothing ashore is routed to it and it is handed to nothing as an obstacle, for exactly the reason the lighthouse is not.

**the two offshore searches want opposite things out of the same list of rocks, which is why they are two searches.** `beacon.ts` scores *reach*: a light goes on the last thing a boat passes, so further out is better and nothing else counts. a croft is somewhere you row home from in the dark, so what it scores is the shortness of that row — measured from the harbour bank rather than from the island's centre — and the rock the light is already on is struck off the list before anything is measured. their two footings do not both fit on anything in this ring, and a tower and a hut on one rock is a hamlet.

**every candidate islet is searched, not only the nearest one.** the obvious shape — pick the closest qualifying rock, then look for ground on it — loses the croft entirely whenever that rock happens to be a dome with no flat on it, which is most of them. so the row home is a *term in the score* rather than a gate, and the sweep runs over the crown of every islet that clears `croft.minIsle`. only the inner 42% of a radius is walked: an islet is a dome with a warped coast, so its outer third is the part that shelves into the water, and a hut sited there fails the freeboard test on most seeds and stands on a lucky ledge on the rest.

**it is merged rather than plopped, and that is what made `mergedFloor` necessary.** an islet is a dome a few metres across; a plopped foundation would cut a shelf into most of one. so the croft is baked into the same merged settlement draw as the mill and the lighthouse, translated once to `heightAt(x, z)` less its own sink — and its own 0.32 m of dry-laid stone takes up the fall the site search already refused to exceed, which is why `croft.freeboard` is stricter than the smokehouse's and the fall it tolerates is looser than nothing.

that difference is not cosmetic. [`fixtures.ts`](src/scene/landscape/fixtures.ts) had exactly one rule for where a building's `y = 0` ended up — the *highest* ground under its footprint, less a plop sink — because until now every building carrying a chimney or a pane was plopped. a merged building on a shelving rock sits at the ground under its origin instead, and the two answers differ by the whole fall across the site. left on the default, the croft's flue and both its windows would hang a third of a metre off the building they belong to. `floorUnder` and `mergedFloor` are now the two rules, named as two rules.

**it is glazed on two different walls on purpose.** the camera is a fixed dimetric heading the reader can spin, so a hut with glass in one wall shows a blank end from half of them — and this is the only glass in the archipelago that is not part of a farm or a chapel. whether a lamp is burning behind either pane is the same occupancy roll every other window takes, and at the default seed both of the croft's come up dark: a hut whose people are ashore, not a weight to retune. one pane beside the door, one in the seaward gable, and `props/timber.test.ts` states for this building what it states for the other four: at the middle of every published pane, the outermost surface of the geometry is its glass. the oars are stood against the *chimney* gable rather than the glazed one for that reason and no other.

**`null` is an answer, the way it is for the mill, the chapel and the smokehouse.** only the home island has a ring of islets at all — `terrain.isles` is empty on the other four — so five of the six landmasses have no croft and that is the ordinary outcome rather than the exceptional one. raising `croft.minIsle` past the largest free rock is the supported way to take it back out of the scape; there is no separate switch, for the same reason nothing else here has one. `scape:map --stats` reports the rock, its freeboard and the row home, or says which of those it could not find, and stamps it `C`.

## the boat harbour

a boathouse stands in the next cove along from the landing, a net rack dries gear on the bank behind it, and stakes are driven into the shallows off both.

**the boathouse is anchored to the water, not to the ground.** the five farmstead buildings are `Ploppable`s that level a floor and grow a foundation down onto the terrain — do that here and the foundation buries the one part that has to be open, the mouth and the slipway running out of it under the surface. so it is placed at the waterline the way the jetty is, on its own piles, and pushed a little seaward so the back of the shed cuts into the slope the way a real one is dug in. being a hero prop it merges into the steading geometry, so the whole harbour costs no draw call at all.

**a stake belongs to whoever drove it.** the mooring posts are the one scattered prop with a *placement* rule rather than a terrain rule: shallows, but only within thirty metres of the harbour. scattered on depth alone they would ring every islet in the archipelago, which says the opposite of what a harbour says.

## the gulls

over every harbour mouth in the archipelago, over the rock the light stands on, and off every bird cliff the sea cut, a flock wheels. where a flock can hang is [`landscape/colony.ts`](src/scene/landscape/colony.ts); the birds themselves are [`scene/birds.ts`](src/scene/birds.ts).

**a colony is sited by a ring, not by a point.** the obvious version walks one step seaward off the bank, finds deep water, and puts the flock there — and half the circle is then over the beach, because a centre over water is a different claim from a *ring* clear of the land. every candidate is tested all the way round before it is accepted, at one bearing every metre and a half rather than at a fixed count of them: sixteen bearings around a ring the width of a harbour mouth is four metres between samples, which steps clean over a skerry. the test in `colony.test.ts` states it as a fact about the ground — sixty-four bearings on every ring, all of them under the waterline.

**the widest ring the coast will hold, not the first that fits.** the first candidate that fits anything at all is a step off a warped shore, where the ring is squeezed to nine metres and sixty birds fly through each other; a few metres further out the bay opens and the same flock has room to be a wheel. so the search keeps the best and only lets distance break a tie, which is the difference between a flock and a clot. at the default seed three of the four colonies get the full 28 m they asked for, and the home island's own harbour — the most enclosed bank in the archipelago — gets 24.1 m.

**two anchors per island, and no fallback.** the harbour it lands its boats at, and the outer rock it built its light on — the two places on a coast a gull has a reason to be. an island with neither contributes nothing, and a bank with no room for even a reduced ring loses its flock rather than having one dropped somewhere arbitrary. `scape:map --stats` prints `gulls 4/4 colonies` with every centre and radius, because a flock is four pixels wide at the default pose and a missing one is invisible in a still.

**a bird is eight vertices, and there is no body in it.** two wing quads meeting at a shoulder whose chord is 22% of the wingspan either side, which from the only angle this camera has *is* the body. everything else — the bearing round the ring, the bank into the turn, the sweep of the wing, the beat — happens in the vertex stage from two accumulating scalars, so the whole archipelago's birdlife is one draw call off one static buffer with nothing uploaded per frame.

**the rates are quantised for the same reason the rain's are.** one scalar accumulates radians and every bird reads it at its own rate, so it has to be wrapped or it grows into a float that can no longer resolve a degree. wrapping is only invisible if every bird lands back on the bearing it started on, which needs `wrap × rate` to be a whole number of turns for *every* rate in the buffer — impossible with a continuous spread. five rates a fifth apart, wrapped at five turns, satisfies all of them at once.

**banking is what makes a ring read as a wheel.** from above, a level bird and a banked one differ only in how much wing you can see, so a flock of level birds is a ring of cardboard however well each one is shaped. the wing plane is rolled a third of a radian into the turn, and the sign comes off the bird's own rate, so a colony that circles the other way banks the other way without a second attribute.

**a gull is one colour.** the grey back is that white at 55% and the black tips are it at 16%, the way the star field carries one colour and takes its warm end from the scape's own dusk. three palette entries would be three things to keep in one family by hand, and the first retune is when they stop being in one.

**the one place the birds are sized against the frame.** a capture is five hundred pixels tall and the default pose is five hundred metres of sea, so a metre is a pixel and an honest 1.6 m wingspan is a pixel and a half — which is not a bird, it is grain, and the film grain on top of it makes sure of that. so the wingspan has a floor at 1.8% of the view: below about ninety metres of view the floor stops binding and a gull is exactly as wide as the config says, and above it the bird holds a legible mark the way a chart holds a symbol however far out it is drawn. everything else about them — the ceiling, the ring, the bob — stays in metres and stays there when the world or the camera grows.

**they are down at night, and mostly down in a squall.** `birdsAloft` is the whole rule: the daylight fades them in through dusk and out again, and `weather.fall` keeps seven tenths of what is left on the water. neither threshold is a knob — a gull's working day is a fact about the light rather than a thing to tune — and `birds.flight` is the one strength that scales all of it, including to nothing. that is also why the tour's `night` and `winter` poses read `same`: at 68° north the midwinter pose is a polar night, and there are no birds up in it.

## the smoke over the farmsteads

every holding in the archipelago keeps three fires — the farmhouse's brick chimney, the sauna's iron flue and the cowl on the smokehouse down at the harbour — and the home island keeps a fourth, the croft's stone flue out on the islets. every one of them smokes. the last two are conditional where the first two are not, and that is a fact about the ground rather than about the buildings: a harbour with no dry bank behind it has no smokehouse to smoke, and a ring with no free rock in it has nobody living out there. where the stacks stand is [`landscape/hearths.ts`](src/scene/landscape/hearths.ts); the plume that rises out of them is [`scene/hearth.ts`](src/scene/hearth.ts).

**the mouth is the prop's own answer, not a second copy of it.** `FARMHOUSE_CHIMNEY` and `SAUNA_FLUE` are exported from [`props/buildings.ts`](src/scene/props/buildings.ts) and the masonry is placed *from* them — the cap course sits at `mouth.y - thickness/2` rather than beside a repeated `-2.6`. the same seam the lantern hubs and the mill's wheels are on, and for the same reason: two numbers for where a chimney is, is a plume hanging beside its own brick the first time either moves.

**the floor is approximated, and it says so.** a building is levelled onto the *highest* ground under its own footprint, and the footprint does not exist until the geometry has been built — which happens in the dressing, on a tier that may not build it at all. so the four corners of the standing's claim are probed and the high one taken, which is the same rule applied to a square rather than to an outline. on a yard the layout has already flattened the two agree to a few centimetres. `scape:map --stats` prints `hearths 15  lowest mouth 4.3m over the ground`, and anything under about three metres there means a stack has been placed against a floor it does not stand on.

**the rotation sign is the trap.** a chimney stands 2.6 m off the middle of the ridge, so the offset has to be carried through the same `rotateY` the building is raised with — local `+x` to `(cos θ, -sin θ)`, the convention `steading.ts` faces every door by. the mirrored version looks correct on every seed where a farmhouse happens to face square and puts the smoke out of the gable end on the rest, which is why `hearth.test.ts` states it as a fact: every stack is within its own standing's radius plus a metre.

**a column is a queue, not a crowd.** each puff takes a fixed slot along one shared climb — `fract(slot + cycle)` — so the count buys *continuity* rather than reach, and only the character of a puff comes out of the rng. a slot drawn randomly leaves gaps the eye reads as a fire going out and coming back. the whole archipelago's smoke is one draw call off one static buffer, four vertices a puff, with two scalars advancing it and nothing uploaded per frame.

**the billboard is built in view space, not about the vertical axis.** the camera's yaw is a live control, and a puff billboarded about `y` shears visibly as the scape is turned. offsetting the quad in view space faces it squarely at any heading and at any tilt, which is the one thing a puff of smoke has to do to read as round.

**the wind is a response, not a rate.** `hearth.drag` is dimensionless and multiplies the scape's one wind, exactly the way `CLOUD_DRAG` does, so a gust leans the plumes at the same instant it bends the grass. the lean goes as the *square* of the age, because a puff keeps whatever the wind has already given it and is given more every second; linear drift reads as a rigid tilted stick. the wander across the wind is carried by `wind.travel`, so it stops dead when the wind does.

**the raggedness is shape, not motion.** a fixed lateral offset per puff, carried by nothing and surviving a capture with every speed in the scape at zero. without it a windless still is a perfect cone of evenly growing discs, which is what a plume looks like only in a diagram.

**smoke is a body, and it thins.** a puff is a soft ball: its optical depth is the squared chord, divided by how far the puff has opened (the same smoke over a wider column) and torn by two octaves of noise that bite deeper with age. depth becomes opacity by the clouds' own law (`opticalCover`), and depths add, so `puffDepth` gives the same column on every tier. it is lit by the key, under the front's veil, on the side that faces the sun and by the dome on the other.

**one winter, not two.** how hard the fires are banked reads `season.growth` — the same instant of the year the grass is withered by — rather than carrying a winter curve of its own. `hearth.smoke × (1 + hearth.winter × cold)`, clamped at a fully opaque plume, and the authored tuning holds midwinter at 0.99 so the clamp is a guard rather than a working range: every week of the year is a different plume.

**it is not visible from the tour, and that is not a bug.** a plume is eleven metres of smoke over a 1520 m world; at the default pose it is three pixels. the `steading` tour was added to `scape-shot.ts` for exactly the reason `beacon` and `coast` were — the instrument has to be pointed at the thing. there it moves `yard` by 0.54% and `yard-winter` by 1.19%, which is the banking claim as a picture, and `yard-night` least of all, because the smoke is dimmed with the day.

## the light the windows kept

the same five buildings the chimneys stand on, seen at the other end of the day. where the glass is is [`props/buildings.ts`](src/scene/props/buildings.ts); where it ends up in the world is [`landscape/windows.ts`](src/scene/landscape/windows.ts); what burns behind it is [`scene/windows.ts`](src/scene/windows.ts), and the geometry it burns as is [`props/lamp.ts`](src/scene/props/lamp.ts).

**a pane is published, not measured.** `FARMHOUSE_WINDOWS`, `BARN_WINDOWS` and `SAUNA_WINDOWS` are exported lists, and the builders glaze themselves *out of* them — `glaze()` is the only thing in the file that calls `window()`. the same seam the chimneys are on, and for the same reason: two answers to where a window is, is a lamp hanging in a wall the first time either moves. it also means the survey and the geometry cannot disagree about how many there are, which is what the roster test in `windows.test.ts` states as a fact.

the dormer is deliberately not in that list. `dormer()` derives its own pane out of the roof plane it is handed, and a copy of that arithmetic beside it is a second answer that drifts the first time the pitch moves. the attic stays dark.

**the outward normal is the trap.** a pane on the far wall looks the other way, so its bearing is the standing's turned half a circle — and getting that wrong paints the glow on the *inside* face, where the building's own geometry hides it. from the default pose that is indistinguishable from the lamps not working at all, which is precisely the failure a screenshot cannot report. so `windows.test.ts` states it against the data: every pane's bearing, dotted with the vector from its own building's placed centre, is positive.

**two questions, not one.** the sun says whether a lamp is *wanted* — `(1 - day)²`, the same dusk curve the lighthouse comes up on, because two lights on one coast that disagreed about when dusk was would be the more obvious bug. the clock says whether anybody is up to have lit one. those are genuinely different, and the difference is the whole point of the system: at three in the morning the outer rock is still sweeping and the farms are down to a stove glow, because a lighthouse is a machine and a farm is a household.

`windows.banked` is why they are down to a glow rather than out. a farmhouse at four in the morning still has a fire in it, and a scape whose farms go absolutely black at the small hours reads as abandoned rather than as asleep. a `bedtime` at or before `rising` is a household that never gets up — banked all day, which is the honest reading of that pair and not a wrap-around that lights the farm through the afternoon.

**which windows are occupied is a live knob.** the draw is made once per pane at build and *kept*; the comparison against `windows.occupancy` happens every frame. so turning the farm up at midnight is a slider rather than a reload — and because the roll is weighted by how lived-in each building is, it lights the farmhouse before the sauna and the sauna before the byre.

**a window is a hole with glass in it, and for two runs it was neither.** the surround was one solid slab — `box(width + 0.22, height + 0.22, 0.12)` centred on the pane, with the glass set 0.04 m *behind* it — so the glass sat inside its own frame, 0.07 m back from the face the eye reaches first, and no camera in this scape could see a pane of glass anywhere in the archipelago. the surround is four bars now and the opening between them is empty. nothing had failed: a window with no glass in it looks exactly like a window from twenty metres away, and twenty metres is the only distance anything had ever looked from.

**everything is built outward, because the kit does not cut holes.** a wall here is a slab of cladding with a window drawn on the face of it, so both the glass and the surround stand *proud* of that face — `WINDOW_GLASS_PROUD` and `WINDOW_FRAME_PROUD` — and the pane table is read as saying where the face is. which is a contract the tables have to keep, and one of them was not: the sauna's wall is a course of round logs rather than boards, so its face is a whole log radius out, and its one pane was written at a board's offset and buried 0.15 m inside its own wall. `timber.test.ts` states the contract as a fact about the built geometry, for every published pane in the kit at once — standing at the middle of a pane and looking straight in, the nearest surface of the building is the glass.

**the lamp is two depths, not one.** it used to be flat, and a test in `lamp.test.ts` said so approvingly — *nothing leaves the plane the wall is*. that sounded like discipline and was the bug: `scene/windows.ts` then pushed the flat thing 0.10 m *into* the house to get "light coming out through the opening", the depth test threw all of it away, and the whole system drew **nothing at all** — `--skip windows` changed a 400,000-pixel frame by one channel level on one pixel. a window is not a plane. the lit pane belongs down in the reveal, between the glass and the front of the surround; the haze belongs in front of the surround, because it is wider than the opening and anything in the reveal is clipped by the jambs. `LAMP_PANE_PROUD` and `LAMP_SPILL_PROUD` are those two depths, both derived from the surround's own, and the placement in `scene/windows.ts` is now no offset at all — one answer to where a lamp is, in the geometry that has to clear the timber.

**the glow is sized in pane units, and that is the one scale decision here.** the instanced carrier scales each instance by its own window's width and height, so the haze in front of the glass grows with the opening it comes out of — a bigger window lets out more light. the alternative, writing the spill in metres, needs one geometry per pane size, which is a draw call apiece for a difference nobody can see. there is therefore no length anywhere in the `windows` config section, which is the audit the scale rule asks for.

**the edge lives in the vertex colours.** the spill is a radial fan graded to nothing at its rim, the way the lighthouse's beams are graded down their length. an additive surface that ends at any brightness above zero ends in a visible disc, and no amount of opacity fixes that, because the edge is in the geometry rather than in the blend.

**every tier gets lit windows.** what the tier decides is `quality.lampSpill` — rings in the haze, 0 on `minimal` — so the cheapest device gets a lit pane on a clear night rather than a coarse version of the glow. the pane is two triangles; the spill at four rings is ninety-six.

**the gables are glazed because the camera has one heading.** a nine-metre farmhouse with glass only in its two long walls turns a blank end to the eye on half the yaws the reader can spin the scape to, and a lamp nobody can see from the angle the scape opens at is a lamp that may as well not be lit. so `window()` grew a wall axis, and the farmhouse and the barn each gained a pane in either gable — thirteen a holding rather than nine, and the same single draw.

## the clock

`daylight.ts` resolves a phase into a sun direction and a complete sky. the authored atmosphere palette stays the **noon anchor** and everything else is derived from it: dusk is that anchor pulled toward one warm colour, night toward one cold one. a deliberate trade against a keyframed palette per hour — retuning the scape is still editing colours that were already there, and no time of day can drift out of the family the rest of the scene was graded for.

the one place the arc is not honest is where it has to be. **the key light never goes below the horizon**, however far under it the sun actually is. a directional light following the real arc down there lights the terrain from underneath: shadows invert, every north face blows out, the shadow-frustum fit degenerates. so the arc governs the light's *colour and strength*, which is what night actually looks like, while the direction is held just above ground — and the result reads as moonlight instead of as a rendering bug.

### the arc knows what week it is

the arc used to be one shaped sine at one authored noon height, swinging through a fixed fraction of a half turn whatever week of the year it was. that is a sun with no year in it: a december noon stood exactly where a june noon stood, and the only thing that knew otherwise was a curve in `season.ts` drawn by hand to keep the aurora off a midsummer sky.

it is solved now, from **a latitude and an axial tilt**, through the hour-angle form every almanac uses:

```ts
declination(year)  = -cos(year · τ) · axialTilt
sin(elevation)     = sin(lat) · sin(dec) + cos(lat) · cos(dec) · cos(hour)
dayLength(year)    = acos(-tan(lat) · tan(dec)) / π
```

three lines, and none of them is a shape anybody chose. **the day length, the noon height and how far round the sky the light sweeps stop being three knobs and become three answers to one question**, which is the whole reason to do it this way: the alternative is authoring a noon height per season, a day length per season and an azimuth swing per season, and then keeping all three in step by hand for the rest of the scape's life.

`daylight.latitude` is **68°N**, a degree and a half inside the arctic circle. that number is a choice about what the year is allowed to do, not a label:

| week | noon | day length | midnight |
| --- | --- | --- | --- |
| midwinter | 1.4° **under** the horizon | 0 h | 45° under |
| equinox | 22° up | 12 h | 22° under |
| midsummer | 45.4° up | 24 h | 1.4° up |

so the midwinter frame is a **polar night** — a blue twilight around noon, dark by mid-afternoon, and nothing that resembles a day — and the midsummer one is a **midnight sun** that swings due north at midnight and never sets. both are the same expression running out of range rather than two cases bolted on, and `dayLength` returning exactly 0 and exactly 1 is the test that says so.

**`axialTilt` is the switch**, at 23.44° by default. set it to 0 and the axis stands straight: every day of that world's year is an equinox and the sun runs the arc it ran in june. there is no separate flag, for the same reason no other effect here has one.

what the latitude costs the frame is the noon sun: 45.4° at midsummer against the 52° the scape was graded under. close enough that the opening frame is still recognisably the opening frame, and the whole reason 68 was picked over the 71 that would have made the polar night longer.

**the azimuth is now an offset rather than the bearing.** `daylight.azimuth` says where the *noon* sun is placed — the art direction, unchanged — and `sunSwing` carries the light away from it by however far round the sky the geometry says it has gone. in december that is a short crawl along the southern horizon; in june it is the entire circle.

**the twilight edge had to widen with it.** `dayAmount` cut the day off at a *civil* twilight — 6° under the horizon — which was invisible under a fixed arc, because the only times the sun ever sat there were the few minutes either side of a sunrise. at 68°N it spends the whole of december's daylight there, and the first capture of the new midwinter came back a blackout: 3.7° under at ten in the morning, and the curve called it midnight. the lower edge is a **nautical** twilight now, and the midwinter frame is the blue afternoon it should have been. nothing else moved with it — every pose in `tour` but that one sits outside the band entirely.

**this changed one of the capture poses.** `tour`'s `night` used to be an hour: `time 0.02`, on whatever week the config opened at. the config opens at midsummer, and midsummer at 68°N has no night in it, so the pose was capturing a white one. it names a week now — late autumn, which puts the sun twenty-six degrees under at the same hour — because a still called `night` that is not one is a broken instrument rather than a surprising result.

## the year

`season.ts` is the clock's second hand and deliberately the same machine: a phase, a speed, and colours *derived* rather than keyframed. the authored palette stays the **midsummer anchor**; winter is that anchor pulled toward one dead straw and then toward one snow white, autumn the same straw with a gold leaned into it.

the year does not touch the shape of the world. the height field, the layout and every prop are built once from the seed and never rebuilt — **snow here is a surface response, not accumulation**. what it has is a depth to compare with, see below. that is the whole reason a season can run on a live clock: a system that drifted the terrain would have to regenerate an island to get from august to november, and the frame it did that on would be a frame you could count.

three curves come out of the phase, and none is a straight sine.

- **growth lags the sun.** the ground warms and cools slower than the thing warming it, so the growing season peaks a twentieth of a year after midsummer and the first frost arrives before the shortest day. one constant, and it is why autumn here feels longer than spring.
- **the turn is one-sided.** warmth falls twice a year and only one of those falls turns anything gold. spring loses its snow to bare ground and greens straight off it, so the turn curve simply does not exist before midsummer.
- **snow is a plateau, not a peak.** it comes on around a fifth of the year out from midwinter and holds, because a cover that is only ever briefly total reads as a glitch rather than as a winter.

the interesting problem is that **two materials carry the entire scape**. a flat seasonal mix would take the falu red off the barn and the grey off the granite along with the green off the meadow. so the tint weighs itself by how far the fragment's own albedo leans green — the one thing grass, leaves, moss and heather have in common and paint, stone, sand and water have not — and then by how *light* that green is, which separates a birch canopy that goes gold from a spruce that stays black-green all winter. both are arithmetic on a colour the fragment already holds; neither costs a fetch, an attribute or a branch.

lying snow needs world height, to keep it off the beach and off the seabed under the shallows. **it gets that height without a varying.** `vViewPosition` is minus the view-space position and the view matrix is rigid, so a fragment's world height is the camera's height less that position projected onto the view matrix's second column — one dot product against two uniforms three already declares. on a program arguing about its budget with a handset offering sixty varying components in total, that is the cheaper end of the trade by a wide margin.

a fixed contour round an island reads as a stripe someone painted on it, so the snow line wanders on a cheap two-term sine field in world x and z.

**the snow is a pack, not a tint.** it was a share of white mixed into whatever the ground was, so at the authored winter a seventh of the turf showed through everywhere and the shading under it was the grass's own. [`props/snowpack.ts`](src/scene/props/snowpack.ts) gives it a depth instead:

- **it covers** (`packCover`). past half a full winter the ground is under it and the albedo is snow's. short of that the hummocks' crowns come through first, so a thaw is patches and not a fade.
- **it levels.** the relief drawn under it goes with the cover: a snowed roof has no shingles, a field no sward.
- **the wind works it.** long low drifts lie along the wind, in octaves that follow the frame as the breakup's do, so a snowfield has a surface from ten metres to the archipelago. terrain only.
- **it glitters.** a grain a pixel or two across throws the whole sun, on the direct specular, so a shadow and a cloud put it out.
- **it comes down to the ice** (`SNOW_SETTLE`). the line stands off the beach because open water keeps the beach warm; a frozen sound does not. the island used to be white on top with a green skirt, over ice.
- **it prints white** (`SNOW_GAIN`, `SNOW_STOPS` in `exposure.ts`). the eye adapts to what reaches it, and a snowfield sends back six times what turf does, so the meter corrects more of a dim noon over snow and may open wider for it.

the whole system adds no draw call, no texture, no material and no pass — it runs on every tier.

## the winter the water gets

the year reached the land first and left the sea a summer green all through january. the fourth curve is the freeze, and the lake reads it through **one uniform**.

the freeze is the snow curve's shape and never its timing, because a metre of water holds something like a thousand times the heat a metre of air does. the sea is the last thing to shut and the last thing to open: the fields whiten weeks before the bays close, and are bare again while the ice is still in. that is one constant — `ICE_LAG` — plus a narrower pair of thresholds, and it is the whole difference between two clocks and one clock drawn twice.

**depth is the rest of the physics.** a bank a foot deep gives its heat up in a week; a sound five metres deep takes the season. so the ice starts at the shoreline and walks outward, reading depth from the **bathymetry mask the lake was already fetching** for its own depth tint. `water.iceReach` is how far out that carries.

depth alone draws a contour line around the island — a bathymetry chart with the ice-fill switched on. `water.iceBreak` breaks it into floes on **three sines rather than a noise fetch**, and the second reason is the load-bearing one: the vertex stage needs the same ice front the fragment stage paints, and it cannot have it from a map the cheap tier's two-tap budget has no room to read twice. an analytic field is the one thing both stages can agree on exactly and for free.

they have to agree because **the freeze takes the swell out of the vertex stage as well as the ripple out of the fragment stage**. under ice the surface gives up its displacement, ripple normal, foam band and glitter — a shelf is flat, and a swell rolling under a sheet that is not rising with it is the giveaway that the winter is paint.

two smaller decisions:

- **ice is laid over the finished water, not mixed into its albedo.** a depth tint showing through frozen water reads as blue plastic sheeting.
- **ice is rougher than the water it replaces, not smoother.** new ice really is glassy — but the camera's elevation sweeps across the sun's as it zooms, and a near-mirror plane at that crossing is precisely the white-out the lake's own roughness exists to prevent. what reads correctly is snow-blown ice, which is matte and cannot blow out.

**the sheet is floes.** painted straight, the front was a blurred grey veil in diamonds: three sines, seen from the archipelago. `scapeFloes` ([`water-ice.ts`](src/scene/landscape/water-ice.ts)) reads it as a *concentration*: a voronoi floe (58 m, with 17 m brash between) stands where its own number is under it. at the bank the ice is one sheet with hairline leads; over deep water it stops at `DRIFT_COVER` 0.62 and the black water shows between the plates. each floe has its own snow and a white ridged rim, and ice no longer mirrors the sky. the survey still reads the smooth front, so the pack stands where it stood. it costs eighteen hashes a fragment, and nothing where there is no ice.

**and a floe has a thickness.** `scapePlate` gives both sizes a pressure ridge piled in lengths, wind drifts over the level (`floeLean`, into the normal), a side of blue ice where the edge is turned to the eye (`floeWall`, half a metre of freeboard) and the drowned foot it floats on, blue-green in the lead beside it (`floeFoot`). the outline is chewed by the fractal map at two sizes, where it was bent by sines and read as a compass curve.

## sea smoke

steam fog forms when air moves over water warmer than it is. the scape already holds both halves: `snowAmount` is how much winter the land has taken, `freezeAmount` how much the water has, and the land takes it first. so **sea smoke is not a curve of its own — it is the difference of the two the scape already had**:

```ts
seaSmokeAmount(phase) = max(0, snowAmount(phase) - freezeAmount(phase))
```

three things fall out for free, and all three are the point.

- **it is one-sided.** come spring the lag runs the other way and the difference goes negative, so the clamp takes it. a coast smokes on its way *into* the winter and not on its way out. nothing had to be written to make that true.
- **it needs open water and cannot get the timing wrong.** the smoke only has a strength during the weeks the sea has not shut, so there is no ice term anywhere in the geometry or the shader. an ice-front test would have been a second opinion about the freeze, and two opinions about one thing eventually disagree.
- **it peaks near 0.83, not 1**, a fortnight before midwinter. that is not a scale wanting a correction — the most open water a cold sky ever gets is however much of the year the lag leaves between the two curves.

**it is a term in the fog chunk, not a stack of sheets.** the smoke was two world-sized transparent sheets a metre apart, cut by a 512² offshore mask baked over every island at load. it is now the reverse of the ground fog in the aerial chunk ([`aerial.ts`](src/scene/aerial.ts) `seaSmoke`): densest *on* the water, where the ground fog has nothing, thinning by e every `SEA_SMOKE_HEIGHT` 1.1 m, in the same banks, and whiter under a bright sky (it is water just condensed out of the air standing on it). the amount rides the fraction of `fogFar` (`packFogFar` — the extinction length keeps whole metres), so it reaches every fogged program on every tier with no new uniform.

**one knob for the fog on the ground.** `season.seaSmoke` is retired: the steam is `atmosphere.mistAmount` times `SEA_SMOKE_PER_MIST` (the authored 0.34 steams at the 0.9 the old knob held), and the year decides whether it is the water or the land that has it. the panel row is `ground mist & sea smoke`.

**cost: none.** two draws and a mask bake fewer; a dozen scalar operations in the fog chunk, skipped outside the steaming weeks.

## the front, and the ground it leaves wet

`weather.ts` is the third clock, built to exactly the shape of the two above it and coupled to the second rather than duplicating it. **what falls out of a cold sky is snow, and the scape already knows how cold this week is.** so the weather owns *how hard* it is coming down and the year owns *what* — which is why there is no snowfall strength anywhere in the config. the same coupling shortens the streak, slows it, and takes it from a pale blue-grey toward the very white the ground is going to, reading its colour live off `season.snowColor` so the two can never disagree.

a front is **two bands and not a bell curve**. the squall comes through at full strength, gives a short clear spell, and is followed by a lighter trailing band; better than half the cycle is dry. each band is cut against the *cosine* of the phase rather than assembled from a gaussian, which makes it exactly periodic — this clock runs for as long as the page is open, and a curve with a seam in it would find that seam.

the more interesting curve is the wet one. **rain stops in a minute and the ground it fell on takes an hour**, and a surface response tied to the fall itself dries out the instant the last drop lands, which reads unmistakably as somebody switching an effect off. so wetness looks *backwards*: a decaying maximum over the quarter-cycle behind the current phase, never below the rain falling right now, zero once the long clear spell has had time to work. that shape is a deliberate refusal of an integrator, and the reason is determinism rather than taste — an accumulator carries the frame rate and the page's load time into its answer, so two captures of the same phase would not agree.

what a wet surface does is **two things pulling opposite ways**. albedo goes down, because a water film traps light dry grains would have scattered back out; specular goes up, because that film is smoother than anything under it. only the first gives a scape somebody turned the lights down on; only the second gives a scape made of plastic. together they are the whole read, and they cost two arithmetic operations on values the fragment already holds — weighted by the same `lie` term lying snow uses, and applied *before* the snow so a week doing both ends up with white over wet.

the lake answers the rain **without a uniform or a fetch of its own**: a shower puts the surface into a chop that kills the glitter and roughens the ripple, and the shader already had a knob for each.

### the column

`rain.ts` draws the fall, and the module hangs off one decision: **the column is sized against the frame, not against the map**. a column sized to the island would put the same drops over a hundred and ninety metres at every zoom, so pulling back would thin the rain to nothing and zooming in would pack it into a wall — the same mistake the mist tiles and the auroral tiles both had to be taken off. scaled to `viewSize`, the drop count *is* a screen density.

the whole shower is **one draw call from one static buffer**, and nothing is uploaded per frame. each drop is two triangles with its cell carried alongside the quad corner; falling is `mod` on a single scalar that grows, so a drop reaching the floor reappears at the ceiling in the same instant. that scalar is metres fallen rather than seconds elapsed — which is what lets `weather.fall` be turned to zero and back up without the column jumping — and it wraps against the column's own height so a page left open for an hour is not counting in a float that has lost its precision.

- **the streak is laid along the projected fall, not the screen's vertical.** those are the same thing in still air and visibly not the same in wind. the fall leans on `wind.strength`, the knob the grass is already bending on.
- **the column follows the camera's focus**, which is safe here in a way it is not for the mist: the mist's sheets carry a pattern that would drag across the ground as you pan, and rain has no pattern to drag, because one drop is any other drop.

**cost: one draw call, one program, no allocation per frame.** the drop count is a tier gate — `minimal` 0, `mobile` 900, `desktop` 2600, `ultra` 4200 — and the ground's half is two arithmetic operations in a fragment shader that was already running. the mesh is made *invisible* rather than transparent in the clear spell, because a screenful of transparent geometry contributing nothing still costs every pixel it covers.

## the aurora, and the dark it needs

**it is a deck, not a curtain, and that is a fact about the camera before it is a fact about the aurora.** an orthographic view tipped fifty degrees down puts the far distance a couple of hundred world units *above* the top of the frame: there is no horizon in this scape to hang anything against, and a wall of light standing out at sea would be rendered correctly and entirely off screen.

a deck the camera looks *down* on is a fiction worth naming as one — the light is a hundred kilometres up and the eye is eighty metres. it is also the fiction the sky deck already runs. the veils are stacked above the clouds so at least the order is right, and the clearance is enforced in code rather than left to two sliders agreeing.

**there is one gate, and it used to be two.** you cannot see the aurora in june at these latitudes — not because it has stopped, but because the sky never gets past dusk — and back when the sun ran the same arc every week, the only way to say that was a curve of the year drawn by hand in `season.ts` and multiplied into the day's own gate.

the sun has a year in it now, so both gates were asking the same question and one of them can go. `daylight.dark` is **astronomical twilight written down**: full dark once the sun is eighteen degrees under the horizon, nothing at all from the moment it touches it.

```ts
darkAmount(height) = 1 - smoothstep(sin(-18°), 0, height)
```

feed it a real arc and the season falls out for free. a midwinter midnight here has the sun 45° under and the curtain is at full strength; a midsummer midnight has it 1.4° *above*, and there is no sky to light. **night length is geometry**, and this is the geometry rather than a drawing of it.

no weather term, deliberately. solar activity is not something this scape models, and a random flare would be the one non-deterministic thing in a world that is otherwise a seed and a coordinate.

**the colour is in the field, not over it.** unlike the mist and cloud fields — white, taking their tint from the clock — the auroral field is baked with colour in it, because the colour *is* the structure: green where the curtain is dense, violet where it thins at its fringes and crown. that is a function of the distance from an arc's centre line, which is the same number the alpha is computed from and impossible to keep in step with if it were a gradient applied afterwards. two arcs are baked, wandering as sums of sines and therefore periodic across the tile. mirrored wrapping — what the mist and cloud fields use — was tried: reflecting a wandering arc turns every tile boundary into a hard chevron, and a sky full of zigzags is the one thing an aurora never looks like.

the two arcs are combined with a maximum rather than a sum: two curtains overlapping do not make a brighter curtain, and adding them fills in the dark gap the second arc exists to show.

**cost: one draw per veil, and none at all for most of the year.** the veils are two-sided and still one draw each — three renders a transparent double-sided material in two passes, right for a curved shell and waste for a flat sheet, so `forceSinglePass` is set. they are made *invisible* rather than transparent whenever the light is out. `auroraLayers` is 3 on `ultra`, 2 on `desktop`, **1 on `mobile`** and 0 on `minimal`: the phone gets an aurora, and the tier that only exists after a context loss gets a plain dark sky rather than a dimmer one.

## the night sky

for a scape that had spent a run solving the sun's arc out of a latitude, and another one lighting a lamp for the dark it produced, the sky that dark arrived in was **empty**. `daylight.ts` had been carrying the sentence "1 once the sun is far enough under for the stars" in a doc comment for months with nothing on the other end of it. this is the other end of it.

two hands, and **neither of them is a new clock**. the star wheel is `daylight.time` read straight as an hour angle — one turn of the deck per turn of the day — and the month is `season.time` counted against `LUNATIONS`, 12.368 synodic months to the year. nothing integrates and nothing is stateful, so stopping either clock stops what it drives, scrubbing the overlay's time slider backwards runs the sky backwards with it, and **`STILL` needed no new entry** for either.

### the field is sized against the frame

the first version of this module sized its deck from `archipelago.worldSize`, the way the aurora and the clouds size theirs, and it was **wrong in a way that is worth writing down**. a sky is at infinity: it does not slide past as the eye pans over the ground, and pulling back does not bring more of it into view. size the deck from the world and 520 metres of archipelago spreads a night's worth of stars over eight frames of open sea — about a dozen of them land on screen, and the result reads as a blank sky with some dust in it. `scape:diff` said `same` at every pose and it was right to.

every extent here is therefore **frame-sized**, which puts this module beside `rain.ts` rather than beside `aurora.ts`: the deck is baked on a unit disc, pinned to the camera's focus, and scaled by the live view every frame. `starCount` is consequently already a screen density — 1900 stars are 1900 stars on screen at any zoom and over any archipelago, and a run that grows the world does not have to come back here.

the deck itself is still a deck, and still the aurora's fiction: an orthographic camera tipped fifty degrees down has no horizon in its frame to hang a sky against, so the only sky this scape can have is one it looks down on. the field is over the islands as well as over the water, and the veils and the cloud deck have always been.

### the moon is the sun, a month along

the moon is not authored anywhere. it is a body on the sun's own arc, displaced by the month in the two ways a month displaces it:

- **a phase behind in hour angle**, so a full moon transits at midnight and a first quarter at dusk
- **a lunation ahead along the ecliptic**, so its declination is the sun's a month later

`daylight.ts` grew `bodyHeight` and `bodySwing` for it — the hour-angle solution written against a declination rather than against the year, with `sunHeight` and `sunSwing` now one line each on top of them. the alternative was a second copy of the same trigonometry that could drift out of step with the first.

that second displacement is the one worth having, and there is a test that states it: **the midwinter full moon rides high over the midwinter sun.** give the moon the sun's own declination and the two would be equal, and a northern winter would lose the one light it actually has. the same expression gives the lit fraction and the terminator in the fragment shader, so the moon's brightness and the moon's shape cannot disagree.

**the disc is billboarded, and it is the one place the deck fiction is broken on purpose.** a quad lying flat on the deck is seen at the camera's own fifty degrees, and a moon squashed to two thirds of its width reads as a bug in a way a foreshortened aurora never does. it also burns above white by default — `atmosphere.moonlight` is 1.35 against a disc colour of ~0.86 linear, which puts a full moon over the bloom's 0.94 threshold and leaves a crescent's thin limb under it, the same trade `beacon.glow` is written down for.

the unlit face keeps a little earthshine. without it a young moon reads as a scratch on the sky rather than as a sphere.

### what the field is made of

positions come off the seeded rng, so the sky is the same sky for the same seed and a different one for a different seed. brightness is a uniform draw cubed, which is roughly how magnitudes fall out — a handful of stars carry the eye and the rest are the grain behind them — and it drives the point size as well as the colour.

**a fraction of the field is pulled into a galactic band**, because a band is the one piece of structure that stops a scattered field reading as noise. the band's chord is shortened to the deck's circle rather than the placement being rejected and redrawn: re-drawing would take a variable number of numbers out of the rng, and the field's determinism would then depend on how many times it missed.

the warm end of the star tone is `daylight.dusk`, the amber the scape's own golden hour is authored in, rather than a second red that only this module could be tuned by. `palette.star` is the cool end.

### the gate, and what it costs

one gate, the aurora's: `daylight.dark`. the stars open on it directly and the moon on its square root, because a gibbous moon is plainly visible in a blue afternoon and a fourth-magnitude star is not. a midsummer night at 68°N never gets a star, and that is the same geometry that gives the aurora nothing to do in june rather than a second curve of the year.

**cost: two draws, and none at all for most of the year.** one `Points` over a baked field — one vertex a star, no allocation after the bake — and one unit quad. both unlit, both additive, both made *invisible* rather than transparent whenever the sun is up or the view is close in. `starCount` is 3200 on `ultra`, 1900 on `desktop`, **700 on `mobile`** and 0 on `minimal`: the phone gets a sky, and the tier that only exists after a context loss gets a plain dark one rather than a thin bad one.

## the sky deck

overhead cloud is the ground mist's technique moved up: world-pinned sheets of a baked alpha field, scrolling on the wind. two things had to differ.

- **the tile has to be smaller than the frame.** a pattern sized to the sheet shows you a fraction of a single blob, bilinearly smoothed into a flat wash. a tile you can fit two or three of into frame is what makes clouds look like separate clouds — the gaps are the whole effect.
- **the field is thresholded, not raised to a power.** the mist keeps a little of itself everywhere, which is right for something you are standing in. cloud read from underneath has to have holes, or it is a grey filter over the frame.

the deck fades in as the view pulls back, and that gate is not a performance dodge: an orthographic camera zoomed in sits *below* the ceiling, so the only thing overhead cloud could do there is cover the picture.

it is unfogged, deliberately. linear fog fades by distance and the deck is the furthest thing in frame, so leaving it in dissolves every cloud into the fog colour exactly when it comes into view. it takes its colour from the clock instead.

## mist that stays where the ground is

the sheets used to chase the camera's focus point, which drags the whole cloud pattern across the ground as you pan — and a mist that moves with the camera reads as the *island* moving, the one thing ground mist must never do. they are pinned to the world now, which costs two things and pays for both:

- the sheet has to reach past the terrain from any pan, and the pattern's world size has nothing to do with that. tie the texture repeat to the sheet and widening it magnifies every wisp into a few big soft blobs, bilinearly smoothed until the gaps close, which is how ground mist becomes a white-out. the repeat is derived from a fixed *units per tile* instead.
- a flat sheet that survives any pan also lies over every pixel of open water in frame, four deep. ground mist collects over land and shallows anyway, so the alpha is baked into the vertices and falls off radially.

**density follows the authored amount and nothing else.** it used to be scaled each frame by the view elevation, which meant orbiting or zooming quietly changed the weather. mist belongs to the world, not to where you happen to be standing.

## sun shafts

`createGodRaysPass` projects the light and disables itself only when the light is *behind* the camera. under an orthographic projection that test almost never fires: the atmosphere models the sun 150 units from the focus, which lands somewhere around ndc y = 3 — permanently off frame, still "in front". the radial march then runs from every fragment toward a point far outside the image and smears the whole sky into a white wash.

so the shafts get their own virtual sun in [`post.ts`](src/scene/post.ts): placed a fraction of the frame away along the real sun direction, clamped just past the frame edge, faded to nothing as it leaves the view. the direction is honest — taken live from the atmosphere's sun — but the distance is a framing decision, because an orthographic camera has no vanishing point to inherit one from.

the same class of bug is why the water's ripple map carries mipmaps: a 128px noise texture sampled at roughly one texel per pixel aliases into a field of bright specks, and the ray pass turns every speck into a streak.


**not from inside a beam.** the lit column's sheets lie between the water and the deck, so a frame a few tens of metres across looks down through all of them at once: on the desktop `near` frame they laid a grey veil over the whole yard (mean luminance 113 of 255 against 65 with the shafts at zero). `shaftFade` brings them in between 24 and 80 m of frame (`SHAFT_NEAR`) as well as taking them out past 220–650 m; from inside, a beam is the lit patch on the ground the cloud shadow already draws.

## the lake, and the angle that broke it

binding tilt to zoom sweeps the camera's elevation through a range that crosses the sun's. that turned out to be a good stress test of the water, which failed it twice:

- **a near-mirror plane has no good answer at that crossing.** at low roughness the whole flat surface reflects the sun into every fragment at once, and the lake becomes one white highlight the size of the sea. the surface is rough now, which spreads the lobe until no angle can concentrate it — and rough dielectrics then pick up the pale overcast sky instead, so `envMapIntensity` is cut to give the depth tint its colour back.
- **a narrow lobe also makes the sea change colour when you orbit.** short of an outright white-out, a tight highlight still means the lake is pale grey facing the sun and dark teal facing away.
- **the ripple normals came from a white-noise texture.** minified past one texel per pixel that lands a different random normal in every pixel, so wherever the mirror direction drifted into the spray, isolated pixels fired at full strength. which angles triggered it was pure luck, which is why it stayed invisible until something moved the elevation. shading now reads a *smooth* fractal field; the speckled texture only ever tints.

what the roughness gave away, the glitter pays back: two noise fields at incommensurate scales, multiplied and raised to a high power, so the product spikes only where both crests coincide. that exponent is the whole control — threshold it gently instead and the *mean* of the product clears the cut, every fragment lights up, and the lake becomes a sheet of white paper.

two related calibrations came out of the same pass:

- **bloom threshold sits above the fog.** the fog colour scatters toward the sun until its linear luminance is around 0.85, and at the old 0.86 a frame full of lit haze crossed the threshold everywhere at once and bloomed itself into a white-out.
- **direction tints the light, it does not re-expose the shot.** at the original strength the same island was a washed-out miniature facing one way and a dark, moody one facing the other. the scatter is a third of what it was.

## the shore the wind is on

every coast in this scape used to be drawn the same. a thin foam trim hugged the waterline, the same width and the same white the whole way round every island — on the sheltered side of a headland exactly as much as on the side taking the weather. which is the one thing a coastline never looks like.

**a coast is either in the sea's way or behind it.** the swell runs with the wind, so the question is whether the water is travelling *into* a given piece of shore, and the answer is a dot product between the swell's heading and the direction the sea lies in. the second half of that is a fact about the ground, not about the frame, so it is baked: [`landscape/shore-mask.ts`](src/scene/landscape/shore-mask.ts) writes the seaward bearing into the bathymetry mask's `g` and `b` channels, which until now held two more copies of the depth byte already in `r`. the surf therefore costs no fetch — the tap the lake was making anyway now answers both questions at once.

three things decide how hard it breaks, and none of them was authored per island:

- **exposure** is that dot product, softened by `SURF_LEE` so a lee shore is sheltered rather than glassy. veer `wind.bearing` and the white water walks round the island; it does not fade.
- **the band** is depth, out to where the sea's own swell breaks: `breakerDepth` in [`swell.ts`](src/scene/landscape/swell.ts) solves McCowan's index (a wave spills once its height is 0.78 of the water under it) against the swell shoaled by Green's law — 1.63 m at the authored sea, nothing in a calm, further out in a gale. *metres*, because a wave feels the bottom at a depth set by the wave rather than by how wide the world is. it used to be an authored `water.surfDepth` of 2.4 m, and once the islands stood on their shelves that was a hundred metres and more of every bank, which the wide frames drew as a comb of pale streaks over the whole sound; with the measured depth the white is a lip on the weather shore and the turquoise shelf shows past it. what the band still scales with is the ground: a shallow bay foams further out and a rock that falls away sheer wears a narrow collar.
- **the lines** are the train itself. the band was a share white everywhere inside the break, which on a wide shelf is a hundred metres of milk round every rock; from the air a surf zone is dark water with a few white lines on it. a wave in shallow water slows as it comes in, so its crests turn until they lie along the contours, and the phase is the swell's own run plus a function of the depth (`surfTrain` in [`water-surf.ts`](src/scene/landscape/water-surf.ts)): lines across the wind out on the bank that swing into the contour as it shoals. on the depth alone, every skerry wore concentric rings. each is white by its age, a roller and then what it leaves, and each is higher in some places than in others, so the outer ones break in short lengths. under the white is a wave (`surfSlope`): a steep face toward the bank, the roller, a long back. it leans the normal whether or not it has broken, so the white is a part of a crest. it runs on `wind.travel`, the scape's one integrated distance, so a still holds it.

the break also lifts the water's **alpha** and its **roughness**, and both are the same observation: foam is air in water. it is opaque, so you cannot see the bottom through it — which matters most exactly where the plane is fading out against the sand — and it is matte, so it must not take the specular lobe the open sea does, or the band gleams and reads as wet paint laid on the shore.

**both tiers draw the same coast.** the desktop's separate foam trim is gone: the wash at the waterline is the surf's own last term. the lace is two reads of a map the lake already holds, taken only where there is surf.

### the mask had quietly gone coarse

the surf is only ever as good as the bathymetry under it, and sizing the band was what turned up the older problem. the shore mask was fixed at 512 texels a side, chosen when the inhabited world was 196 metres across — a third of a metre to a texel. the world is 1520 metres now, and nothing raised it, so the same map had become *three metres* to a texel and a coast that falls away steeply was one texel of shoreline between dry ground and open sea. everything reading it — the depth tint, the alpha ramp, the ice front, the foam trim — had been working from that.

it is `quality.shoreMask` now, and a tier decision: 384 on `minimal`, 768 on `mobile`, 1024 on `desktop`, 1536 on `ultra`. what the cheap tiers are protected from is the *upload* rather than the bake — the composite survey costs seconds and 512² of it costs about 0.12 s, so resolution was never what made a scape expensive to build.

the test that states this is worth reading for one detail: **it walks the mask bilinearly, because that is the only read there is.** sampled by nearest texel, "the seaward bearing points into deeper water" fails on an eighth of the archipelago's shoreline — not because the bearing is wrong, but because a sheer coast is one texel wide and its neighbours are dry land and open sea. the gpu never sees those bytes in isolation, and neither should the test.

### and the tour could not see any of it

six poses, and every one of them aimed at the middle of the home island: `near` at ten metres is standing in the farmyard, `default` and `far` take in the whole archipelago at better than half a metre to the pixel. a change that repaints every shore in the scape reads as `same` at all six — not because it is invisible, but because the instrument is not pointed at it. `--poses coast` is the fix, and it is the same fix `beacon` was: four frames on a shoreline, one of them the *identical* frame with the wind turned right around, so the exposure claim is a picture rather than an assertion.

## the floor of the shallows

the shallows were a plate: the bed was one colour (the strand's sand, wetted) under a measured column of water, and the only thing on it was a caustic drawn as the zero set of three summed sines — one ellipse repeated in rows, a tiled lattice laid over every bank at a close zoom. real shallow water off a northern coast is a window onto a floor. [`landscape/water-floor.ts`](src/scene/landscape/water-floor.ts) is that floor, and it replaces the plate wherever the body is drawn, on every tier.

what lies on the shelf is decided by how open the water is: the shelter map's mean over every bearing, which today's wind does not change. an exposed shelf is washed to grey rock and weed, and an enclosed one lets its pale sand fall (`BED_LEE` in [`water-floor.ts`](src/scene/landscape/water-floor.ts)).

- **one lens, three readers.** the surface's slow warp (`floorLens`, on the `wind.travel` phase) bends the view of the bed by the depth, bends the net, and is what moves the net — so a filament and the ripple it lies on swim together, the tell of a bottom seen *through* water rather than painted under it.
- **the net is cellular, not periodic.** a voronoi of jittered points, one a lattice cell, each orbiting by its own hash; the light is the edge between two cells (`F2 − F1`), where neighbouring lenses cross. two octaves, the finer hiding first as the frame widens, both hiding by `fwidth` before a cell falls under a few pixels. **a lens moves light, it does not make it:** the net multiplies the bed's light (bright filaments, dim cells, a mean near one) instead of adding the sun's colour on top, so the shallows do not brighten as a whole and the net takes the water's own turquoise as it goes down.
- **the bed is the place's.** wave-formed sand ripples (`SAND_RIPPLE` 0.72 m) lie along the shore — their crests across the seaward bearing the shore mask already carries — wandering with a smooth drift field; wrack and cobble take the deeper drifts; shingle lies at the lip. all of it keyed on the depth and bearing the lake already fetched: no texture, no tap.
- **the reach is the water's.** `CAUSTIC_REACH` is where the sun's green, down to the bed and back, is down to a tenth — `ln 10 / 2k` off the same `WATER_ABSORPTION` that tints the shelf (2.74 m; the authored `water.causticDepth` was 2.8). the cell (`CAUSTIC_CELL` 1.9 m) is the length of the short wind waves that focus it. both config leaves are retired; `water.caustics` is the one switch.
- **the sun** still decides the strength: `causticStrength` scales the net by the sine of the sun's solved elevation (none under a midwinter or midnight sun at 68°N) and dims it under rain. the ice and the white water still cover the floor afterwards, which is what they do to one.

### and no pose in the scape was pointed at the water

`coast/wash` is the closest any existing pose comes, and it is ninety metres out — a cell is fifteen pixels of a shore fringe a few pixels wide, and the whole archipelago's shallows together move seven hundredths of one per cent of the frame. so `--poses shallows` is the eighth set added for the reason `beacon` and `coast` were, and the first whose subject is not a *thing* at all but a pattern with a size. four frames on the harbour bank: the authored light, noon at the top of the elevation ramp, midwinter where it has to be absent twice over, and a 620 m view which is the guard — the frame that has to come back `same` for "it hides rather than aliases" to be a claim about the code rather than a hope.

## the tide, and the moon that makes it

the sea in this scape stood at one level. `terrain.waterLevel` is -1.25 m and everything that ever asked where the water is asked that: the jetty finder walking out from the yard, the waterway router keeping half a metre under a keel, the beacon's freeboard, the depth the shore mask is baked against, the wrack band on the skerries. every one of those is right to ask it — they are facts about the *ground*, and ground is surveyed against mean water. what was missing is the other half, which is that the sea is only at its mean twice a cycle.

**the tide is not a fifth clock.** the moon is already here: [`nightsky.ts`](src/scene/nightsky.ts) reads the day against the year and gets a month out of the two, and draws the disc from it. [`tide.ts`](src/scene/tide.ts) is that same moon seen from underneath — the hour angle it runs on is `daylight.time - moonPhase(season.time)`, the identical subtraction `moonPlace` makes, so the water is high when the moon that raised it is overhead and the lunar day of 24.84 h falls out of the two clocks rather than being a constant written down anywhere in the file. it inherits the property that gives the moon: turn `daylight.speed` down and the water slows, stop it and the water holds. **there is nothing to add to `STILL`,** and that is not luck — a tide with a rate of its own would have been a sea at a different height in every frame of every capture taken after it landed.

three numbers, and each is a different fact:

- **`tide.range`** is high water to low at springs, in *metres*, and they stay metres — how far the sea drops is not a fact about how wide this world is. it is the switch: 0 is the tideless coast this scape had before, and there is no boolean beside it.
- **`tide.spring`** is how much the month takes back. springs at new *and* full moon, neaps at both quarters, from `|cos|` at twice the month — the same cosine the terminator is drawn from, at double rate, because the physics is the sun's tide arriving in step with the moon's or across it. the dark of the moon gets the big tides as well as the full one, which is the half that gets left out when a scape ties big water to a bright sky.
- **`tide.lag`** is the establishment of the port: hours between the moon's transit and high water, because a tide is a wave crossing a shelf rather than a bulge standing under the moon.

**the range is set by the shallowest thing that floats.** `boats.clearance` is 0.42 m — the least water the waterway router will accept under a keel — and the routes were solved against mean water, so half the range is how far below that promise the sea is allowed to go. 0.8 m leaves two centimetres. it is also most of the way through the band `littoral` holds: the wrack sits from 1 m below the waterline to 0.8 m above it, and a tide that could not reach the weed would be a tide nobody could see. both of those are asserted on the shipped config in `tide.test.ts`, because they are claims about the *numbers* rather than about the code, and the code is not what will break them.

**one add, at the one fetch.** the surface reads its bathymetry through `scapeShore`, which both stages already share so that a driver can collapse the two reads into one; the tide goes in there and nowhere else. the mask is baked against mean water, so a flood is the same map read one offset deeper — and the depth tint, the foam trim, the breakers, the caustic net and the ice front all walk up and down the beach together, because after that line none of them ever sees an untided depth. no second tap, no texture, nothing for a tier gate to take away: the phone gets the tide the desktop gets.

**the flood has one honest limit, and it is in the bake.** the mask's depth channel is clamped at zero, because dry ground has no depth to record — so on the strip between mean and high water the shader knows it is wet (it reads the full tide there) but not that it is only *just* wet, and paints that strip a little deeper than it is. what it costs is a foam trim standing a few centimetres inland of the true edge at the top of a spring flood. what it would cost to fix is a signed mask — the terrain's height above water in the same channel, and a rescale of every threshold reading it — for a band 0.4 m wide. the geometry is not affected either way: the plane intersects the ground at the real waterline, so the *edge* is always in the right place and only the paint behind it leans.

**the plane moves with it, and it has to be the same number.** the surface is drawn at `waterLevel + level` and shaded at a depth offset by the same `level`; split those and the trim leaves the waterline. the matrix is recomposed only when the level actually changes, which at a real hour is not most frames. the fleet floats on the same published record rather than resolving the hour a second time — two answers to where the surface is, in one frame, is a hull sitting in a hole in the sea, and it would only show at the two ends of the swing.

**what deliberately does not move is anything that was solved.** a jetty built for whatever tide it happened to be at is a jetty rebuilt twice a cycle, and `scape:map --stats` is the check: the whole structural block is byte-identical to the tideless scape's, which is the statement that this change is drawn rather than surveyed.

### two frames of one shore

a tide is only visible as a difference, and any two frames taken at two *hours* differ by the light as well — which is much the larger signal and would bury the smaller one. so `--poses tide` holds the hour and turns `tide.lag` instead: `ebb` and `flood` are the identical frame of the harbour bank, half a cycle apart, and the only thing that can have moved between them is the water. `tide-slack` is the guard, the same frame at `tide.range=0`, which has to come back `same` as the sea before there was a tide.

## the squall you can see coming

the front was a clock the reader stood *under*. `weather.ts` gives an hour of fall, an hour of wet ground and, in the cold half of the year, an hour of white — and every one of those happens exactly where the camera already is. there was nothing in the scape that said weather is a thing that *arrives*, which on a coast is most of what weather is.

[`squall.ts`](src/scene/squall.ts) is a shower on the open water, upwind, crossing.

**it is not a fifth clock, and it is not even a fourth reading.** the whole module is the same front sampled twice: `showerAmount(phase)`, which is what is falling here, and `showerAmount(phase + lead)`, which is what will be falling here shortly. the *maximum* of those two is how heavy the shower is and their *difference* is how far upwind it still is — positive on the way in, zero as it crosses, negative once it has gone by. one curve, so the shower's weight and the shower's place can never disagree, and a band that fades in where it stands is a shape the code cannot make.

**it lies on the water, and that is the second thing this was.** the obvious shape for a squall is the one you see from a beach: a dark curtain hanging under the cloud, out on the horizon. that shape was built first, and it is wrong for this camera. the scape is read from above at a frame more than a kilometre across, against a cloud deck thirty-four metres up — a vertical curtain is nine pixels tall there, and there is no horizon in the picture for it to stand on. `scape:diff` said so plainly: `same` at all six poses, which is the brief's own definition of a failed run. what a shower over water looks like *from above* is a moving patch of dark, mottled surface, and that is a sheet.

**land occludes it for nothing.** the sheet is drawn at the waterline and the terrain is opaque and writes depth, so every island stands out of the shower exactly as far as it stands out of the sea. no mask, no bathymetry sample, no second copy of where the coast is — the coastline the shower draws is by construction the coastline the ground already has.

**it is drawn over the ground fog, although it lies under it.** the one ordering decision here that goes against the geometry, and it went there by measurement. under the mist — where a sheet lying on the sea physically belongs — the shower changed 0.00% of the frame at every pose of the tour, because this coast's mist collects over exactly the water the shower crosses. what the sheet actually stands for is not a stain on the surface but the whole column of rain above it, which reaches from the deck down to the sea and is therefore in front of anything lying in the bottom nine metres of that column. it stays under the gulls, which fly between the eye and it, and under the fall, which is falling on the reader rather than out there.

**every extent is frame-sized, and that is the audit.** the sheet's width and the tile of its mottling both follow the live `viewSize`, because both are compositions — how much picture the shower covers, and how many patches are in it. `span` and `reach` are authored against the frame as well, and `squallBandWidth` divides them back down into the sheet's own several-frames-wide coordinates. skipping that conversion was the second thing that made the shower invisible: a band authored as three quarters of the picture, handed straight to a sheet 3.2 frames across, sits a frame and a half outside it. nothing here is world-sized, which is right — the shower is not a place in the archipelago.

**the field had to be made to tile.** the mist and the cloud deck repeat the same baked fBm about five times over a sheet and nobody sees the seam, because a discontinuity in soft white haze is not a line. this sheet lies flat on the water with a mottle in it, and an unwrapped repeat drew a visible lattice of straight seams across the sea. `tiledField` blends four samples a tile apart, weighted by position, so the far edge is by construction the near one — with `sampleHeight`'s radial lift switched off, because a lift that depends on distance from the noise origin gives each of the four a different one and puts the seam straight back.

**the mottle is a body, not a stencil.** cut to a hard field alone it took a third of the shower away with its own gaps, a mean field value of 0.35 being a third of an opacity. the gaps in a squall are the space between one squall and the next, and the band is what draws those; the field decides where the shower is *heaviest*.

**one draw per sheet and one texture in total.** two sheets on the desktop tier, one on mobile, three on ultra, none on `minimal` — a count rather than a switch, for the reason the mist layers and the auroral veils are counts: a flat sheet's depth is entirely the parallax between its copies. the repeat and the scroll are uniforms rather than the texture's own transform, so unlike the cloud deck there is no clone per layer.

**nothing new can move without the wind.** the mottling travels on a share of `wind.travel` and the band is placed by the front's own phase, so `wind.speed=0` and `weather.speed=0` — both already in `STILL` — hold the whole thing. `squall.drift=0` is named there anyway, for the reason `mill.spin` is: a capture must not depend on a second knob's value to be reproducible.

**what it does not do is show at night.** the shower is a darkening of the water, and at the tour's night pose the water is already dark — the diff reads `same`, and that is the honest answer rather than a gap. a squall you could see in the dark would be a squall lit by nothing.

## the lightning in it

the front had four consequences and every one of them was a *surface*: rain falling on the reader, ground going dark and glossy, the year's white where it fell cold, and — one lead upwind — a patch of matted sea crossing the archipelago. what a squall heavy enough to do all four also has in it is electricity, and the scape had none.

[`storm.ts`](src/scene/storm.ts) is lightning out on the far islands.

**it is the front's clock and nothing else.** the squall was already careful not to be a fifth clock; this is careful not to be a sixth. a strike fires at a phase of `weather.time`, its whole two-thirds of a second is measured as a fraction of that same cycle (`storm.flash`), and the schedule it fires off is a fixed comb of twenty-four slots resolved from the seed alone. so the overlay's front scrubber walks through the storm, a strike cannot drift out of step with the rain it belongs to, and — the decision that mattered most — `weather.speed=0`, a line `STILL` has had since the fall was built, freezes a bolt mid-flash.

**a clock of its own could only have been stopped by deleting it.** this is worth stating because it was the first design and it does not work. give the storm a rate in strikes per minute, as the beacon's optic and the mill's sails have, and `STILL` has to set that rate to zero — at which point no capture of this scape ever contains a strike, and the one instrument that could have judged the module is the one instrument guaranteed never to see it. anything whose *existence* is an event rather than a state has to be placed on a clock a pose can name.

**it never strikes the home island.** the sites are the outer islands only — see `stormPoints`, which takes them off the landmass specs rather than off a survey so that a script can ask where the storm stands without building an archipelago to find out. that is the composition rather than a safety rail: this camera looks down at a farm, and a bolt in the farmyard is a white frame, where a bolt on the sound four hundred metres out is weather happening to somebody else in the same picture. it is the squall's idea one step further along the front.

**it is two pictures of one strike.** the flash is a patch of lit cloud about a hundred and eighty metres across, sunk just under the deck so the deck's own mottling paints over the top of it; the fork is thirty-four metres of jagged ribbon standing on the ground it struck. at the default frame of 1400 m the fork is two pixels — the exact failure the squall's vertical curtain was — and at the 10 m frame the flash is a wash over everything. so `stormReveal` fades the glow *in* as the camera pulls out and `stormForkReveal` fades the fork in as it pushes back down, and the one thing the tests hold them to is that they never both leave at once: at every view in the range, one of the two is drawing.

**the fork is a prop builder in everything but name.** `(rng, height) => BufferGeometry`, base at zero, no scene and no context, six of them pre-built at mount and picked per strike by a hash. three columns of vertices rather than two, so the softness comes from an interpolated attribute instead of from a texture. the branch's fall is clamped against its own start, and that clamp is a bug that was there before the test was: a branch leaving low and falling far ends up *under* the island, as a bright wedge coming out of a hillside — visible only at the one zoom the fork is drawn at, which is the zoom no wide frame would have caught.

**the strike is scheduled where the rain is heaviest.** a slot only carries a strike if `showerAmount` at its own phase clears 0.35, so the comb is dense through the squall band, thin through the trailing one and empty in the clear spell. that is one curve doing two jobs again: retune the front's bands and the lightning moves with them, and a strike out of a clear sky is a shape the code cannot make.

**the rate is a share, not a speed.** `storm.rate` is the level each slot's own roll is compared against, which is why it can be dragged live — nothing is replanned when it moves — and why it is one of the two entries in `NOT_A_RATE` in the capture harness's own test. at 0 the front carries no lightning; at 0.66, the authored default, six of the comb's seven possible strikes fire.

**the tour could not see any of it, and this time no camera would have fixed that.** every other system in this scape is somewhere in every frame. a strike is somewhere for two thirds of a second in seven minutes, so what a pose has to name here is a *time*: `scape-shot.ts` asks `stormPeak` for the front's brightest strike and pins `weather.time` a fiftieth of a flash into it. the `storm` set is four frames — the archipelago at the default frame, the same instant at night, the striking island at 70 m for the fork, and a control a quarter of a cycle on where the front carries nothing at all. the control is the one that catches the failure this module is most likely to have, because a flash there would be lightning out of a clear sky.

**two draws per lit strike, and none at all the rest of the time.** the tier count is `stormFlashes` — none on `minimal`, one on mobile, two on desktop, three on ultra — and the whole system is `visible = false` outside a squall. the forks are six shared geometries of about a hundred triangles; the glows are one shared unit quad. `scape:map --stats` carries the storm line, because a comb that went empty, a site that drifted into open water or an island taking every bolt in the front are all invisible in a still and all one number here.

## the bow it leaves behind it

the front had five consequences by then and every one of them was the shower itself: rain falling on the reader, ground going dark, the year's white where it fell cold, a patch of matted sea one lead upwind, and lightning in the worst of it. all five are what a squall does while it is *here*. what a squall also does — reliably, at this latitude, on any afternoon it passes — is leave a rainbow standing over the water behind it, and the scape had none.

[`rainbow.ts`](src/scene/rainbow.ts) is that bow.

**it is drawn about the antisolar point, and that one fact is the whole module.** a rainbow is a circle centred on the point in the sky exactly opposite the sun, at 42° for the primary and 51° for the secondary. `bowPlace` is `daylight.ts`'s own solar arc negated — the same elevation on the other side of the horizon, the same bearing half a turn round — and everything a bow does falls out of that instead of being authored on top of it: it stands tall when the sun is low, sinks as the sun climbs, swings round the compass through the day opposite the light, and is gone by the middle of a summer day.

**the sun's place had to be read unfloored.** `DaylightState.direction` is clamped to just above the horizon, on purpose: a directional light that follows the real arc underground lights the terrain from below, inverts every shadow and degenerates the shadow frustum. that clamp is exactly wrong here, because the shape of the bow *is* how far under the horizon its centre has sunk. so the module solves `sunHeight` and `sunSwing` itself — the same two exported functions, the same clock out of the config — rather than reading the rig's lighting vector. it is the same relationship `nightsky.ts` has with the moon, and for the same reason.

**an orthographic camera cannot have a real rainbow.** this is worth writing down because the first design was a screen-space overlay and it cannot work. every ray through an orthographic frame is parallel, so the whole picture is one direction — there is no field of view for 42° to be 42° *of*, and a bow solved as a set of directions either fills the sky or misses it entirely. what the module draws instead is a real ring of the right opening angle, hung `rainbow.reach` frames out along the antisolar bearing and turned to face the camera. the proportions the eye expects come back, and the ring gains a second virtue by being a thing in the world: the far islands write depth, so the bow stands behind them without the module ever being told where a coastline is.

**and none from above the deck.** `bowReveal` is a window, not a ramp: it opens as the frame clears the yard and closes on the same curve the cloud deck comes in on (`deckReveal`). pulled out to the archipelago the camera is over the deck looking down through it at the sea, with no skyline for the arc to stand on — a spectrum painted over the water from there read as a decal on the map. the halo shares the curve. the `bow` and `halo` pose sets shoot at the `far` frame's 540 m for it.

**the sea takes the feet, and it takes them at an angle rather than at a height.** the same orthographic projection has no horizon line — an infinite ground plane fills the entire frame — so there is no place on screen to cut the bottom of the ring off at. the first cut was the water's own `y`, carried through from the vertex shader, and it is wrong in a way worth recording: the quad is turned to face the camera, so a cut at a world height is foreshortened by the camera's tilt, and this scape's tilt is a function of the *zoom*. the same bow would have lost a different share of itself at every view — a rainbow that changes shape as the reader scrolls. `bowHorizon` cuts in the sky's own angles instead: the centre is under the horizon by exactly the sun's elevation, so the horizon crosses the quad at that angle above its middle, and the apex clears it by 42° less the sun's elevation at every zoom. that is also the number `scape:map --stats` prints as `apex`, so the instrument and the picture read one geometry.

**it stands on the edges of a shower, not in the middle of one.** `bowLight` is `4·cover·(1−cover)`, which peaks where the front covers half the sky and falls to nothing at both ends of that. no drops, no bow; no gap in the cloud, no sunlight to disperse. one pass of the front has two bands and therefore four bows in it, and every one of them is the minutes the shower is arriving or the minutes it is leaving — which is where a rainbow actually is. a curve that simply followed the fall would have put the brightest bow of the front inside the darkest part of it, and the test that states this is the one worth keeping.

**and no bow over a snow shower.** the year already owns what falls — `weather.ts` couples the frozen share to `season.snow` — so the light is scaled by whatever share of the fall is still liquid. ice crystals do not disperse sunlight into a spectrum, they make a halo round the sun instead, and a halo is a different module.

**the spectrum is a hue ramp rather than six authored colours.** this is the one thing in the scape whose colours are not a palette decision: they are the visible spectrum in order, and any six tones picked by hand would be an opinion about sunlight. the primary runs violet inside to red outside; the secondary runs the other way, because it is a second internal reflection, and it is 0.42 of the brightness — nature's answer is about 0.43. `rainbow.saturation` washes the whole ramp toward white, and at 0 what is left is a fogbow: the same arc in the same place with the colour taken out, which is what a bow in droplets too small to disperse really looks like.

**the first version of the shading was a flat neon ribbon, and every part of that is worth writing down.** the hue ramp was right and everything around it was wrong. a symmetrical bell across the band, an even spectrum, one unvarying weight from foot to foot, a short fade at the horizon and a strong light on top — six saturated primaries laid additively over a nordic grade, cut in the shape of an arc. three fixes, and all three are things a real bow does:

- **the band is not a bell.** every wavelength has one angle of minimum deviation; light piles up against it and spreads to *one side of it only*. so each band is measured from its own red edge — the outside of the arc for the primary, the inside for the secondary — with a hard lip on that edge and a long soft tail past the violet. the tail is also why the sky just inside a primary bow is brighter than the sky beside it, which a bell has no way to say.
- **the violet end is dim.** an even ramp is six equal stripes, which is a flag rather than a rainbow. two thirds of the brightness comes off the short end, and what is left is the red-orange-through-green a photograph actually shows.
- **no shower is even.** two slow waves along the arc vary its weight down its length. they are functions of the angle round the bow and of nothing else — no clock, no noise texture, no seed — so the same frame captures the same bow, and without them the arc is a decal however well it is coloured.

the fade at the feet went from three degrees to eight for the same reason: at three, both arcs stopped dead at the same height and the ruled line across the bottom was the single thing that made the bow read as something stuck onto the sea. and the light itself came down from 0.85 to 0.65, because a bow is faint. the band width (`BOW_WIDTH` in `rainbow.ts` now, a constant rather than a slider) came down with it — the band carries its width in its tail now rather than in its core, so it is half a degree over the real 2.2° instead of a degree and a half.

**a shader that compiles on its own can still fail to compile in the scape.** the wave along the arc wanted to be called `patch`, which is a reserved word once three's own prelude sits in front of the source — and reserved in a way the raw text does not show: compiling the fragment source alone, in both webgl and webgl2, returned `OK`. what it cost was a whole capture run of `BOOTING` with zero draws, a boot that hangs on the spinner, and no page error anywhere. the log line that actually says it is in the scape's own program audit (`rainbow · Fragment shader is not compiled`), and the driver's reason only comes out of a `compileShader` hook. if a new shader ever boots to a spinner, that is where to look first.

**42° and 51° are not knobs.** they are where water disperses light, and they are the reason the module can claim to be a rainbow rather than a coloured arc. the four knobs that do exist shape it — how brightly it stands, how much of the outer bow there is, how wide the band is in **degrees of arc**, and how far out it hangs in **frames** — and `rainbow.reach` is the only one that decides how big the bow is in the picture. everything else in the sky is frame-sized for the same reason: a bow is at optical infinity and does not grow when the eye pulls back.

**this coast's opening frame has the outer bow in it and not the inner one.** at `daylight.time: 0.42`, midsummer, 68°N, the sun stands at 42.1° — a tenth of a degree over the inner arc's own angle, so the primary's apex is just under the sea and the secondary is nine degrees clear of it. that is correct optics and it is also a genuinely odd coincidence to have landed on. it is why the module gates on the **outer** arc rather than the inner one: gating at 42° would have switched the whole thing off through the middle of every summer day, at exactly the hours this coast still has a bow standing over it.

**nothing here has a rate, and `STILL` gains no line.** the arc's place is a function of `daylight.time` and `season.time`, its brightness a function of `weather.time`, and all three of those clocks are stopped at the top of the capture harness's list already. same as the tide, and not luck either: a bow with a phase of its own could only have been photographed by being turned off.

**the tour could not see it, and here the camera was not the problem twice over.** the six wide frames are parked on one phase of the weather that is not an edge of a band, and on an hour whose sun is over the inner arc. so the `bow` set moves the *hour*: `bow-morning` at 28° of sun with both arcs well clear of the water, `bow-low` at 10° where the arc is tallest, `bow-noon` for the one frame in the day that has only the secondary in it, and `bow-clear` parked in the heart of the same band as the control. the control must be identical to the reference; a bow there would be an arc drawn out of a curve that had stopped reading the front.

**one draw, no texture, four vertices.** the tier count is `rainbowArcs` — none on `minimal`, both arcs on every tier that is actually detected — and the mobile figure is the one worth recording, because it started at one and was wrong. between 42° and 51° of sun the secondary is the *only* arc over the sea, and this coast's midsummer noon sits inside that band: a phone given one arc would have had a blank sky through the middle of every summer day, to save a second band test and a second hue ramp. what 0 buys on `minimal` is real — no quad, no program, no arc — and the unlocked floor is the primary alone. the mesh is `visible = false` outside the two stretches of each band that have a bow in them and through every night. `scape:map --stats` carries the bow line, because a front no instant of which has a bow in it, or a phase parked where there is none, are both invisible in a still and both one number here.

## the ring the cold puts round the sun

the bow's own section ends on a sentence that was a promise: *ice crystals do not disperse sunlight into a spectrum, they make a halo round the sun instead, and a halo is a different module.* this is that module.

[`halo.ts`](src/scene/halo.ts) draws it, [`config-halo.ts`](src/scene/config-halo.ts) is its seven knobs, and `LAYER.halo` is where it sits in the transparent ladder — beside the bow, because the two hang at the same distance and in opposite halves of the sky.

**it is the bow with the centre moved to the other end of the sky, and nothing else about it is the same.** that is worth stating precisely, because "a second rainbow with different numbers" is what this would have been if the geometry had been copied rather than re-solved:

- **the centre is the sun itself.** `haloPlace` is `daylight.ts`'s solar arc read straight, where `bowPlace` reads it negated. so the ring *climbs* with the morning instead of sinking away from it, and the sea takes the bottom of it only while the sun is lower than the ring is wide. `haloHorizon` is `bowHorizon` with the sign turned over, and it is cut in the sky's own angles for exactly the reason the bow's is: this camera's tilt is a function of the zoom, so a cut made at a world height would take a different share of the same ring at every view.
- **the red is on the inside.** a prism bends short wavelengths further, so the angle light piles up against is *smallest* for red — the ring's sharp lip is its inner edge and the colour washes outward through yellow into white. the primary bow runs the other way. anyone who has seen both can tell which is which from that one fact, and it is why the ramp here is not the bow's run backwards: past the yellow the colours overlap each other and there is no violet in a halo to find.
- **there is more than a ring.** the same crystals settling flat rather than tumbling put a mock sun on each side of the real one and stand a colourless shaft up through it.

**21.84° is not a knob.** it is the angle of minimum deviation of the 60° prism a hexagonal ice crystal presents, at ice's own refractive index of 1.31 — the halo's answer to the bow's 42°, and `halo.test.ts` checks the written constant against the arithmetic so a future edit to one cannot quietly leave the other behind. water's 1.333 is nine hundredths away and a completely different sky.

**the mock suns move, and that is the half of the system worth having.** a plate crystal lies flat, so a sun above the horizon meets its faces at a slant, and light crossing a prism at a slant behaves as though the prism had a larger index than it has. `parhelionAngle` feeds that effective index — `sqrt(n² − sin²h) / cos h` — through the same minimum-deviation formula the ring uses, and the answer *grows with the sun*: 21.84° sitting exactly on the ring at sunrise, 24° at 20° of sun, 32.5° at 36°. past about 60.75° the effective index passes 2, `asin` runs out of range, and there are simply no mock suns — which is why the function returns `null` rather than a clamped angle. a parhelion pinned to the ring would have passed every other test in the file and been wrong in every frame but one.

**`dogLight` is the gate `parhelionAngle` is not.** the refraction stays geometrically possible to 60.75° long after the sight has gone: the patch spreads further round the sky and thins as the sun climbs, and by the middle of a temperate day there is nothing left to photograph. so the dogs fade out between 20° and 45° of sun. **on this coast that fade never bites** — the fall only freezes in the weeks either side of the polar night, and the sun does not clear 11° in any of them — and it is there because `daylight.latitude` is a knob (a config leaf for `--set` and the url). a reader who drags the coast to the tropics should get a ring with no dogs on it rather than two patches hanging off the edge of the quad, and `halo.test.ts` walks every elevation to prove nothing worth drawing ever reaches the edge.

**the pillar is not refraction at all.** it is the sun reflected in the flat undersides of those same settling plates, so it has no spectrum, no edge and no fixed angle — a column, as deep as the drift of crystals is. and a mirror lying flat throws a high sun away from the reader rather than towards them, so a pillar is a thing of the hour either side of sunrise and sunset and of no other. `pillarLight` takes it away by 9° of sun. there is no switch for that, because the sun's own height is the switch.

**it comes *before* the rain, where the bow comes after it.** the one piece of timing in the module, and it is the oldest weather lore there is written as a product. `haloVeil` is the shower sampled `halo.lead` further round the cycle — the band that has not arrived yet — times how little is falling here while it approaches. that peaks on the *approach* to a band, where `bowLight` peaks on a band's half-covered edges and the fall itself peaks in the middle. nothing in the module knows that high ice cloud runs hours ahead of a front; it falls out of sampling one curve twice.

**the frozen share is the whole switch between the two optics.** `bowLight` multiplies by `1 − sleet` and `haloLight` multiplies by `sleet`, and the year already owns that number. a week of rain gets a bow and no ring; a week of snow gets a ring and no bow; the fortnight of sleet between them gets a weakened version of each, which is exactly what that sky does. there is no flag anywhere saying so, and `halo.test.ts` states it as monotonicity in both directions rather than as a sentence.

**this coast's window is a fortnight at each end of the dark, and it is narrow for a real reason.** a halo needs three things at once — a sun up, an ice veil ahead of the fall, and a week cold enough to freeze what falls — and at 68°N the first and third are nearly exclusive. the weeks with ice in the air are the weeks around midwinter, and the middle of those is a polar night with no sun to put a ring round. what is left is the fortnight at each end of it: `season.time` 0.075 to 0.22 coming out of the dark and 0.78 to 0.93 going into it, brightest at 0.125 and 0.875 where the noon sun stands five degrees up and three quarters of the fall is frozen. **that is precisely the sky this sight belongs to**, and it was not arranged — it is where two independent curves happen to overlap on this coast.

**which means the system has four ways of being legitimately absent and they all photograph identically.** the bow has two. so the `halo` line in `scape:map --stats` carries them apart: `sleet` is the frozen share at the parked week, `veil` is the ice cloud ahead of the fall at the parked phase, `sun` is the elevation, and `best` walks the whole front for the brightest instant this week has. a `best` of zero with the sun under the horizon is a polar night; with `sleet` at zero it is a week that makes bows instead; with both up it is a coast that never gets one. the line says which.

**the tour cannot see it and neither can the bow's set,** so `--poses halo` is five frames and every one of them names a week as well as an hour. `halo` is the brightest week the year has; `halo-pillar` is the far side of the dark with the sun 3° up and the shaft most of what the frame is about; `halo-high` is spring with the sun at 15° and the mock suns walked outward off the ring, which is `parhelionAngle`'s claim stated as two pictures. the last two are controls, and there are two because there are two clocks to get wrong: `halo-rain` is the same front at the same phase in the midsummer week the scape opens on, and `halo-clear` is the coldest week with the front a quarter of a cycle on. both must be identical to the reference. a ring in the first is a module that stopped reading the year; a ring in the second is one that stopped reading the front; and each is a failure that looks exactly like a success from every other frame.

**one draw, no texture, four vertices, and the quad's own `y` is the sky's up.** this camera has a yaw and a pitch and no roll, so a camera-facing quad has the horizon square across it and the two directions the mock suns and the pillar need — along the horizontal circle through the sun, and straight up through it — are the quad's own axes. a camera that could roll would have to project the world's up into the quad and pass it in; this one would be passing in a constant. the tier count is `haloArcs`: none on `minimal`, the ring alone at the unlocked floor, and **both grants on every tier that is actually detected**, because the capture harness pins `--tier mobile` and a grant withheld there is a sight no still in this repository can ever show. the mesh is `visible = false` for the whole of every summer and the whole of every night.

## framing the sea

an orthographic camera's distance along its view axis changes nothing you can see — but it decides where the frustum's *bottom edge* sits in world space. let that edge drop under the waterline and the lower band of the frame is made of rays that start below the sea and point down; they can never intersect a horizontal plane above them, so the water simply stops partway up the screen.

[`camera-controls.ts`](src/scene/camera-controls.ts) therefore lifts the camera with the zoom rather than sitting at a fixed radius. it costs nothing — the projection is unchanged.

that distance carries a second, non-obvious load: the atmosphere reads it to place the fog, as `near = radius - viewSize * 0.9`. clearing the waterline needs *less* distance the steeper the view gets, so once tilt became a function of zoom the lift began to swing — and with it the fog band, which collapsed onto the camera and washed the frame grey at high elevations. the lift now has a floor proportional to `viewSize`.

## the two sides of a hill

the ground knew how *steep* it was and never which way it was **turned**. slope magnitude has been in the height field since the first terrain — it is what puts granite on anything too steep to hold soil — and at this latitude the bearing is the stronger of the two facts about a hillside. a sun that transits at 45° in june and never clears the horizon in december throws a face turned away from it into shade for the whole year: it stays damp, it grows moss rather than grass, and it holds its snow for weeks after the opposite side has lost it. an island lit from one side and *coloured* from none reads as a relief map with a lamp on it.

[`landscape/aspect.ts`](src/scene/landscape/aspect.ts) is the whole rule, and it is three small pure functions: which way a shaded face points, how shaded a given normal is, and what band of altitude holds the damp. the two halves that consume it are deliberately far apart — the ground colour is built once on the cpu, the snow line is resolved per fragment on the gpu — and neither is the other's authority. they agree because they run the same arithmetic on the same two inputs.

**which way is shaded is `daylight.azimuth`, not a hard-coded north.** the scape's compass is that knob and nothing else, so swinging the sun round swings the mossy side of every hill with it. it is deliberately the *season's* sun rather than this instant's: lying snow and standing moss are both the average of a year's light, and an aspect that tracked the hour would be a hillside changing substance between breakfast and noon.

**the ground gains moss on one side and loses its damp on the other, and those are not the same move.** `terrain.aspectMoss` leans the shaded faces toward `palette.moss`; `terrain.aspectBleach` leans the sunward ones toward `dryGrass`, which is the colour the altitude bands already use for grass the summer has had. two lerps rather than one against a signed amount, because a shaded slope *gains* something the sunward one merely lacks. both run over the altitude bands and **under** everything people made: a cart road, a tilled plot and a trodden path are all ground with the plants taken off it, so none of them has an aspect to read.

**the snow line swings rather than the cover thinning.** `season.snowSwing` is metres, and they stay metres — how far up a hill the last snow survives is a fact about the latitude, not about the world's width or the frame's. the shaded face keeps its cover that much lower than the side the sun has been on, so a thaw eats the south face first and leaves the north one white, which is what a thaw looks like. fading the cover instead would have been a snow field going transparent, which is what nothing does.

**it rides in a varying that already existed.** `vScapeUp` was one float carrying the normal's `y` for the grain and for lying snow; it became `vScapeFace`, whose second component is the aspect — and whose third is the wind's, added by [the drift](#the-side-of-the-hill-the-weather-is-on) below. a driver that packs before it eliminates gives a lone float a whole slot, so the companion float this could have been would have cost four times what riding along here does. foliage declares neither: a grass tuft is a scatter whose facets point every way at once, so its season resolves the aspect to a constant — and a hillside of grass still changes with the aspect, because the ground it stands in does.

### it is a bearing times a steepness, not a dot against the normal

the first cut dotted straight against the horizontal part of the world normal, which carries the steepness for free and is elegant and wrong at this scale. this island crowns at nine metres over a forty-metre radius: it runs at about a fifth of a grade nearly everywhere, so *everything* came out at a fifth of the aspect it should have had and the entire pass measured `same` at every pose. the steepness still gates the answer — level ground has no aspect and must not be given one — but it gates it over `0.02..0.18`, which is the range this ground actually occupies, rather than over the whole way to a cliff.

the same measurement moved two other numbers. `terrain.aspectLine` was five metres, chosen so the moss handed over to the heath band; these hills crown at fifteen, so a line at five gated the aspect out of exactly the steep upper ground that has the most of one, and it is eleven now — the band gives out on the bare crowns, which is where a northern hill this size actually loses its cover. and `palette.moss` was authored close enough to `meadow` that six tenths of the way toward it moved the ground by a fiftieth of a channel: **a lerp can only carry a surface as far as the colour it is aimed at**, and no amount of strength knob substitutes for a target worth reaching.

### and the tour could not see any of it

the third time this has been written down, and the same lesson each time. `--poses tour` came back `same` at all six frames on a change that repaints every hillside in the archipelago — and the tour was right. `default` and `far` frame the whole world, where an island is forty pixels across; `near` at ten metres stands in the farmyard, which is level ground painted over by the yard, the track and a thousand instances of grass; `night` is a diffuse-colour change on ground nobody can see. the one subject that could have shown it — an open hillside — is in none of the six.

`--poses aspect` is one more set added for this reason. the fell is the subject because it is the steepest ground in the archipelago and the least built on, so what is in frame is ground rather than farm. `aspect` and `aspect-turned` are the same hill from opposite headings, which is the claim in two pictures: the face that is dark and green from one is pale from the other. `aspect-thaw` is a *thaw* rather than midwinter — at `season: 0.02` the cover is 1.0 and a line that has run off the top of the island cannot be seen to swing, where 0.16 leaves two thirds of it and where the line falls is the whole picture.

one number in the instrument had to be named rather than trusted, too. the ground tint is a **wide, low-amplitude** change — every slope on five islands, none of it by much — and `scape:diff` defaults to a per-pixel tolerance of 0.1, which is a tenth of the full colour range and is built to catch a thing appearing rather than a surface leaning. at `--tolerance 0.04` all four aspect poses report `CHANGED` with blocks up to 75%; at the default only the snow line's swing clears it. both readings are in the pull request, because quoting only the flattering one is how a tolerance becomes a way of not looking.

## the side of the hill the weather is on

the snow line had two facts in it and both were about **melt** — a height where cover starts, swung up and down the hill by how much sun a face takes. neither is a fact about where the snow *landed*. at this latitude that is the stronger of the two: snow falls through a wind that never stops, and a winter's worth of it ends up scoured off every face turned into the weather and banked metres deep against every face turned out of it. an island evenly whitened to one contour is an island somewhere with no wind in it.

[`landscape/drift.ts`](src/scene/landscape/drift.ts) is the second swing, and it is the aspect rule with a different compass in it. `driftDirection` is the only new geometry — the direction a *sheltered* face points in, which is the direction the wind blows toward, so it is `wind.bearing` with no negation anywhere. everything after that is `faceAmount` from [`aspect.ts`](src/scene/landscape/aspect.ts), which is why that function no longer has the sun's name on it: there is one "which way is this face turned" in the scape and both agents ask it.

**`season.snowDrift` is metres, and they stay metres**, for the reason `snowSwing` is. it defaults to 3.4, which is deeper than the sun's 2.2 and is the one number in the section measured rather than chosen: these islands stand five to twenty-three metres out of the water and 77% of that is already over the line at midwinter, so a swing under about two metres only re-shades ground that is white either way. 0 is the winter the scape had, and there is no boolean beside it.

**it is the same normal, read against a second bearing, in the same varying.** `vScapeFace` is a `vec3` now: `y` is the sun's aspect, `z` is the weather's, and the vertex stage normalises the horizontal turn and shapes the steepness gate **once** and dots it twice. a `vec3` occupies the varying slot the `vec2` already had, so the whole system costs two dot products, one subtraction and one `mix` — no texture, no fetch, no bake, no program, nothing per frame, and **the same on every tier**, which is why it has no `quality` entry: a system that costs a handset nothing does not need defending from one.

**the lee is the smoother surface.** a drift is packed by the wind that built it; a scoured face keeps only what fell straight down. so the roughness the snow mixes toward is itself mixed between 0.78 and 0.56 by the exposure — weighted by the cover, so ground with no snow on it has no drift to be smooth whichever way it faces. it is one more `mix` on a term the fragment already holds, and at a low winter sun it is most of what separates a bank from a dusting.

**the cpu half is a *measurement* rather than a second implementation.** nothing in the scene calls `snowCover`; the gpu owns the pixels. what calls it is `measureDrift`, which walks the world and reports what the cover *is* — and the constants it shapes the cover with are the same four the shader is built from, interpolated into the glsl from this module rather than written down twice. the aspect section above says its two halves "agree because they run the same arithmetic on the same two inputs"; this pair agrees because there is only one copy of the numbers.

**the finding is a pair of shares, and neither alone is one.** `scape:map --stats` gained a `drift` line per island: `cover 68.1% -> 68.9%` is the same deep winter without the wind's swing and with it, and the interesting thing about the home island is that those two numbers are nearly equal while `bared 10.1%  banked 11%` says a fifth of the island changed. the wind **moves** the winter rather than adding or removing one — which is exactly what a redistribution should look like in a total, and exactly what no single share could have told you. `swing` is the metres the island's own ground earns out of the metres the knob offers: 6.8 of a possible 6.8 everywhere, because a coast this warped has a face pointing every way.

**and the tour could not see any of it — the fourth time this has been written down.** `winter` moved 0.07% with a 2.9% max block and reported `same`, and it was right to: at 1 520 m every island is a white lozenge and whether one *side* of a ridge came out from under the cover is a question about forty metres of hillside. `--poses drift` is four frames on the fell island — the tallest ground in the archipelago with no ice cap on it, because a run about lying snow cannot be judged on the one island where the white is mostly not snow. `drift` is the hillside as it now is, `drift-even` is the same frame with `season.snowDrift=0` and is the control, `drift-lee` turns the weather right around and has to take the bare ground to the far side of every ridge, and `drift-near` is 45 m, where the scoured face and the packed bank either side of one shoulder are surfaces rather than a tone. the set reads `drift` 3.50% / 55.2% `CHANGED`, `drift-near` 5.51% / 87.4%, `drift-lee` 0.81% / 35.2% — and `drift-even` **0.00%, `same`**, which is the one worth reading twice: the control is byte-identical to the reference, so `snowDrift = 0` is the winter this scape had rather than a very close approximation of it.

**nothing here is in `STILL`, and `scape-shot.test.ts` had to be told why.** the rule that guards captures reads candidates off the overlay by *name*, and `snowDrift` ends in a word that pattern treats as a rate. it is not one: it is metres, resolved from a bearing and a ground normal, and both of those are as still in a capture as the hillside is. zeroing it would mean no capture of this scape ever had a drift in it — the same failure `storm.rate`'s exemption names.

## the cliff the sea cut

every coast in this scape met the water the same way. `terrain.shoreBand` grades the first metres above the waterline into a beach, the coast warp gives that beach a shape, the dune belt lays sand on the shore the weather is on, and after that one island's shore is every other island's shore turned round a bit. which leaves an archipelago of hard granite standing in the north atlantic with **no rock face anywhere on it**.

a real coast of this kind is two coasts, and which one you get is decided by the ground the sea arrives at. where it meets ground that shelves, it makes a beach out of what it takes. where it meets ground that already stands up to it, it takes the foot out from under it and leaves the rest standing — and what is left is a cliff with a wave-cut platform at the bottom of it. [`landscape/crag.ts`](src/scene/landscape/crag.ts) is the second of those two.

**the siting rule is a gradient, and that is what keeps the two landforms apart.** the search walks the island's own waterline and measures how fast the bare coast climbs over the first ten metres inland on each of forty-eight bearings, then puts the headland on the best one that clears three refusals: not within an arc of the sand, not across the beck's mouth, and not on a coast under `crag.steep`. that last one is the graceful absence — at 0.35 the bold coasts qualify and the shelving ones do not, and the ridge island, whose steepest coast climbs 0.18, gets nothing. an archipelago where every island grew a cliff would be an archipelago with no reason for any of them.

the refusal of the weather shore is not bookkeeping. the dune belt is there for a physical reason — a windward coast with a sand supply builds a ridge — and steepness is the property that actually decides which of the two a coast becomes. reading it means the two systems *partition* an island instead of drawing over each other, and it is why the home island's crag comes out at 322° with the sand at 74°, on opposite sides of the same ground.

**it only ever raises.** a cliff is the rock the sea did *not* take, so the height field's contribution is a headland standing over the coast either side of it, never a bite out of an island the farm was already sited on. that is the invariant, it is what makes the landform safe to fold into ground that the yard, the plots, the track and the pasture were all sited against, and `scape:map` prints it as `cut` — metres of ground the crag took away, which is zero. the profile, walking in from open water: the platform for `crag.bench` metres, awash at `crag.awash`; the talus ramped against the bottom of the face; the face itself, seven metres of drop gathered into three and a half of ground, which is about seventy degrees; and the top held at the lip and then given back to whatever the island was doing anyway.

**the platform reads the sea floor, because a shelf is rock the sea cut down rather than a width somebody authored.** the first cut of this had `bench` alone, and off the home island's steep coast — where the bed falls four and a half metres in the first five — it stood the outer half of the shelf on invented rock over open water. `crag.depth` is the veto: no platform where the bed is deeper than 2.2 m, faded out over 1.2 m more. the shelf is now as wide as the ground allows, which is a ledge on a bold coast and the full width on a shelving one, and neither is written down anywhere.

**one field decides the lip and the clefts, and it has to be one field.** `weaknessAt` is two octaves of value noise sampled *along* the shore — the dune belt's blowout construction, because a cleft in a cliff and a gap in a dune ridge are the same kind of fact about the same kind of coast. read gently it takes up to a quarter off the lip; read hard, through a `smoothstep`, it takes the rock away altogether and leaves a geo cut back into the line. a cliff with clefts punched through an otherwise constant top reads as a wall with doors in it; a top that wanders and gives out where it has wandered lowest reads as rock. the home island's headland measures `lip 6.28m` and `low 3.23m`, which is the claim as two numbers.

**the paint is one lerp, and only at the foot.** the face pays for itself — it is seventy degrees of ground, and the terrain painter's existing scree rule takes anything past 0.78 of slope to bare rock without being told a crag exists. what the slope cannot see is the *platform*, which is flat, low and wet, and which the altitude bands would otherwise paint as the pale shingle beach of a coast that has no beach on it. so `palette.seaRock` goes down by `cragFoot` — its own entry rather than a darker `scree`, because rock that never dries is a different substance from dry stone with lichen on it.

**the talus is a prop rather than a slope rule.** what puts blocks on a platform is the face standing over it, not the ground under it, so a scatter keyed on steepness would put stones all over the cliff and none at the bottom of it — precisely backwards. `dressing.talus` is thrown at the whole archipelago and kept by the crag's own foot share, the way marram is kept by the belt's claim, so an island with no cliff pays only for the darts that missed. [`buildTalusBlock`](src/scene/props/stone.ts) is angular where the erratic is rounded, wider than it is tall because a fallen block comes to rest on its broadest face, and carries no lichen at all, because it spends half of every tide underwater. it is stamped last in `dressGround`, where the peat ricks are, because that is where the newest batch goes.

**the palette moved out, because the config hit its ceiling.** `config.ts` carries a 850-line limit that its own note says is to be answered by *slicing a subject out*, schema and numbers together — the way `config-guard.ts`, `config-treeline.ts`, `config-dunes.ts` and now `config-crag.ts` were. this run's three new entries were what ran it out, so [`config-palette.ts`](src/scene/config-palette.ts) is the fifth slice: every colour in the scape with its own reason beside it, spread back into `SCAPE_CONFIG` there.

**one coastline, two landforms.** the belt and the crag both need the waterline solved per bearing, and both need the falloff's own ground rather than the drawn one. that march was private to `dunes.ts`; it is [`landscape/coast.ts`](src/scene/landscape/coast.ts) now, and both read it. two implementations of "where does the island end" would have agreed on the day the second was copied and drifted the first time somebody widened the falloff band.

**what it cost the rest of the scape, measured rather than assumed.** the first cut held the lip for twenty-six metres inland, and `scape:map` said what that was worth at once: the tarn search — which looks for the least tilted acre an island has spare — moved the home island's pool out of the high ground and onto the clifftop, and the ridge island's pier vanished because the platform had closed its way out. `crag.back` is fifteen metres now, which is a rim rather than a plateau, and `crag.steep` leaves the ridge island alone. what remains is one thing: the home island's peat bank moved along the moor from (29.3, −18.3) to (33, −22), because the ground it was cut into is the headland now. every other line in the block — the yard, the track, the tarn, the mill, the chapel, the smokehouse, the landing, the harbour, all three piers, the causeway, the beacon, the croft, the waterways, the strand, the skerries and the seals — is unchanged.

**three tests were measuring against a ground that had never existed.** `tarn.test.ts`, `peat.test.ts` and `icecap.test.ts` each rebuilt "the field the search measured" by hand and left the coastal landforms out of it. that was harmless while the only one was a dune belt, which never stood where a pool's rim or a cutting's moor was; a seven-metre headland is not harmless, and the ice cap's is the sharpest of the three, because its thickness is the *difference* between the drawn field and that one — so a crag missing from the bare side reads as a metre of glacier standing on a coast the cap has never reached. all three now build the field `surveyScape` builds.

**one pose in the tour did move, and it is the cost already written down here.** `near` is ten metres of farmyard forty metres from any cliff, and it came back 16.72% changed with the grass, the crops and the cobbles re-dealt around buildings that had not moved a centimetre. the archipelago's ground cover is thrown by one world-wide dart sampler against one rng stream, and every acceptance test reads the ground — so a landform that changes the ground *anywhere* changes what the first dart to land on it sees, and every draw after that one re-deals. moving the new scatter to the end of `dressGround` was tried and does not fix it: the shift is the terrain, not the scatter. the fix is the one the sixth island's section already named — a scatter stream per landmass — and it is a run of its own.

**and the tour could not see the crag itself — the fifth time this has been written down.** a headland is 45 m of one island's shore, fifteen metres deep, and every frame in `tour` is aimed at the middle of the archipelago or at ten metres of farmyard. `--poses crag` is four frames on the home island's steep coast at world (39, −30): `crag` at 110 m holds the face, the platform and the ordinary shelving coast either side, and the contrast between the three *is* the landform; `crag-near` at 38 m is the only frame where a talus block is more than a pixel; `crag-sea` turns the camera to 135° so the cliff is seen along rather than square, which is the view that says whether the lip wanders; and `crag-bare` is the control — the identical frame with `terrain.crag.height=0`, which is the coast this island had before the run. the pair is the measurement: 3.59% of the frame differs between them at 110 m, on an arc that is a seventh of one island's coast, and both frames draw in **65 draw calls**, which is the cost claim as a number rather than an estimate. `scape:diff --poses crag` itself hung after the first head-side frame and was killed; the set was taken with `scape:shot`, which puts the landform and its own control in one run and needs no reference build at all.

## the ground the tide walks across

every coast in this scape answered the sea by standing up to it. the beach shelves, the headland plunges, the blown sand piles behind the strand — and all three are shores the water arrives at and leaves again within a metre or two of where it was. which meant the tide raised in `tide.ts` was very nearly invisible: 0.8 m of spring range on ground climbing at a metre in four moves the waterline about a metre and a half, and a metre and a half at the tour's zooms is nothing. the section that added the tide said as much, and photographed it on the gentlest beach on the home island to get two metres out of it.

a saltmarsh is the coast that answers the other way, and [`landscape/saltings.ts`](src/scene/landscape/saltings.ts) is it. where a watercourse carries silt into water too sheltered to take it back out again, the sediment settles until the flat it builds stands at about the height the tide floods to — and then stops, because ground the sea has stopped covering gets no more silt. what that leaves is a shore with almost no gradient at all, and on a shore with no gradient the same tide walks the waterline *tens* of metres. `scape:map` reads seventeen on the sound island.

**it is a level, not a thickness.** that is the one decision the rest of the landform follows from, and it is what makes it a different thing from the two coastal deposits already here rather than a third variation on them. a dune belt authors a *thickness* of sand and lays it on whatever the coast is doing; a crag authors a *profile* and cuts the coast to it. a flat authors one surface and fills toward it: `fillSaltings` raises whatever it finds toward the level and leaves alone anything already standing above it. so the marsh ends up occupying the inlet, the back of the bay and the hollows rather than a band of fixed width — the coast decides the shape, and the config decides only the height. it is also the invariant, stated in `saltings.test.ts` against a control field: **the fill only ever raises ground.** a lerp toward the level would cut as readily as it fills, and what it would cut is the one place it must not — the bank the marsh runs up against, which is where the difference between the two heights is largest.

**the two ends of the profile are the two ends of the tide.** `saltings.top` is 0.34 m over mean water and `saltings.slob` is 0.3 m under it. half the spring range is 0.4 m and half the neap range is 0.18 m, so the marsh top is covered by every spring high water and by no neap one, and the seaward edge is uncovered by every spring low water and by no neap one. that is not a taste: it is the definition of the ground. above high water of every tide there is no salt and the turf would be a hay field; below high water of all of them nothing roots at all. the test states it as a fact about those two numbers and `tide.range` rather than as a comment, because the pair only means anything together.

**which shore is not searched for.** the dune belt walks the compass for the weather side and the crag walks it for the steepest gradient; this one is *told*. silt is delivered, and the only thing in this archipelago carrying any is the beck, so the arc is centred on the channel's own mouth. what the search does instead is refuse: the sand's coast, which is the weather shore by construction and the one coast with no shelter on it, and the rock's, which is ground the sea is taking away rather than putting down. sand goes where the weather puts it, rock stands where the sea cut it, silt settles on the coast that is doing neither — and on this archipelago that is three islands in six, with the home island among the refusals, because its beck comes out through the dune belt.

**the refusal is the mouth's, not the whole arc's.** the first cut of it refused a bearing whose arc overlapped a neighbour's at all — the two half-arcs added together — and the belt's half-arc is fifty-eight degrees, so between them the two refusals took half the compass and four islands in six lost a marsh to a coast neither landform had anything on. what is refused now is the *mouth* being inside a neighbour's arc. a marsh whose middle is clear of the belt may still shade into the tail of it, and that is what two coastal deposits do where they meet: both have faded to nothing by their own arc anyway.

**it is the one deposit that can take a place away, and it did.** sand under a barley plot is still a barley plot, which is why the dune belt is solved before the farm is sited and the levelling simply flattens whatever ends up under a field. silt in a harbour is a harbour with no water in it. solved in the same position, the flat silted the meadow island's harbour until `solvePier` could no longer find a berth with a way out of it and the island's trestle vanished — a whole built thing traded for a landform, which is not a trade. so the marsh is settled *after* the two banks, told to miss them, and the ground everything downstream reads is rebuilt with it. that is the causeway's own order, argued out in `joinTheRock`, for the same reason, and `siltTheMouth` next to it is the same shape of function. `saltings.clear` is thirty-four metres, sized against the pier rather than guessed: the root stands a shed's footing along the bank from the boathouse, the run reaches `pier.reach`, and the offing is measured past the head of that.

**the bottom has a veto, and it is what makes the outer edge ragged.** accretion is the sea filling water it has nearly filled already; it does not build a bank out into a sound. so no silt settles past `saltings.shoal` of depth on the falloff's own bed — the same `coastBedAt` the belt and the cliff are written against — and the flat's seaward limit is therefore the 3.6 m contour rather than an arc somebody drew. without it the reach alone decides, and on a bearing where the bottom drops away inside the band the flat comes out as a wall of silt standing in open water.

**the gutters are a ridge in a noise field, not a threshold on one.** a marsh is not a table: the water that floods it has to get off it again, and what it cuts is a branching system of steep-sided gutters. they are the one feature stopping a surface this level reading as poured concrete. the field is sampled in the flat's own frame — quickly along the shore, slowly across it, and sheared by the distance out so the channels meander — and the cut is taken where the field passes *through* its own middle. a `smoothstep` on the field itself would flood half the flat and leave the other half standing; a ridge gives a narrow line with marsh either side of it, which is what a creek in a saltmarsh is. they deepen seaward, because a creek is the ebb's route off the flat and dies out at its head.

**three paints and one of them is new ground.** `palette.slob` is tidal mud and `palette.saltings` is salt-marsh turf, and both are their own entries rather than a darker `silt` and a greyer `meadow`, for the reason `wrack` and `moss` are: the deposit is a different substance from the one nearest it in the ramp, and a second name for an existing tone is how two colours in one scape drift apart on the first retune. what the painter reads is not the claim, though — it is `saltingsFace`, the claim narrowed to ground standing at about the level the silt filled to. the claim is the *shape* of the flat and says nothing about what the ground inside it is doing, so a paint keyed on it alone runs mud and salt turf twelve metres up the bank behind.

**cordgrass is the third tuft, and it is built as one on purpose.** the meadow grass lies over, the marram stands up, and this one spreads: seven blades at half the marram's height, in a clump twice as wide, because a saltmarsh reads as a *surface* rather than as a field of tussocks and the way to draw a surface out of instanced clumps is to make each one short and wide enough to close with its neighbours. it takes the flat's own turf share as its roll, the way the marram takes the belt's claim, and the ordinary sward is refused above a quarter of it — the dune's `SWARD_SMOTHERED` written for the other deposit and held lower, because sand refuses turf mechanically and a saltings refuses it outright. one more `InstancedMesh`, and no draw call at all on an island with no marsh: the darts that miss cost the dart.

**and the tour could not see any of it — the sixth time this has been written down.** every frame in `tour` is aimed at the middle of the archipelago or at ten metres of home farmyard, and the home island is one of the three with no marsh on it. `--poses saltings` is four frames on the sound's flat at world (−378, −557): `marsh-low` and `marsh-high` are the identical frame half a cycle of `tide.lag` apart, which is the `tide` set's own argument — two frames at two hours of the day differ by the light as well, and the light is the larger signal — and **8.63% of the frame changes between them** with every vertex, every instance and the whole sky identical. `marsh-near` at a 34 m view is the one where the gutters, the mud and the cordgrass are three things rather than one brown patch, and `marsh-bare` is the control at `terrain.saltings.top=0`.

**all four take `tide.spring=0`, and finding out why is the thing the set taught.** the first cut of them was shot on the default day, which is a quarter moon, and the pair came back with the flat untouched — because the marsh's two levels are deliberately outside half the *neap* range, so at neaps the water neither covers it nor leaves it. that is the landform working rather than failing: the only month a saltings can be photographed in is a flat one, which is the same override `causeway` takes for the same reason. what is worth saying plainly about the set is that its framing is oblique — the tilt is derived from the view size, so at 70 m the camera is nearly level and the flat is read across rather than looked down on. the numbers are the primary evidence here and the frames are the second.

## the rock the headland left behind

the crag gave this coast a cliff. a cliff is not the end of what a sea does to a hard shore, though — it is the middle of it. the sea goes on working the weakest line in the face, and a weak line worked long enough becomes a geo, then a cave, then an arch; and when the arch falls, the seaward end of it is left standing in open water with nothing joining it to the land. [`landscape/stack.ts`](src/scene/landscape/stack.ts) is that last step, and it is the one landform in this scape that is *made* of the absence between itself and the island.

**it is written against the crag, not against the island, and it has no siting search at all.** every other landform here walks the compass: the belt looks for the weather shore, the headland for the steepest gradient, the marsh is told the beck's mouth. a stack cannot be anywhere a headland is not, and on a headland it can only be off the line the sea was able to cut behind — which is `weaknessAt`, the field `crag.ts` already uses to wander the lip and punch the clefts. so `solveStack` is *handed* the bearing, the arc, the lip, the platform's width and that field, and spends its whole search on the one question the cliff cannot answer: is there water out there to have left a pillar standing in? the stack therefore stands off the low part of its own cliff line, and `stack.test.ts` states that as a fact — the drawn clifftop behind the pillar is below the headland's mean.

**the pillar is held on the crag rather than beside it in the survey.** `Crag.stack` is one field, `raiseCrag` folds both in one call, and `createHeightField`'s argument list did not grow. that is a small decision with a large consequence: there is no way for anything downstream to be holding a crag whose stack was solved against a different arc, a different lip or a different cleft field, and the composite height field composes two landforms at the cost of one.

**it only ever raises, and the gut is not cut.** the water between the pillar and the coast is the sea floor that was always there — the column is stood up seaward of the platform's outer edge, and the gap is left alone. that is what makes the landform safe to fold into a coast the harbour, the pier and the five waterways were already solved against, and the numbers say it held: `waterways 5 legs 2515.7m connected OK wet OK clearance 0.54m` and `boats 5 separation 115.79m conflicts 0` are identical before and after. the raise is two terms and they are deliberately different kinds of number — the talus is a *thickness* laid on whatever the bed was, because what falls off a stack lands under it; the column is an *absolute level* over mean water, because it is the old clifftop and a clifftop is not a depth below anything.

**the refusal is the depth, and it is what makes the block worth printing.** `stack.water` is 1.2 m of bare seabed under the foot, read off `coastBedAt` for the reason every coastal landform here reads it: the shore band flattens the first metres under every waterline in the archipelago, so a depth taken off the drawn ground would say every coast has the same water off it. a headland whose platform runs out into shallows gets nothing — anything the sea cut off there would be a skerry, and there are already fifty-nine of those. the ridge island has no crag, so it has no stack either; the other five each carry one, standing in between five and fifteen metres of water.

**`scape:map` prints the gap it measures, not the one the config asked for.** `stack.gut` is 7 m from the platform's edge; what the block reports is the submerged run walked back from the foot on the drawn ground, which comes out between eight and twelve. the two are different questions, the same way the peat face's `standing` is a different question from its `depth` — and this one is the landform's whole claim. **from every pose this scape is ever drawn at, a pillar ten metres off a headland and a pillar welded to the end of its own platform are the same dark shape against the same sea.** read here they are `gut 9.5m` and `gut 0m`, and the line says so in words when it happens. `freeboard` is the second invariant and it is the tide's: a crown the spring tide covered would be a landform that appears and disappears twice a month, which is a skerry again.

**the crown is a share of the lip, and it is the section's whole argument.** written as metres it would be a pillar overtopping the home island's six-metre clifftop and a stump under the fell's nine. written as `stature` — 0.85 of the level the crag was *authored* to stand at — one number puts a proportionate rock off every headland in the archipelago, and the ceiling on it is the cliff rather than taste: the weakness field takes up to a quarter off what actually gets drawn, so a stature much past this stands a pillar over the headland it came out of. the crown also *dips*, a metre of fall across ten of rock and seaward, off the vector `raiseStack` already has — a flat top reads as a cut-off cylinder from the one angle this scape is ever seen from.

**the girth is the one number traded against the grid rather than against the coast.** a real stack is slimmer than five metres of radius. the home island's patch is drawn at 0.68 m a quad on the ultra tier and 2.33 on the mobile one, so ten metres of rock across is fifteen quads and four — and slimmer than that is a landform the mobile tier draws with two, which comes out as a spike belonging to the tessellation rather than to the rock. the sides are the same trade: the taper spans the outer third of the plan, which is 1.7 m of run against ten of water, and the terrain draws it as a face in the eighties without ever being asked for a vertical one.

**it costs nothing to draw.** the pillar is terrain — it is folded into the height field before the patch is tessellated, so it adds no draw call, no instance and no texture, and the `stack` poses come back at the same 59 draws the bare control does. the paint is free for the same reason the cliff face is: the terrain painter's scree rule takes anything past 0.78 of slope to bare rock without being told a stack exists, and the sides are steeper than that everywhere. the mobile tier gets the landform at its own grid rather than a cheap version of it, which is the tier rule working the way the ice cap's does.

**the map found it on its own.** the archipelago's land share moved 18.9% → 19.1% on the home island, because a pillar standing six metres over the sea *is* land. it did not need a line of code.

**and the tour could not see any of it — the seventh time this has been written down.** a pillar ten metres across, sixty-seven metres from the world origin, is four pixels at the tour's default zoom and nothing at all once the headland is between it and the camera: every pose in `tour` came back `same`, at 0.00% to 0.03% changed, on a run that put five new landforms in the archipelago. `--poses stack` is four frames on the home island's pillar at world (57, −35): `stack` at 90 m holds the cliff, the gap and the rock as three things; `stack-near` at 26 m is the only frame where the taper and the blocks round the foot are surfaces; `stack-sea` is the same subject from the far quarter, where the pillar comes up against open water instead of against its own headland; and `stack-bare` is the control at `terrain.stack.stature=0`, which is the coast this archipelago had before the run. the pair is the measurement, and the two frames differ by more than the rock: the camera's focus point is *on* the pillar, so the control — which finds ten metres of water there instead — sits its whole frame somewhere else. `scape:diff --poses stack` was tried first and hung after the head-side build, exactly as `--poses crag` did; the set was taken with `scape:shot`, which puts the landform and its own control in one run and needs no reference build at all.

## the hut the summer grazing needed

four of the six islands now carry a shieling: one room of drystone under a turf roof, out on the hill above the head dyke, with a half-circle fold walled onto the back of it and a footpath worn all the way up from the farm. it is the first building in this scape that stands where the *work* is not. the farm is on its levelled shelf, the smokehouse is at the boats, the mill is on its shoulder, the croft is on the rock somebody rows to — every one of them is where somebody already had a reason to be. hill ground this poor grows a bite of grass for about ten weeks a year and nothing else ever, so the stock go up to it in june and somebody goes with them, and the walk is too long to do twice a day.

the search is [`landscape/shieling.ts`](src/scene/landscape/shieling.ts), the stones are [`props/shieling.ts`](src/scene/props/shieling.ts), and the three knobs are [`config-shieling.ts`](src/scene/config-shieling.ts).

**it is the one search whose distance term has the wrong sign on it.** every other placement in the scape pays to be *near* something — the bank, the wind, the boats, the farm. this one pays to be up, and the walk is a mild penalty rather than the prize. a metre of rise is worth about two metres of walking, which is why a hut on the shoulder above the steading loses to one on the fell behind it.

**it is sited against the same summit the head dyke is.** `summitOf` moved out of [`landscape/dyke.ts`](src/scene/landscape/dyke.ts)'s private half and took the ground and the reach as arguments instead of a whole `DykeSearch`, because two searches each finding their own idea of where the top of an island is, on two grids, is how a hut ends up on the wrong side of a wall. the wall is drawn 0.38 of the way from the farmyard's ground to that summit and the hut stands above 0.55 of it, so the ordering is a fact about the numbers rather than a hope — and [`shieling.test.ts`](src/scene/landscape/shieling.test.ts) states it as a fact about the data on every island that has both.

**the burn decides whether, and the grazing decides where.** ten weeks of milking is ten weeks of scalding pails and nobody carries that up a hill, so a site has to be within fifty-five metres of the beck's centreline — and barred from the channel itself, which is the ice's rule and the dyke's applied to a building. it is the gate that actually bites: on the sound island it takes sixty-four stations of qualifying grazing down to seven, and at forty metres it takes them to one and the island loses its hut. an island whose ridge fed no beck drops the gate rather than being refused by it.

**two islands get none, and both refusals are worth reading.** the shield is the one the head dyke also refuses — its high ground is under the ice cap, and a summer grazing under a glacier is not a grazing. the ridge island is refused by its own size: twenty-seven metres of land radius puts the whole of its hill inside the twenty-five-metre walk, so the only ground the sweep is allowed to look at is the ground falling away from the top. a place you can see from your own door is not somewhere you go for the summer.

**the sweep had to be denser than it looked like it needed to be.** at 36 bearings by 14 rings the home island came back with nothing — not because it has nowhere to put a hut, but because its grazing is perhaps a fifteenth of the island and 504 stations never landed on any of it. at 48 by 20 it places one at 31.8 m from the yard, 7.19 m up, and 13.6 m from the burn. that is the failure mode this kind of search has, and it is silent: a ring sweep that finds nothing looks exactly like an island with nothing on it.

**the fold is the other half of the building rather than a prop beside it.** a shieling without one is a hut, and the wall is what stops the stock walking through the door at night. it is a `D` struck from the middle of the back wall, closed on one side by a short wing running back to the hut's own corner and left open on the other — one gateway, because a fold with a gap at each end is a passage. it is also what makes `SHIELING_FOOTING` six metres, the largest claim any single building makes on these islands: the room is three by two and a half, and the pen reaches four and a half metres further.

**merged rather than plopped**, unlike the smokehouse it is otherwise built like. the site search refuses more than 0.55 m of fall across the room's four corners — the tightest sill gate in the scape — so the hut's own granite socle is the whole foundation it needs, and a `Ploppable` would have cost two draw calls for a skirt with nothing to bridge. the whole building is therefore free: it merges into the steading's one geometry like the mill and the light, and the only cost is vertices.

**the path is half the point.** the doorstep goes into the network as an outlying place the way the smokehouse's does, so the spanning tree runs a leg up to it and the tracer wears that leg into the ground — the meadow island went from 16 routes and 246.5 m to 19 and 293.4, the sound from 16/253 to 19/319.1, the fell from 15/265.6 to 16/315.2. the home island stayed at 19 routes and grew to 247.4 m, which is the spanning tree *rewiring* rather than merely adding — a new door thirty metres out is a cheaper leg than one of the shortcuts round the yard was. a building on a hill with no route to it is a building nobody goes to.

`scape:map --stats` grew a `shieling` line carrying the site, the rise, the walk from the yard and the walk to the burn, and the per-island rows carry the rise as well — because every way this goes wrong is a *number* rather than a picture. a hut whose rise has collapsed toward zero has slid back down onto the farm, and at the tour's default frame that reads as a small grey building either way.

## the wreck the rock kept

out on the ring, on a ledge that stands eleven inches out of mean water, there is a hull. seven and a half metres of her, lying over on her bilge — a keel, a row of frames whose tops sweep up toward both ends, a stem raked forward and a stern post behind it, and a few of her own timbers down across the frames where they fell. the side of her that went down is in the water and under the weed, stubs of frames holding the last strakes on; the side that is up is open, and the frames standing on it are the whole silhouette. the search is [`landscape/wreck.ts`](src/scene/landscape/wreck.ts), the timber is [`props/wreck.ts`](src/scene/props/wreck.ts), and the three knobs are [`config-wreck.ts`](src/scene/config-wreck.ts).

**it is the only site in the survey that is nobody's decision.** every other placement in this scape is somebody choosing: the farm for shelter, the mill for wind, the chapel for a knoll, the light for the last rock a boat passes on the way in. a hull is not *put* on a rock. so the search is written the other way round from the one beside it — the beacon takes the rock that is highest and broadest, and this takes the rock that is **lowest**: the one there is nothing of to see until it is under you. the two read the same ring of fifteen rocks through the same `beaconCrown`, and spend them in opposite directions. the light stands on the rock the wreck argues for.

**the rock she is on all but covers.** its crown is 0.45 m above mean water and `tide.range` is 0.8 m at springs, so at high water there are five centimetres of it left showing and the sea is up her garboard. that is not a coincidence to be tuned around — it is the whole argument, and `wreck.awash` is set at 1.3 m for it: a hand over the 1.2 m of freeboard `beacon.freeboard` wants before a tower may be built on a rock, which makes the rocks this admits exactly the ones that are marginal for a seamark. the other thirteen in the ring crown between 1.6 and 6.4 m out of the water, and they are exactly the part of it a boat can see coming.

**both gates decide *whether*, and neither decides *which*, which is the section's best property rather than a gap in it.** raising `awash` does not move her onto a better rock — the score takes the lowest rock that passes, and a higher ceiling only admits rocks that then lose, so she is on the same ledge at 4 m as at 1.3. what the numbers can do is take her out of the scape: below about 0.46 nothing in the ring is low enough, and above a `minRock` of about 3 nothing is both wide enough and low enough, because on these coasts the broad rocks are the high ones. a search that insists on width has quietly started asking for the rock the lighthouse is on.

**she overhangs what she is on, and the siting says so.** `WRECK_BEARING` is 1.5 m either side of her middle — three metres of keel taking her weight out of seven and a half of hull — and `wreck.minRock` is 2.6 m, so a rock that passes the width gate is a rock the bearing fits on. both broken ends hang out over the fall, which is what a wreck looks like and what a boat sized to the rock would not. [`props/wreck.test.ts`](src/scene/props/wreck.test.ts) states the overhang as a fact about the vertices, because the day those two numbers meet is the day the drawing becomes a boat somebody parked.

**she lies where she was going, not along the ledge.** the bed is probed along a sweep of bearings forty degrees either side of the line straight in off the open sea, and the score spends that arc as reluctantly as the pier's does: the least-turned bearing that keeps her whole length on rock wins, and the fall only breaks ties. the first cut scored on the fall instead and turned her thirty degrees off her own course to buy three centimetres of a ledge that is flat to within twelve — a wreck lying square along a skerry reads as a boat that was moored there.

**what the `bed` gate is actually for is the pinnacle.** it never bites on the rock she took: that ledge is flat to within 0.12 m on every bearing in the sweep. what it refuses is a crown two metres across with eleven metres of open sound round it, which passes a centre test and would leave a hull balanced on a point with her whole length in the air. the skerries here are plateaux with a near-vertical edge, so `Infinity` on a wet probe is the branch that does the work — the same lesson the churchyard wall and the smokehouse sill both wrote down, at the one scale where the ground falls away vertically.

**the heel is baked into the geometry, and it is the reason this builder measures its own base.** every other prop in the kit reaches `y = 0` by construction. this one is rolled about its own keel after it is built, which puts the bedded bilge under zero by however much the roll happens to cost — so the merged geometry is measured and dropped onto the ground rather than guessed at.

**three things the camera decided, and all three went against the first guess.** the heel came *down* from 26° to 17°: what reads as fallen is the asymmetry — one gunwale in the water, the other standing — and that is there from about twelve, while a bigger roll across the beam foreshortens to nothing from broadside and only costs apparent width. the standing side and the bedded side swapped: the first cut broke the *exposed* frames short on the reasoning that the sea works that side hardest, which is true and photographed as a pontoon with sticks on it, because everything that stood up had been broken off. and the section grew a **sheer** — the frames are deeper at the ends than amidships, so the line joining their tops is a curve rising at both ends. that curve is the only feature of a hull that survives this camera: the flare in the section leans the frames *across* her, and across her is toward and away from an isometric camera looking at her side.

**she costs nothing but vertices.** 948 triangles, merged into the island's one hero draw like the light and the croft beside her, and `WRECK_SINK` beds her 0.34 m into the ledge — deeper than either, because she drove onto the rock rather than being set on it, and because that is what puts her keel inside the tide's own swing. `dressing.ts` reserves `WRECK_FOOTING + 0.8` against the scatter, so nothing is seeded through her frames.

**and the tour could not see any of it — the eighth time this has been written down.** a 7.5 m hull 82 m out from the island's middle is three pixels at the tour's default zoom and off the frame entirely at `near`. `--poses wreck` is four: `wreck` at 24 m reads the hull itself, `wreck-ring` at 96 m holds her low rock and the croft's high one twenty metres away in one frame — two rocks, one of which somebody chose — and `wreck-low` and `wreck-high` are the argument photographed. same hour, same week, same camera, `tide.lag` turned half a cycle, in the week the moon makes springs in: 0.8 m of water walks up her between the two. an unqualified year lands on neaps as often as not, and a pair taken at neaps differs by half a metre of nothing.

**the rock under her does not read, and that is the honest consequence rather than a bug to fix.** a ledge 5.9 m across standing 0.45 m proud, under a 7.8 m hull, is covered by the hull: at `wreck-ring`'s frame there is no rock visible at all and she reads as floating. every way of fixing that is a way of losing the argument — a rock she does not cover is a rock a boat could see. what does say she is aground is the surf band the littoral draws round anything that breaks the surface, which is the white collar in `wreck` at 24 m, and the pair at the two ends of the spring tide, where the water climbs her while the shore behind her moves as well.

`scape:map --stats` grew a `wreck` line carrying the site, the isle, the crown's freeboard, the fall under her bearing, the turn and the reach. `freeboard` is the one to read, and it is the only reading in that block that runs the *other* way from its neighbour's: it is meant to be a small number, and a run that grew it has quietly moved her onto a rock the light would rather be standing on.

## the bank the swell trips on

the dune belt is where the sand this coast moves stops *on land*. this is where the rest of it stops. [`landscape/shoal.ts`](src/scene/landscape/shoal.ts) trails one submerged spit off every island the archipelago leaves room for — 240 m of drowned bank leaving the waterline a quarter turn round from the weather bearing and hooked 34° downwind of it, because a spit is not built by waves running *up* a coast but by drift running *along* one, and where the coast turns out of the swell the drift keeps going.

**nothing draws it, and that is the whole design.** the bar is geometry and the guard is geometry; a bank is a term in a seabed that is one flat quad nine metres down, folded into the composite field as a maximum after those two — see [`landscape/archipelago.ts`](src/scene/landscape/archipelago.ts) — and drawn by nothing at all. every single thing it does downstream, it does by *being a depth*, and not one line of shader was written for any of it:

- the bathymetry mask bakes off the field and saturates at `MAX_DEPTH`, 3.2 m. a sound is past that and paints flat blue; a crest at nine tenths of a metre is a quarter of the way up the range and paints pale. that is the ribbon
- the surf reads that mask's seaward bearing, which is the **gradient** of the same depth. a bank has flanks, so it has a gradient, so the swell running onto it breaks over it — in sets, on the weather side only, exactly as it does on a coast
- the caustics are drawn over every shallow, and this is now a shallow two hundred metres from any land
- the tide is added to every depth the mask is read at, so all three of those walk up and down together twice a day
- the ferry grid is baked from the field, so the lanes were tested against the banks by the clearance rule they were already running, and the fleet still has its 0.54 m

**the crest is the one number, and the window it has to fit through is narrow at both ends.** under about 0.65 m the bank dries at low springs — and a bank that dries is an *islet*, which is a thing the terrain would have to draw, so the survey refuses it rather than clamping it. over about 2.9 m it is under the mask's saturation and under the sea's breaker depth at once, which is a landform that is in the field, in the ferry grid and in `scape:map` while being invisible. 0.9 m is the middle of that, and `shoals.dry` is the floor written down.

**the first profile was a dome, and the report is what caught it.** `(1 - u²)²` across and `1 - t²` along reads fine written down and spends most of its footprint on the way down to a seabed nine metres under: 1,052 m² of a 5,700 m² bank stood in water the mask could still resolve and the rest of it was a shape nothing could see. a real bank is not a dome either — sand is moved until the water can no longer move it, which leaves a **flat top** at the depth the swell stops working and steep flanks where it is still working. the crest is a plateau now, and `shelf` in `scape:map --stats` is the number that says so: 6,452 m² of the home island's bank against the same footprint.

**the flanks stay smooth, and that is not a detail.** the surf reads the depth channel's gradient, so a bank with a step in it wears a hard white line round its whole outline. what the plateau buys is *where* that gradient is: nothing breaks over the flat middle and the swell trips on the two long edges, which is what broken water over a bank actually looks like.

**one island in six sheds nothing**, and it is a refusal rather than a stub. `shoals.margin` keeps a tip out of the next island's terrain patch, the ridge island's flank points straight down a sound twenty-odd metres wide, and what is left after the margin takes its cut is shorter than the bank is wide. `scape:map` says `shoal ridge NONE` and says why.

**and the tour cannot see it, for a reason none of the others had.** a bank is not small — the home island's is longer in plan than the farm is wide — it is *submerged*, and what it does to a still is shift the water tint over a couple of per cent of the sea by a few points of blue under the haze the 1400 m frame already carries. five of the six tour poses come back `same`. `--poses shoal` is the frame that is right, and it carries the switch with it: `shoal-none` at `shoals.reach=0` is the sea this scape had before the banks, and it diffs `same` against `origin/main` to the pixel.

## the light the moon gives back

the scape has drawn a moon for several runs now — its own month, its own arc a lunation along the ecliptic, its own terminator — and raised a tide with it. what the moon did not do was **light anything**. the key light at night was the *sun*, held at `FLOOR_Y` just over the horizon on the bearing it had set on, coloured blue and turned down to a flat five per cent. that floor is where "moonlight" lived, and it was a word in a doc comment rather than a body in the sky.

**there is one shadow-casting light and two bodies that can be up at once, so night is a crossfade rather than a second rig.** `daylight.moonStrength` is what the moon is worth as a light, in shares of the noon sun; `moonAmount` is how much of that is actually reaching the ground this hour — three facts multiplied, each of which can zero it:

- **the moon has to be up.** its own arc, so half of every month it is under the sea at the hour a pose asks for
- **it has to be lit.** the same `moonIllumination` the disc's terminator is drawn from, so the shape in the sky and the light on the ground can never disagree
- **the sun has to be out of the way.** `darkAmount` — astronomical twilight, the gate the stars and the aurora already open on — rather than a second curve of the year. a midsummer midnight at 68° north has no dark in it, so it has no moonlit hillside in it either

`keyShare` then weighs that against `dayAmount` **in the same unit**, and whichever body is putting more light on the coast is where the shadows fall from. that quotient is also what makes the knob a real switch: with no moonlight in the sum there is nothing to pull the key round, so at `moonStrength: 0` the light stays exactly where the sun left it and the night is the night this scape had.

**the crossfade is done in the sky, not on two vectors, and that is the bug it avoids.** lerping the sun's direction toward the moon's is the obvious version: two unit vectors, one `lerp`, one `normalize`. it is also wrong, and visibly so — two bodies on opposite bearings cancel halfway through, and the key light swings up through the zenith and back down over a few frames of every moonrise. an elevation and a bearing have no such hole in them, so `keyPlace` walks the light from the one body to the other along the sky, the short way round the compass. `keyPlace.test.ts` states that as the fact it is: halfway between two bodies a quarter turn either side of due north is *due north*.

**the moon's arc moved out of `nightsky.ts` and into `daylight.ts`.** it had been living beside the thing that draws it, which was right while the disc was its only consumer. it is not right now: `daylight.ts` is where every body on this coast's sky is *solved* — it already owned `bodyHeight`, `bodySwing` and `declination`, and `moonPlace` was three lines on top of them — and a lighting rig that has to import the module which draws a sky to find out where the moon is has the dependency upside down. `nightsky.ts` and `tide.ts` import the month from the arcs now, which is also the direction the import already ran.

**what replaced the flat 0.05 is three terms, and each of them can reach zero.** the sun, the moon that is actually up this week, and `STARLIGHT` — three per cent, gated on astronomical twilight, which is the sky-over-snow a moonless northern night really does have and what keeps a shadow under the eaves at new moon. the old floor was added at *every* hour, midsummer noon included; this one is not, so the daylight half of the cycle is exactly the light it always was, to the bit. `noon` in the tour diffs `same`.

**the colour is the disc's own.** `palette.moon` was already in the palette as the face of the moon, and the key light is pulled 70 % toward it at full crossfade rather than gaining a ninth entry beside the eight the arc lerps between. a face in the sky and the light it throws on snow are one thing, and a scape that could tune them apart is a scape where they can disagree.

**everything downstream came along without being asked**, which is the payment for there being one authority. the shadow frustum is fitted to the same vector, so the shadows swing with the light rather than being re-solved. the ground bounce carries the key's colour and now its moon term too. the sun shafts take their virtual sun off the rig, so a moon low over the sound throws them. nothing in `post.ts` or `atmosphere.ts` needed a moon written into it.

**the sound stayed black, and that is the one thing this run pointed at and did not move.** the lake's specular lobe is the obvious place a moon should show — a glitter path standing under whichever body is up — and it does not, because `WATER_GLSL` gates the whole term on `uDay`: `if (sunElev > 0.01 && uDay > 0.01)`. the lobe is aimed at the moon already, since it reads `DaylightState.direction`; the factor in front of it is zero at night. `moon-reach` is the frame that says so — the ground out to the waterline lit and the water past it exactly as dark as it was — and a moon track is the follow-up rather than a line quietly added to a shader in a run about the lighting rig.

**and it needed an instrument, because every way this goes quiet looks the same in a still.** a night frame with no moonlight in it has two causes and one appearance: the knob is at zero, or the moon is simply under the sea that hour of that week. `moon` in `scape:map --stats` separates them — `phase`, `lit`, `up`, `lights` and `key share` — and says which:

```
moon  phase 0.647  lit 0.8  up 35.2°  lights 0.801  key share 1        # the tour's night clock
moon  phase 0.247  lit 0.49  up -7.7°  lights 0  key share 0  <- under the sea at this hour
```

**what it is worth, measured on the one frame that can see it.** the steading at half past midnight in late autumn goes from a mean luminance of **20.25 to 27.73** — up a little over a third — and that is not an exposure lift: `moon-none`, the identical frame with the knob at zero, comes back 20.23, which is the reference build to within the capture's own noise. the pair that matters is the other one. `moon-new` is the same yard three weeks later, at a new moon thirty degrees under the sea with the sun, and it reads **20.34** and diffs `0.00% same` against `moon-none`. the scape is dark on those two nights for two entirely different reasons, and only the stats block can tell them apart.

that second line is the tour's `winter` frame, and it is why that pose did **not** move: at 68° north a midwinter afternoon is a twilight with a quarter of a day still in it, the moon is 7.7° under the sea at that hour, and all the frame lost was the fake floor — 1.1 % of its mean luminance, which is under the diff's tolerance and reads `same`. without the block above, a run would have no way to tell that from moonlight that failed to arrive.

**and the tour is the wrong instrument for this, which took a capture to learn.** `night` is already pinned at an autumn midnight, and it reports **0.11 % changed**. the hour is right and the *frame* is wrong: at 1400 m the archipelago is a handful of dark thumbprints under a sky of cloud, aurora and stars, and moonlight lands on ground. `--poses moon` is the set that answers — the steading's own 48 m frame at the same instant, with two controls rather than one, because a night with no moonlight in it has two causes and one appearance.

## the two ways a dark sea shows itself

the archipelago is nineteen per cent land, so the largest thing in any night frame this scape takes is the sound — and until this run all of it was one flat dark tint. **it has two ways of not being that now, and they are each other's complement: a gleam laid across the water by whichever body the key light is coming from, and a cold green fire in the water that has been torn.** [`landscape/water-gleam.ts`](src/scene/landscape/water-gleam.ts) is both of them, and it is `water-floor.ts`'s exact complement — the caustics are the light that goes *through* the surface, and everything here is the light that never got in.

**the track needed one term, and the term was the whole bug.** the specular lobe has always been aimed at `DaylightState.direction`, which since the moonlight run is whichever body `keyPlace` put the key light on — so a risen moon already had a path on the water pointed at it. the factor in front of that lobe was `uDay`, which is zero the moment the sun is down. a sun and a moon subtend the same half-degree, so nothing about the *lobe* wanted changing; `uTrack` is what replaced the gate, and `trackAmount` is the whole of it: `day + moon × water.moonTrack`, where `moon` is the light the moon is actually putting on the coast. every way that can be zero is a fact about the sky — the moon under the sea, a new moon, `daylight.moonStrength` at zero — and at every daylight hour `moon` is zero by construction, which is why the four lit poses of the tour are unchanged **to the bit**.

**the colour was the second bug, and it is the more interesting one.** the lobe was drawn in `uSunColor`, which is `DaylightState.sun` — the light the key is *delivering*, and deliberately almost black at night, because that is what a night looks like on the ground. a mirror image is not lit by the light a body sheds; it is a picture of the body's own face, and the moon's face is as bright at midnight as it is at noon. so `uTrackColor` crossfades `state.sun` toward `palette.moon` on the same `keyShare` the lighting rig swings the shadows on — which is also what keeps daylight bit-identical, because with no moonlight in the sum that share is zero and the colour is exactly what it always was. the first cut of the track was arithmetically present and visually absent: a bright path multiplied by the colour of a dark night.

**`water.moonTrack` is well above one, and it is not clamped at a full sun.** `DaylightState.moon` is light falling on the ground in shares of a noon sun, and a reflected disc is not in those units at all — there is no adaptation anywhere in this pipeline to stand in for a pupil that has been open for an hour, so the eye's half of it is spent in the knob. the ceiling came off because it was measured: at this camera the glitter term is worth **nineteen levels of 255 at its own maximum** — a mirror lobe, a fresnel of about a tenth at an isometric tilt, and an elevation envelope that takes half of what is left — so a budget stopped at a full sun stops at a sheen. 10 against the 0.128 of a noon sun a waning gibbous 35° up actually puts on this coast is a track budget of 1.28, and the water gleams.

**the fire is the other half, and it is the half you can see from across the room.** broken water on a northern coast burns: the plankton in it light when they are torn, so the surf, and a boat's own wake, carry a glow that nothing on the flat between them has. it is additive into `outgoingLight` and never into the albedo, for the same reason the reflection is — it is light *leaving* the water rather than a colour the water has, and folded into `diffuseColor` it would be shaded a second time by a key light that is, on the nights this fires at all, almost nothing.

**it reuses `breakers` and `boatWake` rather than deriving its own mask, and that is a constraint before it is a tidiness.** the chunk is injected into the lite program as well as the full one, and `waterColorFragment(false)` declares a strictly smaller set of locals — it has no `foam`, because the cheap tier draws no separate shore trim. the first cut reached for `foam`, and the failure is worth writing down because it has no error in it anywhere: the shader does not compile, the scene never finishes booting, and `scape:shot` reports `BOOTING · draws 0 · err 0`. a glow beside the breakers rather than in them is the other failure this effect has, and reusing the surf's own mask is what makes it impossible.

**the two are coupled on purpose, and the coupling is the design rather than a tidiness.** a moon bright enough to lay a track is a moon bright enough to wash a faint glow out of the water under it, so `phosphorAmount` quenches the fire on the same `DaylightState.moon` the track is bought with — fully out by about a tenth of a noon sun, which the tour's own night clock is comfortably past. so the fortnight either side of a new moon is the fire's, the fortnight around a full moon is the track's, and **no fragment ever pays for both at once**: each block early-outs on its own strength, and the strengths are never both up. that is also why neither is gated on `AtmosphereQuality` — the worst case is bounded by the coupling, and the mobile tier gets the whole of it.

**what it is worth, measured.** the set is `--poses nightsea`, five frames of the harbour and the open sound at a 110 m view. the track: **mean luminance 26.48 → 27.61**, a peak difference of **23 levels**, and 3.24 % of the frame moved by more than twelve — against `nightsea-none`, which is the identical frame at `water.moonTrack: 0` and therefore the sea this scape had. the fire, three weeks on at a new moon where it is no longer quenched: **20.06 → 20.56**, a peak of **54 levels**, 2.05 % of the frame past twelve, and it is the half you can see from across the room — a green line ringing every coast the surf breaks on and every skerry in the guard. `nightsea-noon` is the same frame at midday and is the claim that none of this touched daylight.

**the tour reports `same` at all six poses, and the night frame is the finding rather than the failure.** `night` is pinned at the right hour — an autumn midnight with a gibbous moon 35° up — and at `water.moonTrack: 0` against the shipped build it moves **10.11 % of its pixels by at most ten levels**. that is a real gleam and it is under `pixelmatch`'s threshold at 0.1, which is a perceptual distance and forgiving across dark pixels. the reason it is ten and not twenty-three is geometry: tilt is a function of zoom in this scape, so the 1400 m frame looks down at 52° where the 110 m frame looks along at 23°, and the fresnel the whole term rides is **0.028 against 0.10**. a mirror is a thing you look *along*. the fire is absent from that frame for a different and correct reason — the moon that night is past the quench.

**both are solved on the cpu and handed down as one number each**, because they are two facts a whole frame shares. `trackAmount` and `phosphorAmount` are pure, and they are the only instruments either half has that a still cannot lie to: a night with no track and a night with no fire are the same black rectangle, and so is a night that has neither because the sky never had either. `scape:map --stats` carries both on the `moon` line as `track` and `fire`.

## the white the open sea puts on

the wind in this scape does everything except the one thing a wind is *for*. the grass leans in it, the sails turn in it, the smoke leans in it, the cloud decks run on it, the ripple scrolls on it and the surf marches in on it — and the sound between the islands was the same unbroken sheet of blue in a flat calm and in a near gale. **it breaks now**: torn white lying downwind wherever the wind has had a run at the water, and flat grey wherever a coast has taken that run away.

three terms, and only one of them costs anything.

**the coverage is measured, not tuned.** it is Monahan's whitecap fraction — `W = 3.84e-6 · U^3.41`, the share of a sea surface white with breaking water at a 10 m wind of `U` m/s — resolved once on the cpu (`whitecapFraction`, `capsAmount`) with `wind.strength` read at `WIND_METRES` (9 m/s a unit: the authored 0.9 is force five). the cube-and-a-half *is* the threshold: nothing in a breeze, about a percent at force five, a tenth in a gale. a sea state is a wind that has blown, so a still (taken in `STILL`'s dead calm) keeps the white its sea was raised by (`SEA_WIND` × `water.state`), and only a wind harder than that adds more. `water.whitecap` is the share of Monahan the sea takes (1 is a real sea, 0 is glass). `scape:map --stats` prints `still`, `rest` and `gust` on its `caps` line.

**this replaced a hand-tuned coverage that painted the sound milky.** the first build cut the wave map near its sixty-fifth percentile so that "a fifth to a third" of a sea that was up was torn, and held 55% of that through a still. at the wide frame that coverage is drawn as its own average, so 15% of `palette.foam` lay over four fifths of the picture: the sea came out paler than the land. zeroing knobs one at a time found it — `water.mirror=0`, `palette.deepWater=0`, the haze and the cloud deck all left the sea pixel where it was; `water.state=0` took it from (96,114,118) to (60,88,105). with Monahan's share the cut is the share's own quantile of `water.wave` (`capsCut`, off the measured tail: 0.725 at a tenth, 0.769 at a twentieth, 0.831 at a hundredth), and the wide frames lost 9–13 points of mean luminance, all of it sea: the deep water reads dark blue-green and the turquoise shelves stand out round every island. `water.whitecapOnset` is gone with the old curve.

**the lee is free**, and it is the half you can see from across the room. the obvious build probes the bathymetry one step upwind and asks whether there was open water there to raise a sea on. that is a second dependent texture read, and it is unnecessary: the mask fetch the surface has *already* made carries the baked seaward bearing of the nearest coast in its spare channels, which is the same question answered before it was asked. so `water.whitecapLee` is the surf's `SURF_LEE` read the other way up — the surf asks which coast the swell is running *into*, and this asks which water has had no run at all. it is set harder than the surf's, and the asymmetry is the point: a swell refracting round a headland still breaks a little in its lee, and a wind that has just crossed a hill has raised no sea at all behind it.

**the field is one texture read, and the scale of it is the whole of what makes this work.** three builds died on that scale, in two opposite ways:

- **procedural is a lattice.** five rotated sine octaves with irrational frequency ratios, per-octave `fwidth` fading, a cat's-paw modulation over the threshold — all of it — is still a lattice at any zoom where only the coarsest octaves resolve, and at the widest frame this camera opens that is all of them. what it drew was a repeating comma in rows across the whole sound.
- **the obvious texture is its own mean.** reusing the surface's albedo sheen costs nothing and reads correctly at the coastal poses. its tile is 34 m wide, the default frame is 1400 m, and forty repeats of a mipmapped texture is a fetch that returns the texture's average. a threshold cut into a field that is 0.5 everywhere clears nothing: that build reported `0.00% same` at all six poses of the tour with a perfectly correct coverage sitting in its uniform.
- **and the cut has to be measured, not written.** `water.wave` is four octaves of seamless value noise spanning 0.22 to 0.89 with a mean of 0.557; its ninetieth, ninety-fifth and ninety-ninth percentiles are 0.725, 0.769 and 0.831. "the top tenth" of nought-to-one is 0.9, which is above the texture's own maximum. one build wrote that, drew a sound with nothing whatever on it, and looked entirely correct in every number it reported.

what works is the same fractal map read in a frame **turned into the wind and squashed along it** — so what a threshold cuts out is streaks lying downwind rather than blobs, and veering the weather turns them — at a tile five times the 35 m patch, because `water.wave` is baked at `frequency: 5` and the *tile* is the wrong thing to size a cap against. the cut is the measured share's quantile (above), so a force-five sea is dark water with white flecks on it — which is what one looks like from the air. what takes the paint back off is that no cap is drawn at full `palette.foam` — foam is the colour of water that is entirely air, and a whitecap seen from four hundred metres up is a crest with some of that torn off the top of it.

**and where the frame cannot hold a cap, the same water is its own average instead of its own pattern.** a whitecap is a few metres across; the widest frame this camera opens is 1400 m, where a few metres is two pixels. what a pattern draws there is a scatter of isolated specks that reads as snow on the water, and what a sea actually does at that distance is go a little paler — by about a percent of foam, not fifteen. so `fwidth` measures the footprint and crossfades to the mean coverage, sized to the area the streaks cover so the two are the same amount of white and the crossover is not a step in brightness. that is the caustic net's own rule, and it is why the tour's `noon` frame moves eighteen per cent while the tour's `default` — the same geometry under haze — is inside the diff's tolerance.

**it is in both shader programs, verbatim, and that is a decision rather than a convenience.** the capture harness pins `--tier mobile` — a detected tier is undiffable — so every still this repository has ever taken is of the *cheap* program, and a system the cheap program cannot draw is a system no instrument here can see. it costs that lake one dependent read, from two to three. the lee and the coverage curve are arithmetic on fetches it was already making, no draw call is added, no triangle, no texture and no tier gate.

the sound is dark under ice, and deliberately: the caps are multiplied by `1 - iceCover` the way the surf and the foam are, so the tour's `winter` frame is unchanged to the bit. `STILL` zeroes `wind.strength` by definition, so every capture of this scape is taken in a dead calm — and the white is held at 0.55 of the authored coverage through it, which is the surf's own argument rather than a second one. a swell steep enough to be tripping on every beach in the frame is a swell with white on its crests out in the sound.

## the shadow that stopped at the waterline

the scape has had a drifting cloud shadow for as long as it has had a ground material, and it lived inside that material: four uniforms and two lines of glsl in [`props/material.ts`](src/scene/props/material.ts), reachable only by the two things that material draws. **the archipelago is 19 % land.** so the one system in this scene whose whole job is to move light across the map was drawing on a fifth of it, and a shadow running down a hillside went out the moment it reached the beach.

it is [`cloud-shadow.ts`](src/scene/cloud-shadow.ts) now — one module owning the placement, handed to the ground material, the foliage material and **both** lake programs as shared `IUniform` instances. sharing the instances rather than the numbers is the discipline: two records written from the same config each frame agree almost always, and disagree on exactly the frame where one of them is written and the other is not.

three things were wrong with it besides where it was drawn, and each is a term rather than a rewrite.

**it was a haze, not a cloud.** the deck overhead has always *thresholded* its field — `bakeClouds` cuts at 0.55 and fades over 0.22 — and the reason is written down beside it: a cloud read from underneath has to have gaps, or it is a grey filter over the frame. the shadow multiplied the raw noise instead, four octaves spanning about two thirds of nought-to-one around a mean of a half, so what it laid on the archipelago was an even dimming that got slightly darker in places. measured: **74 % of a 520 m frame moved by it and by no more than ten levels of 255.** the cut is one `smoothstep` on a fetch already being made, it lives in `cloud-shadow.ts` because `scape:map` reads that file and draws nothing, and `clouds.ts` imports it — one cut, two bakes. it also settles the polarity, which used to be backwards: the deck draws cloud *above* the cut, so above the cut is where the ground goes dark, and a deck and its shadow finally agree about which part of the sky is cloud.

**it landed under the cloud rather than downsun of it.** the lookup was the map read straight off world `xz`, which is the shadow you get with the sun directly overhead — at 68° north, where the sun is never directly overhead. it is a projection now: the horizontal run over the vertical rise of `DaylightState.direction`, times `atmosphere.cloudHeight`, pointed the other way from the light. **37 m at the default hour and about 210 m at the bottom of the arc**, swinging round the compass through the day. it cannot run away, and that is the sky's doing rather than a clamp — `daylight.ts` holds the key direction's `y` at `KEY_FLOOR`, which is what bounds the throw. the same floor is why the run exports that constant: `scape:map` builds the key direction itself and the two have to agree, which they do exactly, because only the *ratio* is read and a ratio is scale-invariant.

**and it had no reason to stop.** `atmosphere.cloudCover` at zero is a clear sky, and a clear sky that still dapples the archipelago is the kind of bug no picture can show you; nor can a shadow be darker than the light it is subtracting, so a moonless midnight was being dappled by a cloud nothing could see. `shadeAmount` is the authored darkness times the cover times `day + moon`, and every one of the three can take it to nothing on its own. there is no flag beside them — an effect is off when its strength is zero. the retune follows from putting the cover in the product: `cloudShadow` went from 0.42 to **0.84**, because 0.84 × the default cover of 0.5 is the 0.42 the ground has always had at noon.

### the half you can see from across the room is the reflection, not the albedo

the first cut shaded `diffuseColor` on the lake and was **very nearly invisible**, and the reason is in `water-gleam.ts`: at this camera's angles the fresnel mirror takes over up to 82 % of the water's colour, so a term that only multiplies the albedo is arguing with the one term that is not listening. the sky a sea mirrors under a cloud *is* the underside of that cloud, so the reflection is shaded too — and so is the key light's glitter path, which is the brightest thing in any lit frame and would otherwise go on burning through the shadow crossing it.

that needed one change to the water programs beyond the fetch: `scapeKeyPass` is written in both colour fragments, because the reflection chunk runs later in the same `main` and reads it. both programs, verbatim, and that is a constraint rather than a tidiness — the capture harness pins `--tier mobile`, so an effect the cheap lake cannot draw is an effect no still in this repository can show.

### what it costs, and what it moves

no draw call, no triangle, no texture, no tier gate and no new uniform: the four the ground was already reading are the four everything reads. one dependent fetch on the lake, which takes the full program from seven reads to eight and the cheap one from three to four; the cut, the throw, the reflection and the glitter are arithmetic on fetches already being made. every frame of `--poses shade` reports **107 draws / 3.03 M triangles**, the controls included. it rides `wind.travel` for the drift and `daylight.time` for the throw, both of which `STILL` already stops, so the capture harness needed nothing. no before-and-after frame time was measured.

the tour at the default tolerance reads `same` at all six poses, and **that is the instrument rather than the result.** this is an albedo multiply worth about twenty levels of 255 at its worst pixel, and `pixelmatch` at 0.1 is a perceptual distance that does not flag a luminance step under about twenty-seven. the pixels say otherwise: `default` moves **50.3 % of the frame, mean luminance 107.28 → 105.10**; `far` moves 50.5 % and up to 17.8 levels; `noon` 50.6 %; `near` **88.5 %**. at `--tolerance 0.03` the table says the same thing in its own units — **`default 6.86 % / maxblock 21.4 %`, `near 4.99 % / 76.3 %`, `far 1.46 % / 30.5 %`, `noon 9.03 % / 22.9 %`, `night same`, `winter same`.** the four lit poses are the claim and the two dark ones are the second claim: a night with nothing up has no light for a cloud to take away, and a midwinter afternoon at 68° north has very little.

`--poses shade` is the set that owns it, and the control worth reading is `shade-clear`: a sky at `cloudCover: 0` is now **byte-identical** to `shade-none` at `cloudShadow: 0`, where before it dappled the whole archipelago. `scape:map --stats` gains a `shade` line, because three frames with no dapple on them look the same and the line says which: `shade 0.42  dark 0.84  cover 0.5  light 1  throw 37.7m @ 37.5°`, with `<- a clear sky: there is no cloud up there to cast one` when the cover is what took it.


## the hole the sea cut and has not yet dropped

the crag gave this coast a cliff and the stack gave it the pillar left over when the sea has finished with one. the stack's own section, three headings up, names what was between them and did not exist: *a weak line worked long enough becomes a geo, then a cave, then an arch; and when the arch falls, the seaward end of it is left standing in open water*. the archipelago had the beginning of that sequence and the end of it and nothing in the middle. [`landscape/arch.ts`](src/scene/landscape/arch.ts) is the middle — a span of granite over two legs, one rooted on the wave-cut platform and one standing in five metres of water, with a portal under it the sea runs through at every state of the tide.

**it is the one landform in this scape that cannot be a height field, and that is the whole reason it is here rather than in `crag.ts`.** every other landform in this repository is a level the ground is raised to: the dune belt, the headland, the pillar, the bar, the bank, the cap. a height field has one surface per column of air. it can stand a pillar up and it can cut a cleft down, and there is no arrangement of it at all that puts rock *over* water with sky over the rock — which is the entire subject. so this one is surveyed here, **drawn as geometry** in [`props/arch.ts`](src/scene/props/arch.ts), and merged into the steading's single hero draw the way the pier and the weir already are. the three knobs and the three refusals are [`config-arch.ts`](src/scene/config-arch.ts).

**it changes no ground by a millimetre, and that is the invariant the whole thing rests on.** `raiseCrag` composes the cliff and its pillar into the terrain in one call; it does not compose this, because there is nothing to compose. the harbour, the fairway, the farm, the footpaths and the five waterways therefore see exactly the coast they have always seen — an arch is drawn *over* the water rather than folded into the bed under it. the test beside the survey states that rather than trusting it: it builds the height field with the landform in and with it out and requires `toBe`, not `toBeCloseTo`, at every sample across the portal and at a girth either side of it. `scape:diff`'s structural line is the same claim from the other end, and it reads `no structural change` on the run that added four of them.

**the length of every arch came off the bottom rather than out of the config.** the first cut wrote a nine-metre span into the section, and it produced three arches, none of them on the home island — because the coast every near pose in this repository is aimed at plunges to nine metres of water inside a bay, so a leg placed a fixed distance out was a leg standing in open sound. that is the *pier's* problem wearing different clothes, and it takes the pier's answer: the outer leg is carried out to the last of the shelf the bottom will still take, and stopped there. `arch.reach` is a ceiling on that and `arch.least` is a floor under it, and what the archipelago came back with is the pier's own spread — `opening 2.6m` on the home island's steep shore, `7.6m` on the sound's shallow one, `6.6m` and `3.85m` between. the ridge island has no crag, so it has no arch; the meadow's shelf is shorter than `least` and it gets none either.

**the pillar and the hole are cut on different lines, and the config says how far apart.** both are worked out of `weaknessAt` — the same field that wanders the lip and punches the clefts — so left to themselves they site on the same line and the stack stands in the portal. `solveArch` is handed the pillar's own offset along the shore, one number rather than a landform, and takes the best line outside `arch.apart` of it. the arch is therefore always the *second* weakest rock on its headland, which is exactly right: the weakest is the one that already fell. the test states that as a fact about the pair, along with the other half of the sequence — the crown of the arch has to come out under the crown of the pillar, because the pillar is the later stage of the same rock and the weather has had longer at the top of it.

**the refusals are what make the block worth printing.** `founded` is four metres of bare seabed under the outer leg: a shelf already deeper than that is a shelf a spur never reached across, and whatever stands out there is stack country. `drowned` is 0.6 m of water under the middle of the portal, which is the difference between an arch and a bridge — this scape has bridges of its own, and they are built by measuring exactly this kind of gap. and the span has to carry at least 0.8 m of rock over its own opening or it is refused outright rather than drawn as a lintel, which is a landform that has already fallen. the crown is a *share* of the headland's lip for the stack's reason, so the fell's taller cliff carries a taller arch without a word being written about it.

**`scape:map` prints two numbers no capture can reach.** `headroom` is the daylight under the middle of the span at high water *springs* — 3.66 m at the defaults — and at or under zero the rock is sitting on the sea, which from every pose this scape is ever drawn at is the same dark shape as a boulder. `floor ... wet` is the same question asked downward: the solve refuses a dry portal against the *bare* seabed, and the shore shelving runs after that, so an arch whose hole the drawn terrain filled in is a bridge that passed its own audit. the line says both in words when they break.

**the span floated a metre clear of its own legs, and an ascii elevation is what found it.** `createRockGeometry` defaults to `scale: [1, 0.72, 1]` — right for a boulder lying on the ground, and wrong for every part in `props/arch.ts`, because here the caller is *dictating* an extent: a leg reaches from its bed to the springing, a voussoir reaches from the soffit to the crown. a hidden 0.72 in the middle of that turns each of them into two thirds of itself, two shortfalls stack at the springing, and what gets drawn is an arc of rock hovering over a boulder. it is invisible in a still from forty metres and unmistakable in `rasterizeAscii`'s `front` view with the run rotated onto the x axis — a mesh instrument catching a mesh bug, in a fortieth of the time a screenshot took to not show it. the fix is an explicit unit scale plus a 0.9 m overlap buried inside the haunch, where the span is deepest and nothing about the drawn shape changes.

**it costs no draw call.** the span is merged into the steading's one hero geometry, the way the pier, the weir and the dyke are, so an arch costs exactly the rock in it and nothing else: **700 triangles on the minimal tier and 1 260 on ultra**, which is 2 800 to 5 040 across the four islands that carry one, against a scene that draws 3.01 M. `quality.archBlocks` is the handle and it is a density rather than a gate for `pierBoards`' reason — the cheap tier gets a coarser arch rather than a coast that loses its landform on a phone — and its floor of five is set by the soffit curve rather than by taste, because a hole drawn with fewer blocks than that is a lintel with a chamfer on it.

**and the tour could not see it — the eighth time this has been written down.** eleven metres of rock fifty metres from the world origin moved every pose in `tour` by between 0.00 % and 0.01 %. `--poses arch` is four frames on the home island's span at world (35, −40): `arch` at 40 m, where the legs, the hole and the cliff behind are three things; `arch-near` at 15 m, the only frame in which the soffit curve and the courses of the legs are surfaces; `arch-reach` at 70 m, which is the frame the run was for, because it holds the headland, the hole cut through its spur and the pillar left where an older hole already fell in one picture; and `arch-none` at `terrain.arch.stature=0`, which is the coast this archipelago had before the run. nothing in the set is turned off the default heading, and that is deliberate rather than an omission: `rot` does not carry `camera.focusX`/`focusZ` with it, so a rotated frame on a subject fifty metres off the origin photographs the farmyard instead — which is what the first cut of the set did.

## the cliff the birds took over

the crag has been bare rock since the run that cut it. seventy degrees of granite standing over a wave-cut platform, on five of the six islands, with a stack off one end of it and a hole through the other — and nothing on any of it had ever been alive. on this coast that is the one thing a face like that never is: a cliff too steep for anything that walks, standing in water deep enough to feed in, is the most contested nesting ground a northern sea has. [`landscape/ledges.ts`](src/scene/landscape/ledges.ts) is the colony that takes it, [`landscape/seabirds.ts`](src/scene/landscape/seabirds.ts) is the one draw it costs, [`props/seabird.ts`](src/scene/props/seabird.ts) is the bird, and the ten knobs are [`config-ledges.ts`](src/scene/config-ledges.ts) — the last two of which are the flock that comes off the face, and arrived a run later.

**it is two systems that share a cliff and nothing else, and that split is the whole design.** the birds are a *count* — instances, dealt from the tier's budget, present for about five months of the year. the whitewash is a *colour* — terrain vertices, free at every tier, there in February as well as in June. they have separate strengths (`ledges.ashore` and `ledges.stain`), separate switches, and a test that turns each off and requires the other to survive. the reason is range: at the zoom `tour` pulls back to, a hundred and fifty birds on a headland are a hundred and fifty pixels of nothing, and the stain is what carries — a bird cliff is visible from the sea as a pale stripe long before a single bird on it can be made out. a mobile tier that cannot afford one instance still gets a cliff that reads as a bird cliff.

**the search walks in off the sea, and that is what makes it find a cliff rather than a hillside.** every height in the nesting band is crossed twice on a bearing that runs over a headland — once on the face and once on the slope behind it — and only the first crossing from seaward has a drop under it. so `faceRadius` starts four metres out in open water, steps inward until the ground stands at the row's height, and then bisects, because a seventy-degree face falls about a metre through a step and that is three birds' worth of error. what comes back is checked against `cragClaim` before a bird is put on it: the same function the platform's paint and `scape:map`'s headland line read, so the stain, the birds and the number describe one cliff rather than three that agree today.

**the band is a share of the face rather than a height over the sea.** `foot` at 0.32 and `brow` at 0.86 put the rows clear of the wash at the bottom and clear of the turf at the top — the last metre under the brow is where anything that walks can reach down, and the first third is washed by every gale that runs onto the headland. written in metres they would be right for the seven-metre faces this archipelago happens to have and wrong for the first one that is taller; written as shares, a bigger cliff takes a bigger beating and its birds start proportionally higher up it. the rows are dealt along the arc by division rather than drawn at random, then jittered, because a bearing per bird piles three of them in one place and leaves a gap the length of the headland beside it.

**the stain is held under the wash rather than left to miss it.** `cragFoot` is where the sea keeps the rock dark and `guanoClaim` is where the birds keep it pale, and the first cut let them overlap across a third of the platform — streaks of chalk running down over ground that is under water twice a day. the fix is one subtraction: the foot is taken out of the claim, so where the wash is full the stain is exactly nothing, and the test states that as a bound on the data across four thousand samples of the home island's headland rather than as something a still would have to be trusted for. below the lowest row the stain runs out in streaks a bearing wide, from two harmonics of the bearing rather than a hash — a hash of a continuous angle gives every vertex its own value and paints as noise at this grid's spacing, where what is wanted is a handful of runs each a bird across.

**the bird is eight parts and one of them is the whole read.** a guillemot is chocolate over white with a hard line between, and at forty metres a row of them on a face is a row of white dots — which is exactly what a bird cliff looks like from the sea. so the breast is a part of its own rather than a grime gradient: a gradient fades, and what has to survive the merge here is an *edge*. `seabird.test.ts` states that as the claim — the palest vertex and the darkest have to be a third of the range apart — along with the other half of the silhouette, which is that it stands up. an auk's legs are set so far back that it cannot stand any other way, and the resulting vertical outline is the only thing separating this from the gulls already wheeling over the harbour. 164 triangles, 0.17 × 0.50 × 0.31 m, base at 0.02.

**it reads the year and keeps no clock.** `colonyAshore` is a window centred on midsummer, ramped at both ends over a fortnight rather than switched, and `birdAshore` deals that window across the colony by each bird's `keen` — so the lowest rows land first and leave last, which is what a colony does, and the cliff fills over two weeks instead of four hundred birds appearing between two frames. nothing here integrates and nothing remembers: the year is where the published season says it is, so a still taken with every clock stopped shows the cliff that week actually has on it. `season.speed=0` was already in `STILL` and no new rate was added, which is the whole of this system's contribution to reproducible captures.

**what it costs.** one `InstancedMesh` on the material the steading already uses — **one draw call for the whole archipelago** — carrying 164 triangles per bird. the desktop tier deals 30 birds per headland, which the arc caps at about 148 across the five cliffs: **24 000 triangles against a scene that draws 3.01 M**. mobile gets 14 a headland and ultra 44. zero is a graceful absence and a cheap one, because the stain is vertex colour on triangles the terrain was drawing anyway and costs nothing at any tier. the per-frame work is one scale and one position per bird, and the mesh carries a real bounding sphere rather than a disabled one, for the seal colony's reason: the birds are on fixed rock.

**the tour could not see it — the ninth time this has been written down — and neither could the default heading.** the six poses of `tour` report `same` at 0.00 % to 0.03 % with `no structural change`, which on a landform forty-five metres wide four hundred metres under the camera is the expected answer and the reason the run carries a pose set. the second half is the one worth keeping: the home island's crag stands on the 322.5° bearing, and at the camera's authored rotation of 45 **that face is the far side of the island**. the hill occludes it. a frame on the colony at the default heading puts 3.0 % of itself on the whitewash and **0.03 % on the birds — eight of a hundred and forty-eight, strung along the skyline** — because the other hundred and forty are behind the hill they are standing on. from the seaward quarter the same subject is **7.3 %**, a band across the headland with the birds on it. a cliff is a thing you see from the water, and the pose set says so: `--poses ledge` is four frames at world (37, −28) at `rot 315` — `ledge` at 28 m at midsummer, which is the frame the run was for; `ledge-near` at 12 m, the only one in which a single bird is a shape rather than a mark; `ledge-winter`, the same 28 m at midwinter, where the birds are at sea and the stain is still on the rock; and `ledge-bare`, the control, with `stain` and `ashore` both at zero.

**`scape:map --stats` gains a `ledges` line**, because the two things worth knowing cannot be in one frame: `cliffs` against `offered` is the search, and `ashore` at midsummer against `ashore` at midwinter is the year. `ledges 148 birds on 5/5 headlands  4 tiers of a 7m face  band 2.28..6.06m over mean  ashore 148 midsummer / 0 midwinter`, with `<- the year never empties the cliff` when the two counts have come together.

## the ice that stands up out of the sound

the sea in this scape has frozen for a long time and the ice has never had any **thickness**. `scapeIce` paints a fractured white sheet onto the water plane — right about where it is, right about which week it arrives, and flat, because it is a colour on a surface. a frozen sound is not flat. first-year ice does not grow as one pane and stay there: it makes, it breaks, and the wind shoves the pieces into each other until they raft, so what you look at in february is a field of plates with edges you can see, standing a hand's breadth or two over the water between them. [`landscape/packice.ts`](src/scene/landscape/packice.ts) is the survey that decides which water carries one, [`landscape/floes.ts`](src/scene/landscape/floes.ts) is the one draw it costs, [`props/ice.ts`](src/scene/props/ice.ts) is the plate, and the nine knobs are [`config-packice.ts`](src/scene/config-packice.ts).

**the front is written once and read twice, and that is the whole design.** the tempting build is a survey that decides for itself where the sea is frozen — a depth rule, a shelter rule, a noise field — and the failure mode of that build is a plate of ice standing on open water at the one place anyone is looking, which is the edge of the pack. so the shader's own arithmetic moved out to [`landscape/water-ice.ts`](src/scene/landscape/water-ice.ts) in two forms of one expression: `WATER_ICE_GLSL` for the surface and `iceCover` for the survey, term for term, digit for digit, with a test that holds the pair to it. a seat is offered a plate when `iceCover` says the sheet over it has closed to `pack.sheet`, and `freezeToClose` bisects that same function to find the week it happens. **the pack arrives where the paint arrives, in the same lobes, in the same fortnight**, and `scape:map` reports the lowest cover under any plate at its own onset so the claim is checkable rather than asserted.

**and the lobes are the finding.** the obvious story is that a pack grows out from the shore, and `scapeIce` does shut the shallows first — but its depth term saturates at 0.55 of the shore mask's 3.2 m, which is about a metre and three quarters of water. past that the front is the break-up field alone, whose lobes are some nine hundred metres across. twenty-one of six hundred and twenty seats are in water shallow enough for the depth to be what orders them. so half the sound closes a fortnight before the other half, the pack fills in the same way, and the tidy story would have been a lie about both.

**three refusals and no flag.** water under `pack.draught` is fast ice welded to the bed, which is what the surface already draws and where geometry has no business; water the front never closes is open sea; and water the ferries use is a lead, kept open by `pack.fairway` measured to the *plate* rather than to the point it is centred on, because a thirty-metre floe clearing a lane by its middle is a thirty-metre floe in the lane. there is no boolean anywhere saying "there is ice here" — turn `water.iceReach` up to 0.95 and the search comes back with one plate in the whole archipelago, without a line of this file having been touched.

**the size is a decision about pixels and it is worth being plain about it.** a real pack breaks into everything from brash a metre across to floes half a kilometre wide. the default frame is 1400 m over an 800 px capture, so anything under about ten metres is a sub-pixel dither and everything this system is for — the rafted ridge, the wet course at the waterline, the edge itself — is invisible at every zoom the tour uses. `pack.plate` is 30 m with half of that in raggedness, dealt on a 40 m lattice, which comes out at 15.5 % of the world square in ice: a fifth of its water, overlapping where the jitter puts two plates together, which is what rafting looks like.

**the ridge stands half as much again as the deck, and the first cut of it did not.** `pack.rise` floats a mean plate 0.45 m out of the water; the ridge riding on it was authored at a third of that, which is fifteen centimetres, and at fifteen centimetres a pressure ridge under this camera is a painted stripe. `--poses pack-near` said so in one frame. it stands 0.7 m over the deck now, which is what a pack that has driven itself up over its own edge actually does, and it is deliberately over the 0.4 m a spring tide swings through — a ridge that never stood higher than its own tide would have nothing to throw a shadow with.

**it reads the year and the tide and keeps no clock of its own.** the extent of a plate is `smoothstep(onset, onset + 0.06, freeze)` against the published `SeasonState` — ice makes as a skim and thickens, so a floe at the edge of the pack grows out of the water rather than appearing on top of it — and its height is the published `TideState`, the same record the water plane moves itself with, so the pack rides the flood with the sea rather than beside it. the working is `wind.travel`, the scape's one integrated distance, so it dies with `wind.speed` or `wind.strength`; `pack.working=0` went into `STILL` anyway, for `squall.drift`'s reason. **and three seasons of the year the whole system is one comparison**: the placement pass early-outs below the earliest onset in the field, so a summer frame costs nothing at all.

**what it costs.** one `InstancedMesh` on the material the steading already uses — **one draw call for the whole archipelago** — carrying 80 triangles per plate. the desktop tier deals 620 seats, of which the authored winter stands 448: **about 36 000 triangles against a scene that draws 3.07 M**, with 50 000 allocated. mobile gets 420 and ultra 900. the per-frame work is one sine and one matrix per plate, and the mesh carries a real bounding sphere rather than a disabled one, for the seal colony's reason: the plates work through half a metre and stay where the survey put them. zero is a graceful absence and a cheap one, because the *sheet* is the water surface's own shading and is there at every tier — what a plate buys is the edge and the shadow on it.

**the tour can see this one, and it still needed a pose set — for a reason none of the others had.** the pack is dealt across the whole archipelago and `winter` opens on the whole archipelago, so the frame does hold the system. what it does not hold is any light: at this latitude season 0.02 is a polar night, and the whole pack photographed in it moves 0.63 % of the picture. six weeks later the sound is still at 89 % of a full freeze and the sun is up, where the same ice is 1.5 % of a frame a quarter as wide and unmistakable in it. so `--poses pack` names a week *and* an hour, which no set in this repository had had to do at once, and aims at a plate rather than at a stretch of water — at the tier a capture pins there is about one floe to every eighty metres of sound, so a 40 m frame on open water has rather less than one in it and which one is luck. six frames at world (111, −6): `pack` at 110 m is the frame the run was for, `pack-near` at 40 m is the only one in which a single plate is a shape rather than a mark, `pack-reach` at 320 m is the read from the zoom the tour uses, `pack-making` is the same camera at a seven-tenths freeze where the pack is a front rather than a state, `pack-none` is the switch at `pack.cover=0` — the flat sheet this scape had, which must come back identical — and `pack-summer` is the week ice has no business existing in.

**one thing the stills cannot show, and it is worth writing down rather than claiming.** the capture harness pins `--tier mobile`, and the mobile tier has shadows off. the shadow one plate throws across the next is a desktop reading; what a pinned capture proves is the edge, the ridge and the wet course.

**`scape:map --stats` gains a `pack` line**, because the two things worth knowing are both differences between times and a still holds one: `up N midwinter / M at a hard freeze` is the year — equal counts mean the winter has stopped having an outside — and `plates/offered` is the search against the budget. `sheet` is the claim, and it accuses: under `pack.sheet` it prints `<- A PLATE IS STANDING ON OPEN WATER`, and a `lane` under `pack.fairway` prints `<- A PLATE IS IN THE FAIRWAY`.

## the fog that fills the low ground

the scape had two fogs and neither of them had a **top**. `atmosphere.mistAmount` is haze you are standing in — thickest over the island, gone by the time the eye is out at sea — and `season.seaSmoke` is water steaming into colder air, which stands over open water and nowhere else. both are statements about *where on the map* their fog belongs, and both are the same density from the beach to the summit. a radiation fog is neither. air cooled from below pools: it fills the sound and the hollows to a level and it stops, and whatever ground stands over that level stands in clear air with the archipelago drowned beneath it. [`haar.ts`](src/scene/haar.ts) is the weather that decides it, [`config-haar.ts`](src/scene/config-haar.ts) the knobs, and `aerial.ts` draws it.

**it is a term of the fog chunk, not a stack of sheets.** a surface seen from above through a level layer of fog is dimmed by the column of fog standing over it, and that column is a function of the fragment's height alone: the whole band (`haar.depth`) over the sea, less of it up the strand, nothing above the ceiling (`waterLevel + haar.top`, compiled into the chunk). so `aerial.ts` evaluates `1 - exp(-amount · HAAR_DENSITY · lane · column)` in every fogged program, the lanes coming from the same bank field the ground fog lies in, and the amount rides `fogNear`'s fraction beside the ground fog's whole part (`packFogNear`) — no new uniform, no program, no draw, on every tier. it used to be two to five world-sized transparent sheets with a baked field, a render slot and a tier count; a hillside met them as staggered contour lines, and the phone had none. now every slope fades into it smoothly, a roof stands out of it while its sill is in it, and the phone has the bank.

**four gates, and every one of them is a condition a fog actually needs.** a *night*, because the ground has to lose its heat to a sky and cannot do that with the sun on it; a *calm*, because a wind mixes the cooled air back into the warm air over it; *water in the ground*, which is what there is to condense; and the switch, which is `haar.strength` and nothing else. there is no boolean beside any of them.

**and the year comes free out of the first gate.** the obvious build gives the bank a seasonal curve of its own, the way `seaSmokeAmount` has one. it does not need one: `day` at latitude 68 is a fact about the *week* as much as about the hour, because a midsummer midnight up there has better than half a noon's sun standing on the ground and a midwinter afternoon has none at all. so `(1 - day) ** haar.burn` orders the whole year by itself — 0.10 at a midsummer midnight, 0.33 on a midwinter afternoon, 0.61 at one in the morning in late autumn — and a curve of the year beside that would be a second answer to a question the sun's own arc has already settled. an earlier cut multiplied in `daylight.dark` as well, on the argument that it is the deeper twilight; what that actually did was call the polar night a dusk, and `--poses tour` reported `winter` as `same` on a change that had put fog over it.

**what it costs.** two to five unlit transparent quads on one shared 24×24 geometry and one shared 128² alpha field: **+2 draw calls at the captured tier, 625 vertices and 1152 triangles per sheet against a scene that draws 3.3 M, 64 KB of texture**, and no geometry built for it at all. the per-frame work is one texture offset, one opacity, one colour and one height per sheet. a sheet at zero strength is made *invisible* rather than transparent, because a world-wide transparent quad that contributes nothing still costs every pixel it covers — so the four daylight hours of the clock are free, and so is the whole of midsummer. `minimal` gets none of it, which is the graceful absence the tier ladder asks for; the bank is not a cheap version of anything, so there is nothing to draw poorly.

**the scour is the trap this system inherited, already sprung once elsewhere.** `STILL` zeroes `wind.strength`, so every still this scape takes is taken in a dead calm — set `haar.scour` at or under the wind that is actually blowing and the bank exists *only in captures*, with no symptom in a single one of them. it is the failure the whitecaps' retired onset fell into, and it is measured against the same gusted strength: 1.9 against an authored 0.9 gusting to 1.18 leaves roughly half the bank at rest and visibly thins it as each front crosses. the `haar` line of `scape:map --stats` prints the bank at the still, at rest and in the gust for that reason, and says so when the middle column is zero.

**`scape:map --stats` gains that `haar` line**, and it carries the structural half as well, because the picture cannot: four of the tour's six poses are taken in daylight, and a bank raised until it drowns the archipelago photographs as an unchanged noon. `drowns 62.7% of the home island` is the share of its *land* lying under the top, measured off the height field, and it answers at any hour because relief has no clock; `6/6 tops clear` is the other half of the same claim, and a top lifted over the highest peak reads as `0/6` there weeks before anybody looks at the white-out.

**`--poses haar` is five frames**, and three of them are controls. `haar` is the home island at 160 m, which is the frame the run was for — the hills and the islets standing out of the sheet with the lighthouse beam cutting across it — and `haar-far` is the same instant at 540, the only frame in this scape that shows six islands as six tops in one fog. then `haar-none` takes the switch away, `haar-blow` takes the calm away at a wind well past the scour, and `haar-day` takes the night away at noon of the same week. the tour sees it too, and correctly: `night` moves 63.8 %, `winter` 11.8 %, and `default`, `near`, `far` and `noon` do not move at all.

## the mill the beck turns

this settlement has had a mill since the post mill went up on its shoulder, and it has had a **step** in its running water since `force` gathered the beck's fall into one drop. it has never had the building that is the point of the second one. a post mill is the *exposed* answer to grinding a crop — the one you build when the only power on the island is the weather — and a farm with a burn falling nearly two metres over nine does not need the weather. [`landscape/watermill.ts`](src/scene/landscape/watermill.ts) is the siting, [`props/watermill.ts`](src/scene/props/watermill.ts) is the house and the wheel, [`props/lade.ts`](src/scene/props/lade.ts) is the trough, [`landscape/mill-wheels.ts`](src/scene/landscape/mill-wheels.ts) is the one draw the turning costs, and the five knobs are [`config-watermill.ts`](src/scene/config-watermill.ts).

**it is the only building in the scape sited against two places at once.** everything else here answers to a point — the yard, the harbour, a rock, the summit — and is turned to face it afterwards. a mill answers to the bank it stands on *and* to the reach of channel that feeds it, and the two have to be solved together: a stand with no fall above it is a shed, a fall with no stand beside it is a waterfall, and the thing that makes either of them a mill is the trough between them. so the sweep is rings out from the *channel* rather than a grid over the island, every gate the ground can answer on its own is spent before a single mouth is looked at, and the mouth is then the **nearest** one upstream that clears the head — nearest rather than best, because every metre of lade is a metre of timber somebody cut, carried and now has to keep watertight.

**the lade is a run and not a prop, and that is the load-bearing decision.** the first cut baked the trough into the building at a fixed length and a fixed rise, which is what every other structure in this kit does, and it cannot work: the home island's beck falls a wheel's head in nine metres and the fell's takes sixteen, so one baked trough is right on one island and either short of the water or hanging over it on every other. worse, the *ground between* rises at the step's own grade — a straight trough at a gentle rise was buried halfway along on every station of every island, all six of them. so the lade is a world-space run like the fences and the drystone walls: straight between two given ends, its deck solved from them, and each bent cut to the ground it finds. the search then gates on the one thing a run cannot fix, which is a rise standing *over* the deck, walked at eight stations along the line the timber is actually laid on.

**three sides of the prop's own frame are spoken for, and by water rather than by taste.** local `-z` is the wet side, because a breastshot wheel drives a pit wheel and a pit wheel is indoors; local `+z` is therefore the door, facing the farm the flour goes back to; and the lade has to arrive *along* the wet wall rather than at it, because a wheel whose axle runs on `z` can only be filled tangentially — water arriving broadside hits the shroud and turns nothing. the first cut fixed the yaw from the trough and let the wheel land where it fell, and that handedness refused every site on two islands whose qualifying banks happen to lie on the same side of their own becks. the yaw comes from the *water* now and the trough is allowed in over either end of the wall, which is what a mill actually is: one filled from its left turns one way and one filled from its right turns the other, and `WatermillSite.feedSide` carries that through to the instanced wheel so it turns away from what fills it.

**the sill gate is measured in the building's frame, and it was not.** every other siting search in this scape walks its footprint on the *island's* axes, which is close enough for a three-metre hut. this room is four metres by three, it stands on a bank falling half a metre to the metre, and it is turned to face the water — so the two quadrilaterals are not the same quadrilateral. the axis-aligned probe ran along the contour on the home island and reported 0.6 m of fall under a building whose real corners stood 1.76 m apart in height. the probes are rotated now, and the fix put two islands *back* rather than taking any away, because the reading it had been refusing sites on was the wrong reading in both directions.

**seventy centimetres of stone under the sill, and it is not decoration.** a beck bank is tilted by construction — it is the side of a channel, and the search is held within three metres of that channel's edge — so there is no flat on it to find, and at the shieling's 0.55 m of tolerance the archipelago carried exactly one mill with five identical refusals. the building answers for it instead of the ground being asked to: `SOCLE_DEEP` is buried on the high side, standing on the low one, and it is the same number as the search's `SILL_FALL`, held in step by a test that measures the socle out of the geometry rather than trusting the constant.

**what it costs.** the house, its frame and the tail race are **700 triangles merged into the steading's one hero draw**, and the lade another few hundred beside them — no draw call for either. the wheel is **one `InstancedMesh` for the whole archipelago**, four instances of about 1 400 triangles on the material the steading already uses, one matrix write each on a turning frame and none at all on a frozen one. `AtmosphereQuality.wheelBuckets` is the only tier handle and, unlike `weirStakes`, it may not reach zero: an unwoven fish trap is a ruin somebody stopped working, and a shroud with nothing between its rims is a cartwheel. mobile draws every mill on the archipelago.

**the winter is the beck's winter.** the wheel's rate is `watermill.spin` scaled by what is left of the channel — `beckFreeze`, the same function the water in it reads — so there is one winter in the scape rather than two to keep in step. that also makes it the one moving thing here a *wind* does not stop, which is why `watermill.spin=0` had to go into `STILL` on its own: a still day does not stop a burn, and two metres of bucket somewhere else in every frame is a tour that cannot be diffed.

**`scape:map --stats` gains a `watermill` line**, and the mouth's own coordinates are on it rather than only the house's. the whole claim this search makes is that the two are on the same reach of one channel, and a pair of points thirty metres apart on the grid says that has stopped being true faster than any number beside them would. `head` is the reading that no picture can give: the wheel is filled at the trough's own rise, so a head drifting down toward it is a lade running level — water that arrives and then sits there — and a head running away from it is a mouth being cut ever deeper into its own bank.

**`--poses watermill` is four frames**, and two of them are controls. `watermill` is the building from across the channel at **12.82 %** against a reference without one; `watermill-lade` is the pose the *siting* has to be judged on rather than the geometry — the mouth, the trestles, the wheel and the beck between them in one frame — at **5.84 %**. `watermill-winter` is the rate's own control at a shut channel, **8.50 %**, and `watermill-none` is the meadow's beck, where a burn with no step in it rightly gets no mill.

**and that last frame does not come back at zero, which is worth writing down rather than tuning.** it moves **1.97 %** on an island the search refused. the meadow's structural block is byte-identical — same paths, same plots, same buildings, no `watermill` line — so nothing was sited there. what moved is the **scatter**: `dressing.ts` runs one candidate loop over the whole archipelago against one solver and one rng, so a disc reserved for a mill on the home island changes which candidates that loop accepts and shifts every draw after it, including the ones on islands with no mill. a control at 30 m of zoom magnifies a shrub that moved a metre into two per cent of a frame. this is a property of the dressing rather than of this run — it has been true of every building added since the solver was written — but it is the first time a pose set has been pointed at an island that was supposed to be untouched, and a future run that needs a *clean* control will have to fork the scatter per landmass first.

## the light that got through

the deck over this archipelago has cast a shadow since [`cloud-shadow.ts`](src/scene/cloud-shadow.ts) stopped being four uniforms only the ground could reach. it has never put any light back. that is half a system: a broken deck over a hazy sound lays the dapple down on the water *and* stands the beams up in the air under it, and a sky that only does the first reads as weather happening somewhere else. [`shafts.ts`](src/scene/shafts.ts) is the other half, [`config-shafts.ts`](src/scene/config-shafts.ts) is its three knobs, and `LAYER.shafts` is where it sits in the transparent ladder — under both fogs, because air with fog in front of it is dimmer air.

**it is not the post chain's god rays, and the difference is not a matter of quality.** the camera row's glare (its shafts share `look.lens` with the bloom) is a screen-space radial smear out of whatever bright pixels lie near the sun's projected position. it knows the sun and nothing else — not where the cloud is, not where the gaps in it are, not what the ground under them is doing — and it is `quality.godRays`, which is `false` on both cheap tiers. the capture harness pins `--tier mobile`. so the scape has carried a sun-shaft effect for as long as it has had a post chain, and **no still in this repository has ever been able to show one.** this one draws on every tier that draws anything.

**one map, read twice.** the beams sample the *same* `sky.cloudShadow` texture the ground's shadow multiplies by, at the same tile, drifting on the same wind at the same rate, thrown down the same key light. that is what the section actually claims, and it is stated as arithmetic rather than left to be preserved by hand: `shaftLift` is 1 at `y = 0`, which is the height `CLOUD_SHADOW_GLSL` assumes its ground is at, so the bottom sheet of the stack reads the cloud map **texel for texel** where the shadow reads it. a beam and the bright patch it lands on are one hole in one deck seen twice. the landscape publishes its `TextureCatalogue` for this and for nothing else: a second bake of the same recipe is two textures that agree until somebody edits one of them.

**the stack is what makes a flat quad lean.** the light reaching a point at height `y` came through the deck at a point `(deck − y)/deck` of the ground throw away from it, so each level sheet reads the map further back upsun than the one below it, and one hole therefore lights a different patch on every sheet — all of them strung along a single line. that line is the beam. it is **one draw call** for the whole column: every sheet is four vertices in one buffer, and the height is not in the buffer at all but resolved in the vertex shader from two uniforms, which is what lets `shafts.reach` be a live knob rather than one that needs a rebuild to be seen.

**neither shape knob is baked, and one of them nearly was.** `shafts.reach` and `shafts.taper` are both resolved in the vertex shader from uniforms against the one thing a vertex carries, which is its slot in the stack, so both move the column on the next frame rather than on the next reload. the first cut baked the taper into a vertex attribute at build time — a slider that needs a rebuild to be seen, which is precisely the thing [`instructions.md`](instructions.md) says a slider must not be. there is a test that says a vertex carries `aSlot` and `position` and nothing else, and another that says every sheet in the stack is wound facing *up*, at the camera that is always over it.

**the cover term is not the shadow's, and this is the one place the two systems must disagree.** `shadeAmount` multiplies by `cloudCover` straight, because more cloud is more shadow all the way to an overcast. beams do not work that way: an overcast has no holes for the light to come through and a clear sky has no cloud to cut the light into beams. so `shaftAmount` runs the cover through `4·c·(1−c)` — the simplest curve that is nothing at both ends and one in the middle — and a sky at nine tenths cover has the dapple at its strongest and no beams at all. **the two opposite silences are the reason `--poses shafts` carries two controls instead of one**, and the reason `scape:map` prints `broken` beside the cover: a frame with no beams in it looks exactly like a frame taken before any of this existed, and only that column says which of the two skies produced it.

**there is no golden-hour weight in it, and there was nearly one.** the length of a beam is the throw, the throw is the tangent of the sun's elevation, and a low sun therefore lays the shafts flat across the sound without being told to — thirty-two metres of lean at the parked hour and the better part of two hundred near the horizon, where `daylight.ts` holds the key light at `KEY_FLOOR`. a curve of the sun's height beside that would be a second answer to a question the geometry has already answered. at latitude 68 there is also no hour where it would fire: the sun is never overhead, so the beams never stand up in a pillar.

**what a beam is, is how much got through — and the first cut got that wrong.** the shadow only has to know *whether* there is cloud, so it runs one `smoothstep` across `CLOUD_EDGE` and is done. the beam ramps across the whole clear side of the cut instead, because a field value just under the threshold is a thin patch of cloud letting a little past rather than an open sky. the first picture taken of this section had the beam ramping over `CLOUD_EDGE` too, and since the deck's field is four octaves spanning about two thirds of nought-to-one around a mean of a half, that made most of the sky a full beam. what it drew was a warm film over the whole frame — a lens flare rather than weather — which the section's own doc comment had named as the failure mode before anybody looked at it.

**the first cut also drew nothing at all, and that is why `shafts-none` exists.** the stack's quads were wound facing *down*, away from a camera that is always over them, and every one of them was culled as a backface. the frame that came out was **byte-for-byte identical** to the frame with the strength at zero. a control pose that reproduces the switched-off state is the only instrument that can tell those two apart, and this section had one before it had a picture.

**what it costs.** **one additive draw call** — three sheets on a phone, eight on a workstation, all in one buffer — over a 256² map the cloud shadow had already uploaded, so **no texture memory at all**. one texture fetch and one `smoothstep` a fragment. the capture harness measured `draws 111` with the beams and `draws 110` with `shafts.strength=0`, which is the whole budget stated as a number: the stack goes `visible = false` rather than transparent below a thousandth of strength, because a world-wide additive quad contributing no light still costs every pixel it covers. `AtmosphereQuality.shaftSheets` is the tier handle and `minimal` gets **zero** — a graceful absence, which for this section is simply the sky it had before. each sheet's share is divided by the count, so a phone gets the same light through the gap with a coarser beam in it rather than three eighths of the effect, and there is a test that says the two stacks sum to within a tenth of each other.

**`scape:map --stats` gains that `shafts` line**, and it carries the half a picture cannot: a frame with no beams in it looks exactly like a frame taken before this section existed, so `broken` prints beside `cover` and the line accuses in words — *a clear sky: no cloud to cut the light into beams*, *an overcast: no holes left for the light to come through*, *no sun up: a beam is scattered light, and the moon raises none*. `lean 31.6m over 28.6m` is the other half, and it is what says whether the shafts are standing up in the frame or lying across it.

**`--poses shafts` is six frames**, and three of them are controls. `shafts` is the home island at 200 m, which is the zoom a ninety-metre hole and a thirty-two-metre lean read as a beam at; `shafts-far` is the same instant at 520, where the same system is soft patches of light on the sound, because that is what midday sun through broken cloud actually does; `shafts-low` is the hour, with the sun down at the bottom of its arc and the beams laid flat across the water. then `shafts-none` takes the switch away, and `shafts-clear` and `shafts-overcast` take the sky away from both ends — **both come back at `draws 86`, the same count as the switch at zero**, which is the cover curve stated as a number rather than as a picture. the tour sees it too, and correctly: `default` moves 1.10 %, `far` 1.46 %, `noon` 1.31 %, and `night`, `winter` and `near` do not move at all. the first two of those are a section gated on `day` leaving the two frames with no sun in them alone. `near` is the honest one: at a 10 m frame the camera looks along the ground, the lit column starts at the waterline and reaches 27 m, and every sheet pixel in that view is either over the top of the frame or behind the hillside the depth buffer put in front of it.

**nothing new went into `STILL`.** the beams carry no clock of their own: they drift on `wind.travel` at the deck's rate and they lean on the hour, and the capture harness already zeroes both. a section that needed a line in `STILL` would be a section that had invented a second clock.

## the water the narrows hurry

the sea in this scape has had a tide since [`tide.ts`](src/scene/tide.ts) landed, and the only thing that tide did was move the water *up and down*. that is half a tide. a tide is a wave crossing a shelf, so the water it raises has to arrive from somewhere and leave again six hours later — and between two islands a hundred metres apart, a sound's worth of sea goes through whatever gap there is, four times a day. where the gap is wide there is nothing to see. where it is tight the water stands up on itself: a **roost**, flat calm at slack and white an hour later, with no wind anywhere in the reason for it. [`landscape/roost.ts`](src/scene/landscape/roost.ts) is the whole of it and [`config-roost.ts`](src/scene/config-roost.ts) is its six knobs.

**the gates are found, not authored.** there is no list of straits anywhere in the config and no `isRoost` flag on anything. the search reads the depth grid [`shore-mask.ts`](src/scene/landscape/shore-mask.ts) is already building for the bathymetry, takes a chamfer distance transform of it to get how far every piece of water is from dry ground, and then asks two questions of every texel in the coastal band: **is the channel here narrower than `roost.gate`**, measured across the axis rather than from the nearest rock — and **does it come out into open water at both ends**, walked `roost.reach` metres each way looking for `roost.opening` of clearance. the second question is the one that does the work. a cove is exactly as narrow as a gate and has no tide going through it, because the water in it is a dead end; so is a tarn, so is the inside of the harbour. a build that only measured narrowness put a race up every inlet in the archipelago, and the test that states this is a fact about the data rather than a picture to squint at is the one that builds a cove and a strait of the same width and asserts that only one of them runs.

**it costs no map and no fetch.** the mask has carried a constant 255 in its alpha channel since the file was written — `r` is depth, `g` and `b` became the seaward bearing when the surf needed one, and the fourth byte was three quarters of a 512² upload doing nothing. the gate strength goes there. **no second texture, no second tap, no second bake of the height field**, and nothing for a tier gate to take away. `scapeRoost` gets the mask fetch the caller already made, exactly the way `scapeSurf` and `scapeCaps` do.

**which way the water is running comes out of the same fetch.** inside a channel the depth gradient leans *across* it — the deep line of a gate runs along it — so the perpendicular of the seaward bearing the mask already carries is the fairway. turn the channel and the ranks of broken water turn with it, with no second term anywhere saying so and no per-island authoring.

**the strength is the tide's own derivative, and it is resolved on the cpu.** `tideStream` is the cosine's own slope: zero at both slacks, hardest at half ebb and half flood, and normalised by the *spring* amplitude rather than by this hour's — which is what lets the month survive. divide by the amplitude in force and every tide runs at full rate at half water, neaps included; divide by the spring one and a neap genuinely runs slower, which is the first thing in this scape that makes `tide.spring` visible in something other than how far up the beach the sea gets. `roostAmount` squares it, because what a stream does to a surface goes as the square of how fast it is running, and because an hour either side of high water is properly flat on a squared curve and merely quiet on a linear one. **nothing went into `STILL`**: the stream is a function of `daylight.time`, which a capture has already stopped.

**the overfalls stand still.** that is the one thing about a race that is not like a whitecap. a cap is a piece of sea travelling downwind; an overfall is a standing wave over a fixed piece of ground with the water running *through* it. so the pattern is written in world coordinates with no travel term in it at all, and the only thing the sign of the stream does is decide which side of the gate the ranks sit on — because overfalls form just downstream of the narrowest point, where the water that was squeezed through spreads out and falls back on itself.

**the first build of that pattern was procedural, and it was the failure [`water-caps.ts`](src/scene/landscape/water-caps.ts) had already written down at length.** two sines folded together, no texture read, world-fixed and honest — and what it drew was a lattice of serpentine white stripes laid over the sound like corduroy, legible as a *pattern* at every zoom this camera has. arrived at independently, three sections later, from the other direction. the fix is the same fix: one dependent read of the fractal map the surface is already bound to, with the cut measured off that texture's own distribution rather than written down from nought-to-one. it is sampled faster along the stream than across it, which is what makes the ranks lie abeam — a race breaks in lines the water runs through, because the waves standing up in it are reflecting off both banks at once.

**that read is behind the gate rather than in front of it.** six per cent of the water in this archipelago is in a gate; everywhere else `scapeRoost` returns before it touches a sampler, and a warp with no gate in it never issues the fetch. that is why the cheap program can carry this at all — it was down to three dependent reads, and this is a fourth only where there is something to draw. **both programs run the same chunk**, for the reason the caps do: the capture harness pins `--tier mobile`, so a system the cheap lake cannot draw is a system no still in this repository can see.

**the search is capped at 512 texels a side whatever the mask is baked at.** two reasons, and the second is the one that matters. the cost goes as the *cube* of the resolution — the coastal band holds four times the texels at twice the size and each of them walks twice as far — so the ultra tier's 1536² mask turned a third of a second into minutes, and the first build of this section simply never finished loading. but a gate is a fact about the plan of a coast, and where two islands pinch a channel is not something a phone and a workstation are allowed to disagree about. capping the search and resampling into whatever the mask is means mobile, desktop, ultra and `scape:map` all draw the same races in the same water.

**the race lifts the alpha, and the first build forgot to.** a gate is by construction a narrow piece of water between two banks and therefore shallow the whole way across, and the lake's own alpha ramp fades the plane out over shallow ground so it is not painted onto the beach. the overfalls mixed into the albedo alone went straight back out through that ramp. broken water is air in water and you cannot see the bottom through it, so the roost lifts the alpha back exactly the way `scapeSurf` does — and it needed it more.

**`roost.spread` was 34 m and had to come down to 16.** the home island has fifteen islets round it, and at 34 m the trails out of fifteen islets' worth of channels met each other in the middle: the whole inshore sea came out as one continuous white field with the islands standing in rings of it. that is the failure this section can have, and it has a number — `scape:map --stats` prints the share of the archipelago's water that is in a gate, the line accuses past a tenth of it, and there is a test that states the same thing as a fact. 34 m is 8.9 %; 16 m is 6.2 %.

**the tour cannot see it, and that is the system rather than a fault in it.** this archipelago's gates are six to forty metres wide in a world 1520 m across, so at the tour's 1400 m frames a race is a handful of pixels under the haze — `default`, `near`, `noon`, `night` and `winter` all come back `same`, and `far` at 540 m registers 0.01 %. the temptation is to open `roost.gate` until an instrument can read it, and a sweep says what that buys: at 200 m and 260 m of gate the *count falls*, because the sounds between these islands are not through-channels at that scale — the search is not being generous, it is being right. a tide race is a local thing, and a knob turned until a tool can see it is a knob that has been lied to. so `--poses roost` is the instrument instead.

**`--poses roost` is six frames and three of them are controls**, and the trick is the one `--poses tide` invented: hold the hour and turn the tide underneath it, because two frames at two hours of one day differ by the light as well and the light is the larger signal. `tide.spring=0` is a flat month at the full range, which puts the stream at its own maximum without moving the week; `tide.lag=5.664` is high water at the same instant, which is slack. `roost` is the 23 m strait between the home island's northern shore and the islet off it, `roost-slack` is the claim — it has to come back as smooth as the sound around it — and `roost-none` is the switch at zero. `roost-calm` is the same frame at `water.whitecap=0`, which is the one picture where the race is the only white water in it; the caps are the larger signal at every zoom and that is how the two are told apart. `roost-guard` is a lane through an outer skerry chain with no land in the frame to read the water against, and `roost-sound` is four gates at 200 m, which is what says whether the system reads as a sound with tide in it or as a scatter of white smears.

**`scape:map --stats` gains a `roost` line** — `16 gates  tightest 6.1m  widest 37.9m  6.2% of the water  nearest 53.6m out  springs 0.72` — and it carries the two things no still can. the count is an outcome rather than a setting, so a retune that quietly halved the number of races would look identical at every pose but the one nobody takes; and `nearest` is the other one, because a system nobody at the farm could walk to is a system only the instruments know about.

**`scape-poses.ts` went past the 666-line ceiling again** and the four sets whose subject is the sea's own level moved out together into [`scape-poses-tide.ts`](scripts/scape-poses-tide.ts). the seam is a real one and not a line count: `tide` is the water level, `roost` is the water that level has to *move* in order to change, `saltings` is the ground it walks across and `causeway` is the crossing it closes — and all four share the one trick the subject forces on them.

## the weather the world outgrew

every noise field in this scape is a **tile**, and every one of those tiles was sized against a *frame*. that is the right instinct and it is written down in four separate places: a whitecap is a few metres of water, a wisp of mist has a real-world size, a cloud tile a little smaller than the widest authored view is a sky with several clouds in it. none of those facts changed when the scape stopped being one island.

what changed is the denominator. `archipelago.worldSize` is **1520 m**. the mist field tiles every 79 m, the cloud shadow every 92, the whitecap field every 175 across the wind. so the wide poses draw one tile **nineteen, sixteen and nine times over**, on a perfect lattice, and a lattice of the same comma repeated is not weather — it is wallpaper. it is the loudest thing in the frame at `far` and completely invisible at every close pose, which is exactly why it survived this long: the composition each of those numbers was tuned for is still correct at the zoom it was tuned at.

**the fix is not a bigger tile.** enlarging any of them takes the detail out of the close poses to buy a period nobody can see anyway — a 1500 m cloud tile is one cloud over the whole archipelago. what was missing is the other scale. [`weather-bank.ts`](src/scene/weather-bank.ts) is one more read of the map the ground shadow already binds, at a tile **`WEATHER_BANK_WORLD_FRACTION` times the width of the world**, and every field that tiles is now gated by it: cloud over the banks and open sky in the lanes between them, sea up under the weather and slack out of it.

**the period moves rather than going away, and that is the whole claim.** `atmosphere.weatherBank` biases a field, it does not make a sine aperiodic. what it does is make the *repeat* stop repeating: the same streak at a quarter of the strength, or at none, is not the same streak. the number that states this is in `scape:map --stats`, on the shade line, and it is the instrument the section exists for — `repeats 19.2x mist / 16.5x cloud / 1.25x bank`. several repeats across a world is a lattice; one is where the weather happens to be.

**0.8 of the world, not three.** the tile is near one rather than well over it and the second consideration is what fixed the number: the map is baked at `frequency: 3`, so a bank is about a third of its tile, and 0.8 puts that at four hundred metres — a squall over a sound. a first cut at 2.2 satisfied the period claim perfectly and drew a **gradient**, because every frame the scape has held one half of one bank.

**it is one field, in one frame, read by five things.** the four ground programs take it through `CLOUD_SHADOW_GLSL`, which biases the cloud field before the cut; the cloud deck and every mist sheet mask their own alpha with it; the lake's fragment stage walks the whitecap *cut* with it, exactly the way `paws` already did and for the same reason — a squall is water that has got up, not water that is whiter; and the lake's vertex stage scales the swell by it. all five read it in **world metres off the model matrix**, never in their own uv, because every sheet in both sky families carries a different `map.repeat` and a different scrolling phase — a uv here would be a different field on every sheet and none of them the one the ground reads. the lane that opens in the sky has to be the lane the water goes slack in.

**the deck is offset from the rest by exactly the throw.** the sky reads the bank where it is; the ground reads it `shadowThrow` metres back upsun, which is the same projection the shadow has always used. the mist takes no throw either — fog is the weather, not the shadow of it.

**nothing new went into `STILL`.** the bank has no clock of its own: it drifts on `wind.travel` weighed by `CLOUD_DRAG`, and the capture harness already zeroes the wind's strength. `WEATHER_BANK_DRIFT` is in **metres per unit of travel** rather than in tiles, which is the half of the scale rule that is easy to get backwards — a front crossing a coast is a fact about weather, so a world that doubles sees the bank scroll *half* as far per tile rather than racing across it.

**no tier gate, and that is deliberate.** it is one texture fetch, off a sampler every one of these programs already binds, plus one vertex fetch on a plane of at most 128 segments a side beside the bathymetry fetch that stage already makes. a mobile tier drawing the same cloud sixteen times across the frame is the *broken-looking* cheap version the quality rules exist to avoid, not a cheap one — so `mobile` gets the bank and the capture harness, which pins `--tier mobile`, is what photographed it.

**what was measured and what was not.** `scape:diff --poses tour` moves `far` and leaves the other five inside the threshold, and the diff image is the finding: whitecap streaks appearing and disappearing in world-scale clusters over the water, with nothing on the land. the deck's half could not be measured at all, and the reason is worth writing down for whoever tries next — the deck fades in over `viewSize` 724..1441 and **every pose in `tour` is at 520 or closer**, so the cloud deck is not in a single still this repository has ever taken. that is a gap in the poses rather than in the deck.

**and there is a lattice left that this did not cause and did not fix.** at `default` and `noon` the sea carries a fine regular pattern that survives `--skip post,shafts,clouds,mist,haar,rain`, `atmosphere.cloudShadow=0`, `atmosphere.mistAmount=0`, `water.waveHeight=0` and `water.whitecap=0`. it is on the water and not on the land. it is not the swell, not the caps, not the deck, not the mist and not the shadow — which leaves the lake's own fragment shading, and that is where the next run should start.

## the fall nobody could see, and the second one

this scape has had rain since `rain.ts` landed, and the module says what it is for in its own first paragraph: *a column sized to the frame rather than to the map, so the drop count is a screen density and 2 600 drops look like 2 600 drops from anywhere on the zoom range.* the box does exactly that. the **streaks in it did the opposite**, and nothing in the repository could tell.

an orthographic frustum sized on `viewSize` lands a view-space offset `d` at `d * height / viewSize` pixels from where it started. a mark that is to keep its size on screen therefore has to *grow* with the view. `rain.ts` divided — `STREAK / viewSize` — so a streak went as the **inverse square** of the zoom: a sixty-pixel rod at a ten-metre frame, and four thousandths of one pixel at the 1 400 m frame five of the tour's six poses are taken at.

the measurement is one command, and it is the finding whole:

```sh
bun run scape:shot --set weather.time=0.3 --set weather.rain=1
bun run scape:shot --set weather.time=0.3 --set weather.rain=1 --skip rain
# 800x500   changed 0   0.000%
```

**not one still in this repository has ever had any rain in it.** the fall was drawing, the draw count says so — 150 against 149 — and every pixel of it was sub-pixel. the ground went dark and glossy, the lake chopped, the bow came out on the edges of the band, and the drops themselves were never there. this is the exact failure the design record keeps naming in other systems and it had been sitting in the most-read module in the scape the whole time.

### the three scales, in one file

the fix is a *share of the frame's height* rather than a length in metres, because that is the only resolution-independent way to say "two pixels" — and it is the same form [`birds.ts`](src/scene/birds.ts) already uses for a wingspan that must not vanish. the same command afterwards reports **0.298 %**, and the step between those two numbers is the whole run's smallest and most useful measurement. [`fall-column.ts`](src/scene/fall-column.ts) is where it is written down, along with everything else both falls have to agree about: the box, the buffer, the quantised rates, the wrap, and the placement glsl. `screenSize(share, viewSize)` is three characters of arithmetic and the only reason it is a function is so a test can state the claim — the same number of pixels at every zoom on the range — as a fact rather than as a comment.

all three of the readme's scale classes meet in that one module, which is why they are named in it:

- **frame-sized** — the box. `FALL_SPAN` views across, `FALL_RISE` views high. never the world.
- **metre-sized** — the mark. a body's girth and the streak one exposure smears it into (`RAIN_MARK`, `FLAKE_MARK`, `STONE_MARK`), floored under a pixel. see *the shutter makes the mark* below.
- **world-sized** — where the fall *is*. only the hail has one, and it is `weather.hailCell` against `archipelago.worldSize`.

the ratio between the streak's length and its girth had to move with the fix and that is not a free tuning choice: sixteen-to-one is a fine proportion for a sixty-pixel rod and a sub-pixel hairline at any width a *correct* streak has.

### the shutter makes the mark

the share-of-the-frame fix kept the fall visible by drawing it as something it is not. at the farmyard frame (`near`, ten metres over five hundred lines, two centimetres a pixel) a hailstone a centimetre across was a six-pixel **opaque white disc** in front of everything — the loudest tell in the frame most people see. a photograph of that yard resolves a hailstone as a thin bright streak and a raindrop as a fainter one, because both are narrower than a pixel and longer than one: the shutter, not the body, makes the mark.

so the mark is in metres now, in one glsl chunk both falls include (`FALL_MARK_GLSL` in [`fall-column.ts`](src/scene/fall-column.ts), with its cpu twin `fallMark` for the tests):

- **what falls** is a `FallKind` — half its girth and half the streak a sixtieth of a second smears it into: a drop is 1 mm by 7 cm, a wet flake 6 mm by 1.2 cm, a stone 5 mm by 9 cm. `weather.sleet` slides the rain from the drop to the flake, and the fragment from a bright-headed smear to a soft round body.
- **the pixel floor.** a mark is never drawn under `MARK_FLOOR` (0.75) of a pixel across or along, or it falls between samples and flickers. metres per pixel is read in the mesh's `onBeforeRender`, where the drawing buffer's height is known — the only screen-sized number left.
- **energy, not area.** whatever widens a mark past its body spreads the same light over more of the frame, so the mark keeps `sqrt(body area / drawn area)` of its opacity — the root, not the ratio, because a sub-pixel streak reads by contrast and the eye and the film's shoulder are nearer the root of the energy. a shower stays readable in the yard and faint, not gone, at a hundred metres; past the squall handover (`fallMarks`) the marks give way to the sheet as before.
- **a few marks pass the glass.** one in eight (`MARK_NEAR`) is drawn as if close to the lens — up to four times wider (`MARK_BLUR`), round, and as much fainter as it is wider. hashed out of the cell the buffer already carries: no attribute, no draw.
- **a mark is a lens on the sky.** a drop has no colour of its own: it refracts the dome over it and the band at the horizon, and catches the key in its head. `fallTone` lights the fall's tint (the rain's grey, the year's white for sleet and ice) by the day's `horizon` and `skyTop` (`FALL_SKY` 0.35 of the dome, `FALL_GAIN` 1.25 for the glint), white balance already in them. the marks used to be the palette's grey-white at every hour — untoned ShaderMaterials never see the film — so a shower at dusk fell in white and the desktop `near` frame wore it as dashes over the barn; it now falls in the light the frame is in, visible against the dark and lost against the pale, and a night shower is dark. rain and hail both, no uniform or program.

`fall-column.test.ts` states the claims as facts: nothing is drawn under the floor, a resolved mark keeps all its light, a farther view keeps less, the yard's hailstone is a streak at least four times longer than wide and narrower than a pixel, and a blurred mark is wider and fainter. the hail's own `STONE`/`STRETCH`/`GRADE` constants and the rain's `STREAK`/`GIRTH`/`FLAKE_LENGTH` are gone, with `screenSize`.

## the stones ahead of the rain

a fall worth drawing was worth having two of. [`hail.ts`](src/scene/hail.ts) is the second thing that comes out of this scape's cloud, and it shares the first one's column, buffer, wrap and placement — what it does not share is any of the four things that actually make a hail shower one.

**when.** hail is not heavy rain and it is not cold rain. a shower of this kind is a column of air going up fast enough to carry water above the freezing level and hold it there, and the first thing that reaches the ground under it is what that column has already finished making. so `hailAmount` is a narrow pulse on the band's **leading flank** — `HAIL_LEAD` ahead of `BANDS[0].centre`, taken off that constant rather than written down as a decimal, so a run that reshapes the front cannot silently move the hail out of it. the stones arrive ahead of the rain and are over before the rain is at its hardest, which the map states as a number (`0.056 ahead of the rain`) and a test states as a fact about the two curves. **scaling `showerAmount` was the obvious first cut** and what it draws is rain that briefly goes white in the middle of itself, which is the one shape a hail shower does not have.

**what the year does to it is a weight and not a gate**, and that is the difference between `hailChill` and the `sleet` coupling beside it. snow is what the year turns the fall *into*, so it is a share and it is allowed to reach one. hail comes out of a cloud whose top is above freezing, and at this latitude that cloud is standing over the sound in every month there is — so high summer keeps better than half of it and only the deep of winter nearly takes it, where a column cold the whole way down delivers snow and the scape already draws that. a gate here would have been a system switched off for a third of the year, which is a system most visitors never find out exists.

**where.** this is the part that makes it a different thing on screen rather than a brighter one. rain fills the frame, because a front is larger than any frame this camera has. a hail shower is one convective **cell** a few hundred metres across — it hails here and it is dry over the next island, and that edge is the single most legible thing about one from any distance. so the fall is masked in **world coordinates**: the patch stands over a piece of the archipelago and the camera moves past it. `weather.hailCell` is a share of `archipelago.worldSize` for the same reason `WEATHER_BANK_WORLD_FRACTION` is — a world that grows again must grow its cells with it, or the one patch of hard fall becomes a speck in the sound.

the cell **travels** rather than fading up and down where it stands: it arrives upwind, crosses on the wind's own bearing, and is gone, with its position a function of the pulse's phase and nothing else. at the peak it is centred on the world origin, which is where the home island is — so the frame the scape opens on is a frame with stones in it, which is the `weather.time` argument again.

**what, and how fast.** a stone is round, bright and opaque where a drop is a long soft smear; it comes down at `RATE` times the rain's speed and takes about a quarter of its lean, out of the same `weather.fall` knob — which is what keeps the one line already in `STILL` able to stop both falls. that last pair is the most legible single difference between the two in a blow: the rain lays over at 0.42 m per metre fallen and the stones go very nearly straight down through the same gust. no capture can show it, because `STILL` zeroes the wind, so `hail-blow` names one.

### the column had to be clamped, and the first build changed 0.005 %

a frame-sized column over a world-sized cell is almost entirely outside the cell. at the 520 m frame the box is 1 456 m across and the cell is 334, so **nineteen stones in twenty were masked out** — the first build drew its shower at **0.005 %** of its own frame, which is the "nothing moved at all" failure the brief names, arrived at from the inside.

the column therefore covers **the part of the frame that is inside the cell**, which is the smaller of the two rather than either one of them: `sizeFallColumn` takes a ceiling in metres, and the centre is the cell's own, clamped to the slack between them so that a cell wider than the frame still follows the camera the way the rain's column does. it is continuous across the crossover, which is what keeps a zoom through it from popping. the same change is what lets the stone count be a third of the rain's and still draw a thicker shower. the hail's span is narrower than the rain's 2.8 for the same reason — margin spent outside a cell is margin spent on vertices the mask throws away.

### cost

**one draw call, one program, one static buffer and no allocation per frame**, measured at `draws 112` against `draws 111` with `weather.hail=0`. no texture, no upload, no survey, nothing in the build. the mesh goes `visible = false` outside the pulse — which is better than nineteen twentieths of every front — and again whenever the camera is not within a cell's radius of the shower, which on this archipelago is most of the rest. `quality.hailStones` is the tier handle and `minimal` gets **zero**: that tier already has `rainDrops: 0`, so a device that draws no rain drawing no hail is the sky it had rather than a broken-looking cheap version. no before-and-after frame rate was measured.

### what moved out, and why

`config.ts` went past its own raised 850-line ceiling on the two hail knobs, so [`config-front.ts`](src/scene/config-front.ts) is the next slice on the seam `config-guard.ts` names: there is one front, and `weather`, `squall`, `storm` and `rainbow` are the four things that happen to it — not one of the last three has a clock of its own, and a reader with any of them open wants `weather.time` in the same file. `scape-map.ts` went back past 666 on the hail line, so the eight weather readings' **type** followed the readings themselves into [`scape-map-weather.ts`](scripts/scape-map-weather.ts) as `WeatherStats`, which `MapStats` extends — every reader, the formatter included, goes on asking for `stats.caps` exactly as before.

## the gear the harbours leave out

every harbour in this archipelago has had boats in it since the fleet was routed, and not one sign that anybody **fishes**. the boats pass through; the water they pass over is empty from the shallows to the horizon, which on a coast whose whole economy is the sea is the one thing it cannot be. the six harbours now work creel ground. [`landscape/creel.ts`](src/scene/landscape/creel.ts) is the survey that finds it, [`landscape/creels.ts`](src/scene/landscape/creels.ts) is the one draw it costs, [`props/creel.ts`](src/scene/props/creel.ts) is the float and the stack of pots ashore, and the nine knobs are [`config-creel.ts`](src/scene/config-creel.ts).

the rule is a depth and a distance from home and there is no third one. lobster and crab are on broken rock in a few metres of water, so the ground is found between `creel.sill` and `creel.deep`, measured as water rather than as distance offshore, because a coast is not a circle. the second rule is the only one about people: a string is shot within `creel.range` metres of the harbour that works it, because a half-decked boat hauling by hand does not steam an hour to its gear. everything else falls out: `offered` on each fleet is how many bearings the shelf and the range both allowed, and it ranges from two off the fell to thirty-four off the meadow without a number anywhere saying so.

### a backline is shot along the contour, and the first cut was shot across it

the obvious first version walked each candidate bearing straight out from the jetty and shot pots down it, which is how a boat *leaves* a harbour and is not how it shoots gear. these coasts shelve from the waterline to a nine-metre seabed inside a couple of bays, so the band between the sill and the deep end is a **ring a dozen metres wide** — and a row shot across it was four pots long before the bottom fell out from under it. every harbour came back with the minimum string on one bearing, and two of the six came back with nothing at all. that is the shape of a rule rather than the shape of a fishery.

so the bearing out of the harbour only decides **where the string starts**. from there each pot is traced along the contour, and the trace is posed as a question about a *bearing* rather than about a point: the next pot is on the circle of one `creel.spacing` round the one behind it by construction, so the only thing left to solve is which way round that circle keeps it on its depth, and four newton steps on the angle do it. that ordering is the whole of why both halves come out exact at once. the version that solved for the point instead — step, correct back onto the depth, re-measure the chord — had the two pulling against each other, and it settled first at **five metres of gap where eight had been authored**, which is a knob quietly meaning something else, and then at eight metres of gap with **two and a half metres of depth across one string**, which is a backline shot down the shelf rather than along it.

the clamp on the swing is what makes a corner of the shelf come out as a line that *stops* rather than a line that doubles back over the gear behind it. so is `HOLD`: a trace that has wandered a seventh of the window off the contour it started on has stopped following the ground, and it ends there rather than walking down the slope **inside a window wide enough to hide it** — which is what the first contour-following cut did, and which no number in `scape:map` could have told apart from a shelving coast. the test states it as the fact it is: no string spans more than a third of its own depth window.

### and no two of a harbour's strings are on the same ground

measured pot to pot across the whole of both lines rather than between the two starts, because two contour traces that begin forty metres apart can still converge, and what matters is whether a boat hauling one fouls the other. without it the strings out of one harbour all trace the same contour from starts a few degrees apart and lie on top of one another, which from above is one string drawn twice.

the near end of the tether is not a formality either. a contour traced round a headland comes back **toward** the harbour it started from, and a pot that curled inside `creel.clear` is a rope round somebody's propeller — the string stops at the cut rather than stepping over it, and a `scape:map` run before that guard was in had gear thirteen metres off the jetty.

### a float rides the sea, and that is the whole of the tide coupling

`landscape/creels.ts` integrates nothing about the water. a mark is placed at the **maximum** of the seabed under it and the published sea less the float's own waterline, and that one maximum is the entire behaviour: a fleet that rises and falls through a spring tide, and a creel ground that dries out at low springs by sitting its marks on the ground, with no state and no branch anybody has to keep in step. at the authored sill nothing in the archipelago is ever aground, and `scape:map` says so rather than leaving it assumed.

the wind lies them over, by `creel.heel` times `wind.strength` times how much rope is under the float — a mark in six metres of water has the scope to lie right over and one in two has not, and that term is the depth the survey already measured rather than a tenth knob. the one clock it carries of its own is `creel.bob`, which is in `STILL`; the heel is held there already by the two lines that zero the wind.

**the float is mostly staff, and the test says so.** a creel float is sixty centimetres across, which is under a pixel at the zoom most of this sea is read at — what carries is the flagged pole over it, and the flag is a box rather than a plane because a single-plane flag disappears entirely at the bearing it is edge-on to. a mark invisible from a quarter of the compass is not a mark.

### what it costs

**one draw call, one program, one geometry, no texture and no allocation per frame.** at the desktop tier the archipelago carries 97 pots in one `InstancedMesh` of a four-part, 120-triangle prop, each one costing a maximum, a clamp and one rotation per frame. `quality.creelStrings` is the tier handle — `minimal` 0, `mobile` 2, `desktop` 3, `ultra` 4 strings a harbour — and zero on `minimal` is a graceful absence rather than a cheap version. it survives on `mobile` because two strings a harbour is under ninety marks in the whole world, which is the cheapest system in this scape by an order of magnitude and the one a phone has least reason to go without. the stack of pots ashore is a hero and costs nothing: it merges into the settlement draw beside the net rack it stands next to.

### and the tour cannot see any of it

said plainly, because it is the result rather than an excuse. `scape:diff --poses tour` comes back **`same` at all six poses** — 0.00 % at five of them and 0.01 % at `far` — and that is what a mark 0.6 m across and 2.4 m tall does at a frame 520 to 1400 m wide: under a pixel of float on two or three of staff, 97 times, against half a million pixels of sea. the dyke's section says the same thing about a wall, and the answer is the one it reached: a system the tour cannot resolve gets **its own pose set**, and `--poses creel` is five frames at 26 to 150 m — the pair at low and high water that is the tide claim, the near frame where the staff and the flag are separable, the one frame with the wind put back because `STILL` zeroes the heel, and the meadow's coast where two strings lie on one shelf without lying on each other.

what moved instead is the structural reading, and that is the honest measure of this one: `scape:map` gains a creel line, and `scape:diff` reports **no structural change** everywhere else — no island, path, plot or waterway touched.

## the one thing on the island with no job

everything standing on these islands was built for a job. the farm works its shelf, the mill takes the wind, the weir takes the tide, the croft takes the rock nobody else wanted, and the shieling takes the ten weeks of grass that are the only thing the hill grows. five of the six now also carry a **howe** — a bronze-age barrow, three thousand years older than the farmhouse, whose only purpose was ever to be looked at. [`landscape/howe.ts`](src/scene/landscape/howe.ts) is the search, [`props/howe.ts`](src/scene/props/howe.ts) is the mound, and the four knobs are [`config-howe.ts`](src/scene/config-howe.ts).

### a site chosen by what it looks like from somewhere else

every other siting search in this scape asks what the ground is like **underfoot**: how level, how high, how near the water, how far from the farm, how much fall the sill would have to bridge. this one asks a question about a *sightline*. the gate is a straight line from a person's eye at the farmyard — `howe.eye`, and it is a person's height rather than a tuning number — to the top of the raised mound, walked at a metre and a half and measured against the ground under it. where that line clears everything in between, the barrow stands against the sky; where it does not, there is a shoulder of the island's own hill in front of it and the mound is invisible from the one place it was built to be seen from.

that is the whole of the section, and it is the reason `scape:map` reports `seen` as well as a position. a howe sited on the finest top an island has and hidden behind the rise in front of it photographs exactly the same as an island that was never given one — the failure and the refusal are the same picture. the number is the only thing that tells them apart, and the test beside the search re-measures it rather than trusting the record the search wrote.

the prominence gate beside it, `howe.stature`, is a **floor and not the chooser**. a quarter of a metre over the highest ground fourteen away is a low bar on purpose: it is there to keep the sweep off open field, where the ring test would otherwise read a centimetre of fbm as a hill, and the skyline term in the score is what actually picks between the tops an island has. raise it and the gate starts deciding, which is the wrong gate deciding.

### a grid, where everything else here sweeps rings

the smokehouse, the shieling, the watermill and the mill all sweep bearings and rings out from the yard, and they are right to: every one of them is scoring on distance from the farm, and a ring sweep is a sweep already sorted by it. this search scores on distance not at all — a mound twice as far away is not twice the monument — and swept in rings it kept coming back to the same three stations on the one shoulder the shieling was already standing on, and reported **four of the six islands as having nowhere**. that is the shape of the sweep, not the shape of the archipelago. over a 2.5 m grid of the island's own frame it finds every top each one has.

what the grid then shows is that the binding constraint is not the one the section is about. four islands have tens of visible tops; the **home island has four** stations that are prominent, dry, outside the walk and not already standing under something the farm built, and only one of them is flat enough to kerb. the archipelago's crowded island is what `prospect` and `stature` are tuned against, because the island a reader spends their time on is the worst one to have no mound on.

### plopped, not merged, and the dyke does not have to walk round it

the mound is the only thing out on the hill that leaves the merged steading draw. a merged hero is baked at build time and can sit at exactly one height, which is right for a building the siting has already refused any fall under — and wrong for this, because a barrow is a pile of the ground it stands on. a `Ploppable` resolves its floor from the footprint and grows a foundation down onto whatever is under it, so the apron of stone a mound on a slope is revetted with is the skirt rather than a thing anybody modelled. that is what lets the kerb's fall gate be 1.8 m across a 7.2 m ring where a sill's is half a metre.

the head dyke is the one consumer of the claim list that is handed it **without** the barrow in it, and that is a finding rather than a convenience: left in, the mound sat on the home island's contour and the wall went from thirty-three metres of built ring to none at all. a head dyke is a line somebody walked along a contour laying stone, and what it does when it meets a mound already standing on that contour is run up to it and carry on out the other side. half the barrows that survived being in the middle of farmland survived because a wall was built *to* them.

the order the two hill features are sited in is also a decision, and it went the other way from the one the history suggests. letting the barrow go first — it is older, after all — took the home island's shieling off its own hill and the head dyke with it, because the hut's site is the scarcer of the two: it wants grazing, a level sill and a burn at once, where a barrow wants only a top that can be seen. the hut goes first and the mound walks round it.

### what it costs

**one draw call per island that has one, five in the whole archipelago, and no per-frame work at all.** the mound is a 1 040-triangle prop — six frusta on a cosine profile, twenty-eight kerb stones, the dig and its spoil — merged into one geometry on the shared ground material, which is the same material and the same program the five farmstead buildings already plop on. nothing about it animates, so `STILL` gains nothing and the capture harness has nothing new to stop. the mobile tier carries it in full: there is no tier gate, because five static props is cheaper than one more spruce in the scatter, and a barrow that only exists on desktop is a barrow the reader never sees.

the structural cost is nothing, and `scape:map` says so: footpaths, dykes, plots, becks, piers, weirs, watermills and the whole waterway network come back **identical** to the run before it, on all six islands.

## the swell the wind never turned

everything in this scape leans on the one wind. the smoke leans on it, the grass leans on it, the whitecaps lie downwind of it, the surf picks the coast the sea is running *into* by it, and the breakers march in on its integrated travel. the **surface** did not. the swell was three sines locked to the world axes — `sin(x * 0.09)`, `sin(y * 0.13)`, `sin((x + y) * 0.062)` — so a sea blowing from the south-west had its crests running exactly where a sea blowing from the north did, and the foam on top of it was the only thing that knew the difference. [`landscape/swell.ts`](src/scene/landscape/swell.ts) is the sea's shape: a dispersion relation, a fan of three trains built on the wind's own bearing, green's law on the mask's own depth, and the shader chunk both stages share. `water.ts` keeps the uniforms, because the uniforms are the lake's.

### not one still in this repository has ever had a wave in it

the finding came first and it is the same shape as the rain's. the swell advanced on `elapsed` — raw wall seconds, with no rate anywhere in the config — so the only thing that could hold it still for a capture was its **amplitude**, and `STILL` duly carried `water.waveHeight=0`. every frame `scape:shot` and `scape:diff` have ever produced, on a coast that is eighty-one per cent water, was taken on a sheet of glass. the guard in `scape-shot.test.ts` even named it, under a heading that says exactly what the cost of that is: *amplitudes that gate motion* are systems a capture can only hold still by removing.

`water.waveSpeed` is the fix and it is three lines of arithmetic. the phase is integrated off the frame's own step instead of read off the clock, so the rate reaches zero without the sea jumping a crest when the slider comes back up, and the step is clamped so a tab that has been asleep for a minute does not teleport the swell on focus. `STILL` now holds the rate and leaves the height alone, `water.waveHeight` is out of `GATES_MOTION`, and **every pose in the tour gained a sea** — which is why the diff for this run moves all six and is not a regression.

### a fan, not a grid

three trains rather than one, because a real sea is never one wave and a single train is a corrugated roof. they are fanned either side of the bearing the wind is pushing on by `water.swellSpread` — zero is the long-crested ocean swell that arrives after a thousand miles of sorting, wide is a wind sea with no direction left in it — and the fan is **asymmetric**, `+1` against `-0.62`, because a symmetric pair either side of a dominant train is a standing beat and a beat on open water reads as a lattice. the amplitude shares are the three the axis-locked sines already had, so `water.waveHeight` means what it always meant.

the rates are not authored. `ω = sqrt(g k)` is the deep-water dispersion, so the long train outruns the short one because it is longer and for no other reason, and `water.swellLength` — metres, and they stay metres, because crest to crest is a fact about the water and the fetch behind it rather than about how wide the world is — sets all three through it. at the authored 70 m the sea runs at 10.45 m/s on a 6.7 s period. the three sines it replaces ran at about six metres a second in no particular ratio to their own wavelengths, and nothing said why.

the bearings are resolved on the cpu, once a frame. three sines of one angle against three dot products in the shader, rather than per vertex and per lit fragment — and `uSwellRun[0]` **is** `uSwell`, the same bearing the surf and the caps read, so there is still one answer in the scape to which way the sea is going.

### and a bank it has to climb

green's law: a wave crossing onto a shelf keeps its energy, loses the water under it, and pays the difference in height — amplitude as the inverse fourth root of the depth. it is why a sea that is nothing at all out in the sound stands up in ranks over a bar with no wind having changed, and it is the claim the drowned bank's own section in this file has been making since it was written, about a surface that crossed it perfectly flat.

**the depth is the bathymetry mask's, in fractions of its 3.2 m saturation**, and that is the whole of what "deep" means here: a fraction of one is the deepest water this scape resolves and is where the gain is exactly one. everything shallower is shelf. this is deliberately *not* a wavelength — a 70 m swell truly feels the bottom at thirty-five metres, and authoring that number would be authoring a depth the mask cannot see. what it costs is nothing: the vertex stage was already fetching the mask for the freeze and now takes the whole texel instead of its red channel, and the fragment stage resolves the gain beside the depth the surf band was already reading, three statements into a local that the rest of `main()` can see. **no second tap, at either stage.**

the gain is capped at two doublings and lipped to zero over the last few centimetres, for the surf's reasons: a wave about to break is the surf band's business, and a swell drawn on wet sand under a plane that is already fading out against it is a ripple on a beach. `scape:map` reports the gain at three depths — deep, over the drowned bank's crest, and at the depth the breakers start — and accuses in words when the shelf never lifts the swell at all, or when one crest has grown wider than the archipelago.

### what it costs

**nothing new.** three sines and three dot products per vertex and per lit fragment, against the three sines the axis-locked field already cost; one `pow` per vertex and one per fragment for green's law; six uniforms, three of them a `vec2[3]`; no texture, no allocation per frame, no geometry and no draw call. there is no tier gate and there is nothing for one to take away — the sea had this cost before it had a direction.

## the fence the road needed

everything standing on these islands was sited by a **shape**. the mill takes the one exposed shoulder, the chapel the one knoll the yard can see, the weir the one flat the ebb drains, the barrow the one top that stands against the sky — every one of them a fact about ground that would be just as true in a place with no weather in it at all. the winter the wind moves, meanwhile, has been a thing the ground *has* since [`drift.ts`](src/scene/landscape/drift.ts) landed, and nothing had ever been placed from it.

two of the six islands now carry a **snow fence**: a run of driven posts, two rails and gapped laths, standing square across the weather fifteen metres upwind of the one piece of the island that has to stay open all winter — the cart track. [`landscape/snowfence.ts`](src/scene/landscape/snowfence.ts) is the search, [`props/snowfence.ts`](src/scene/props/snowfence.ts) is the timber, and the six knobs are [`config-snowfence.ts`](src/scene/config-snowfence.ts).

### the question is a product, and neither half of it is the question

a road drifts where two things are true at once, and a threshold on either alone fences the wrong half of an island.

- **is the ground banking.** `faceAmount` against `driftDirection` — the same reading the snow line swings on, and the same function the sun's aspect uses. positive is a lee face: the side the drift builds on.
- **does it bank across the road or along it.** a track running down the wind collects nothing however sheltered its ground is, because the snow is travelling the way the road goes. so the shelter reading is multiplied by `|t × w|`, how squarely the track lies across the weather.

`driftRisk` is that product, and the gate `snowFence.bite` sits on it rather than on either factor. shelter alone fences the whole lee half of an island; bearing alone fences the exposed crossings that never drift because nothing lies on them. [`snowfence.test.ts`](src/scene/landscape/snowfence.test.ts) states both halves as facts about the data: a fully sheltered face lying *along* the weather reads `0`, and a weather face lying across it reads `0` as well.

### the fence is not built where the drift is

the rule a reader would get wrong from first principles, and the only way this structure fails. a snow fence does not stop blowing snow — it slows the air until the snow falls out of it, and the bank forms **in the fence's lee**. so the line stands `snowFence.setback` of its own heights upwind of the stretch it guards, and the drift it throws lands on the open ground between the two. a fence built on the verge is a fence that puts a wall of snow on the road it was built for.

twelve heights is the shallow end of what the handbooks give, and it is chosen against this coast rather than against them: these islands stand five to twenty-three metres out of the water and their cart tracks run from a farmyard to a shore, so a setback of twenty heights is in the sea on every one of them.

the line is **square to the weather rather than parallel to the road**, and it is as wide as the guarded stretch's shadow across the wind plus four metres of overrun at each end. a fence laid along a winding track presents a different angle to the wind every ten metres and throws a drift that is deep in places and nothing in others; one straight line throws one even bank. on these tracks the difference is large — the sound island's worst stretch is twenty-five metres of road whose shadow across the weather is eighteen.

### the refusal is the finding

four of the six islands have a stretch of cart track worth fencing and **two of them have nowhere to put the fence**. the home island's setback stands in the sea; the meadow island's stands in its own farmyard. that is not a tuning failure, it is what a twelve-metre-high island with a road from the yard to the water actually offers, and it is the reason the search comes back with a **measurement rather than a site**:

```ts
interface SnowFenceSurvey {
  drifts: number            // metres of this track standing on a drifting face
  run:    SnowFence | null  // and whether anything could be stood upwind of it
}
```

a bare `null` makes a road that never drifts and a road that drifts with nowhere to help it the same blank, and they are opposite facts about an island. `scape:map --stats` reports `drifts` on the islands that got nothing, which is the only place it can be read — the ridge island's `0 m` and the home island's `14.4 m` are two completely different refusals printing the same word.

the search also tries **every** qualifying stretch, worst first, rather than the worst one only. the stretch that drifts hardest and the stretch that can be fenced are two different questions, and a cart track that runs from a farmyard to a shore makes the first answer unusable often enough that the second stretch is frequently the island's real one.

### what it costs

**no draw call, on any tier.** the whole run is merged into the steading's single hero geometry beside the head dyke, the field fences and the churchyard wall, which is also why the structure has no `enabled`: `snowFence.height` at zero takes the timber out of the scape through the arithmetic that places it rather than around it.

the archipelago carries **36 m of fence — 16 posts, 14 bays** — against something like six hundred metres of head dyke, so this is a rounding error on the hero merge's vertex count. `quality.fencePalings` is the one tier handle: seven laths a bay on `ultra`, five on `desktop`, three on `mobile` and **zero on `minimal`**, which leaves a railed run standing rather than taking the fence off the island — a croft with its boards off for the summer is a real thing, and the graceful absence the brief asks for.

two proportions in the timber are load-bearing rather than decorative. the laths are set a lath's width apart, because a snow fence is about half open by design and a solid board fence throws a shorter, steeper drift and scours a trench at its own foot. and the cladding stands clear of the ground by a tenth of the height, so the first bank it throws passes under it instead of burying it in the first week of the winter it was built for.

the braces rake **downwind and only downwind**, which is the one part of a fence that says, in a still, which way the weather on this island comes from.

### what it does not yet know

the **treeline has never heard of it**. `driftRisk` reads the ground's aspect and the road's bearing, and neither of those knows what is growing on the ground — so the sound island's run stands in standing spruce, which is a fence built where the wood already does the job. a fetch test against [`treeline.ts`](src/scene/landscape/treeline.ts) would refuse that site in one gate.

and **nothing lies against it**. the whole claim is that a bank forms in the fence's lee, and lying snow in this scape is [a surface response with no accumulation in it](#the-year) — so the one place here where a drift is a *made* thing is still drawn as the same wandering contour as the rest of the hill.

### `--poses fence`, the twenty-sixth set

**`scape-poses.ts` went past the 666-line ceiling again** the moment a twenty-sixth set arrived, and `drift` left with `fence` into [`scape-poses-snow.ts`](scripts/scape-poses-snow.ts). the seam is a real one and not a line count: `drift` is where the wind puts the winter it has already dropped, and `fence` is the one piece of settlement in the scape sited from exactly that reading — a set for the cause and a set for the only thing that answers it.


the tour cannot see this one, for the reason it could not see the hillside: twenty-six metres of lath fence six hundred metres from the tour's focus is under a pixel of timber at 1 520 m. four frames on the sound island at deep winter and noon — `fence` at 60 m with both the structure and the road it guards in frame, because a fence photographed alone could be standing anywhere; `fence-bare`, the same frame with `snowFence.height` at zero, which is the scape exactly as it was before this run and the only honest control there is; `fence-near` at 22 m where the laths and the braces are timber; and `fence-fell`, the other island's ten-metre run, because two islands got very different fences and a set showing only the good one would be a set chosen to flatter the search.

## the arm the landing never had

the settlement has two pieces of water and they have exactly opposite problems. until this run only one of them had ever been answered.

the **harbour** is a cove picked for shelter, and [`landscape/pier.ts`](src/scene/landscape/pier.ts) measured how sheltered: on the home island every bearing out of it runs into the far bank inside four metres, which is why the trestle refuses the site and why the fish weir takes it instead. there is no sea in there to keep out, because there is no way out.

the **landing** is the other half of that pair and had never been given its own answer. it is sited for a *way out* — the ferry network is routed through it, so it is on navigable water by construction — and on this archipelago navigable water means the sweep off it saturates at 280 m of open fetch on the bearings that matter. the only thing standing in all of that was seven metres of jetty on six piles.

five of the six landings now carry a **breakwater**: a rubble mound tipped out from the shore a shed's width along from the jetty, carried out on the shelf and hooked back across the front of the boats, with a level capping along the top and an apron of larger stone tipped against the face that gets hit. [`landscape/mole.ts`](src/scene/landscape/mole.ts) is the search, [`props/mole.ts`](src/scene/props/mole.ts) is the stone, the seven knobs are [`config-mole.ts`](src/scene/config-mole.ts), and it is raised beside the jetty in [`landscape/dressing-harbour.ts`](src/scene/landscape/dressing-harbour.ts).

### it is the first structure here built against the sea rather than into the bed

the pier asks where the bottom will take a pile. the weir asks where the tide walks far enough to strand a fish. the causeway asks how often a bar is covered. every one of those is a question about *ground*.

a breakwater is a question about **water**: how much of it has room to build up before it arrives, and whether anything stands between that and the boats. so the first thing the search does is sweep the whole compass off the landing, walk every bearing until it runs into something, and reduce the result two different ways — because they answer two different questions.

- the **fetch** is the worst single bearing. what wrecks a boat at its moorings is the one direction the sea has room to build on, not the average of the horizon.
- the **bearing** is the fetch-weighted vector mean. the worst bearing *saturates*: on an open coast a dozen of them hit the sweep's horizon together, and picking the first of those is picking an artefact of the loop order.

`mole.exposure` sits on the first of those and is the switch. there is no boolean beside it, for the reason there is none beside `weir`'s tide: a landing with no sea in front of it keeps its bare jetty, and raised past what the coast offers the whole archipelago comes back `null`.

### the shelf runs along the shore, not away from it

the first cut of this went straight out on the shore normal and hooked at the end, which is how a breakwater is drawn in a textbook. it produced **nothing on any island in the archipelago**, and the reason is the whole character of this coast: these banks go from dry to five metres of water inside two station lengths, so a run carried straight out of one is off the buildable bottom before it has laid four stones.

what is actually buildable here is the shelf, and a shelf runs *along* a shore. so the bearing is searched the way the pier's is — fifty degrees either side of the normal, in ten-degree steps, on both hands of the landing — and what comes back is an arm leaving the beach at a slant, which is what a mound tipped off the end of a cart track does anyway.

the depth the rubble stops at was swept rather than reasoned, and the sweep is worth recording because it says more about the coast than about the arm:

```text
tipped 2.6   home:NONE  ridge:12m  meadow:17m  sound:NONE  fell:12m  shield:NONE
tipped 3.8   home:24m   ridge:12m  meadow:24m  sound:NONE  fell:12m  shield:12m
tipped 5.0   home:34m   ridge:17m  meadow:26m  sound:NONE  fell:12m  shield:NONE
```

at 3.8 the coast has the most arms on it. past 5 it starts *losing* them again, because a deeper allowance lets the stem run further out before it hooks and the hook then finds nothing to turn onto.

### which hand it is built on is measured, not ruled

the obvious rule — put it on the weather side — is wrong about as often as it is right on a coast this crooked, because the shore beside a landing is a curve and the hand that reaches the sea is whichever one the curve happens to swing toward. so both hands are solved, across the whole arc, and the candidate that shadows more of the sweep wins with length breaking the ties.

that comparison needs a number, and the number is the structure's whole claim: **`shelter`, degrees of the landing's own horizon the finished course now stands in the way of.** it is to a breakwater what `standing` is to a weir and `depth` is to a pier — the one measurement that separates a structure from a shape, and the one that is invisible in a still. a photograph of an arm shows stone in water whether the water behind it is quiet or not.

so the third refusal is the interesting one. an arm that shadows nothing is a pile of stone, and `solveMole` returns `null` rather than build one. [`mole.test.ts`](src/scene/landscape/mole.test.ts) states the claim as a fact about the data rather than as a comment: every arm in the archipelago shelters some of the horizon it was built against, and every head is brought back toward the line the landing faces along — which is what a hook *is*, and what a straight mound standing beside the boats would fail.

### a wedge, which is the first cross-section in the scape

the two things this coast already had on the water are both **lines**: a trestle is piles under a deck, a weir is a band of stone a foot proud of a flat. a mound has a *shape*, and from the isometric camera that shape is nearly all of what you see — so the courses are laid by the batter rather than stacked straight. each one sits on the half-width the slope has reached at its own height, which is what makes the thing read as stone that was tipped rather than stone that was built.

`mole.batter` is 1.25 and that is a shade steeper than loose granite's own angle of repose. the shade is deliberate: at true repose a crest standing five metres over the bed at the head spreads nearly nine metres either side, and the arm stops reading as a built thing and starts reading as a second island with a path on it.

the crest is **level and the bed is not**, the same rule the pier's deck follows and for the same reason: a crest that followed the bottom down would be a ramp into the sea. so the arm grows taller as it goes out, and the foot grows wider with it.

### what it costs

**nothing in draw calls.** the course came out of the bed and every course of stone is whatever the crest left over that particular station, so there is no fixed shape to stamp — it is a parametric run in world coordinates, the shape `buildPierRun` and `buildWeirRun` already took, merged straight into the steading's one hero draw. five arms across the archipelago, zero draws, zero textures, zero uniforms.

the stonework follows `quality.dykeSpacing` for the reason the weir's does: it is a drystone argument about station spacing against stone length, and it is the same argument in the water as it is on the hill. the one handle of its own is **`quality.moleArmour`**, metres between blocks on the seaward apron, and like `weirStakes` it is allowed to reach zero. an arm without its apron is a sea wall nobody has re-armoured since it was built, which is a thing that exists on every coast of this kind — a graceful absence rather than a broken cheap version. the minimal tier gets that; mobile gets the apron at 2.4 m, desktop at 1.7, ultra at 1.15.

`station` is derived rather than exposed, at three quarters of `mole.width`. it is what the shelter sweep is measured against *and* what the mound's own resampling starts from, and a second knob there would be `width` restated and free to drift away from it — which would leave a course with gaps the sweep could see through.

### the sixth island, and why it keeps its bare jetty

`sound` refuses. its landing is as exposed as the rest — the sweep saturates — but neither hand of it holds a run of rubble four stations long inside the depth a cart will tip into, so there is nothing to build and the search says so. that is the same shape of answer the pier gives three harbours and the weir gives five, and `scape:map` prints the reason rather than a blank:

```text
mole NONE  <- the landing is sheltered already, or no hand of it would hold a run of rubble
```

## the band the sea wets

this coast has had a moving waterline since the tide landed and a surf band since the shore learned which way the weather was on, and both of them stop at the same place: the water. a millimetre above it the ground was as dry as the fell. so the one line in the archipelago where the sea actually touches the land — the line a person standing on the beach is looking at — was the one line where nothing happened.

a coast does not have an edge. it has a **band**, and the band is wet, dark, briefly white at the top of it, and wider on a beach than on a cliff by exactly the ratio of their slopes. [`landscape/swash.ts`](src/scene/landscape/swash.ts) is that band: a published run-up relation, a fragment chunk, and the survey `scape:map` walks the coast with. [`config-swash.ts`](src/scene/config-swash.ts) is its six knobs, and every one of them is dimensionless.

### the width is the swell's own number, not a number anybody chose

the run-up is **hunt's relation**, on the ground the fragment is standing on:

```text
R = H · ξ          ξ = tanβ / sqrt(H / L)
```

`ξ` is the iribarren number — the beach's gradient measured against the steepness of the wave arriving on it — and every term of it was already in the scape. `H` is `water.waveHeight`, `L` is `water.swellLength`, and `tanβ` is the ground's own normal, which the ground program has carried in `vScapeFace.x` since the grain learned to weigh itself by how horizontal a face is. nothing is fetched, nothing is baked, and no new varying is emitted.

that is what makes the band **self-sizing** rather than authored, and the arithmetic is worth doing once by hand. the horizontal walk is `R / tanβ`, and the gradient cancels out of it exactly:

```text
R / tanβ = H / sqrt(H / L) = sqrt(H · L)
```

**6.2 m at the authored sea, on every beach the fit still holds on.** a shingle bank at 1:12 and a sand flat at 1:40 are wetted the same distance inland by the same swell, and the vertical rise is what differs. none of that is a number in the config, and `swash.test.ts` states it as a fact about the data rather than re-deriving it.

### the ceiling is doing most of the work, and the survey is how we know

`swash.steep` is the ξ at which the shore stops dissipating: above about 2.5 a wave stops spilling up a beach and starts surging against it, and hunt's line — which is a fit to spilling breakers — would otherwise carry a sheer granite face metres of run-up it has no beach to spend. the vertical run saturates there and only the horizontal walk goes on shrinking, which is what makes the crag a splash zone a handspan deep rather than a tide mark two storeys up.

what was not obvious until it was measured is **which half of the relation this archipelago actually uses**. the `swash` line reports the median gradient within four metres of the waterline:

```text
swash run 1.38m / 1.38m most  walk 2.19m / 6.2m widest  grade 1:2.8  wets 448/1162 of the littoral
```

1:2.8 puts ξ at about four. the typical shore here is **over** the ceiling, so the clamp sets the band on the rock and hunt's line sets it on the sand flats and the saltings — and `run` and `tallest` agreeing to the centimetre is that read out loud. a scape with a gentler coast would see the opposite line, which is the point of printing the gradient beside the run rather than the run alone.

the median and the maximum are both there because a coast with one crag on it has a maximum that says nothing about the rest of it. `wets` against the littoral count is the number that catches the failure a still cannot: a relation that has quietly stopped reaching the ground anywhere but the one beach a screenshot happens to be pointed at.

### the band moves because the swell does, on the swell's own clock

the wet is not a contour. the live edge runs up and drains back at the **dominant swell train's own phase**, dotted against the same run bearing and advanced on the same integrated clock `scapeWave` draws the surface with, with the sign the surface uses — so the bore walks up a beach as the crest that raised it arrives, and a headland is wetted a moment before the bay behind it. neither of those is authored anywhere. both fall out of sharing one clock.

**sharing it meant moving it.** the lake used to integrate the swell off `elapsed` inside its own `update`, which was correct while the lake was the only thing drawing the sea. it is not any more, and a second clock on the shore would be a bore walking up a beach under a crest that was somewhere else. the clock is `landscape/index.ts`'s now — one `advanceSwell` per frame, handed to `water.update` as a phase and to the ground material as a swash — and `water.ts` lost sixteen lines and its `elapsed` argument in the move, which is what brought it back under the 666-line ceiling the swell window had just pushed it over.

the surge is skewed, `pow(x, 0.6)` on the cosine, because a bore and a backwash are not the same shape: the water runs up fast and drains slow, and a symmetric band reads as a stripe sliding rather than as a sea breathing. `STILL` needs no new line for any of it — `water.waveSpeed=0` holds the clock, so a capture gets a shore frozen at one instant of its own surge rather than a shore caught halfway up a wave it can never finish.

### what stays wet after the water has gone, and what is only wet once

two bands, not one, and the difference is memory. sand the last wave reached stays dark for a good many waves after it, so the **damp** runs all the way up to the full run-up and only the **wet** inside it oscillates. `swash.soak` is the share the damp keeps, and at 0.72 the band's outline is the run-up and what moves is the depth of the colour in it. a fragment has no memory to decay, and it does not need one: the maximum of the two is the whole model.

the wet itself is the two-sided read `weather.wet` already uses for a shower, because it is the same physics — a water film traps light the dry grains would have scattered back out, and that film is smoother than anything under it. albedo down, specular up. doing only the first gives a shore somebody turned the lights down on; doing only the second gives a shore made of plastic.

the **lace** at the top of the run is drawn in `palette.foam`, the same white the surf, the caps and the wakes are in, because a bore running up a beach and a breaker tripping over a bank are the same substance. it is gated on the surge as well as on the edge, so a shore at the bottom of its backwash carries no white at all.

and the band is deliberately **not** weighted by the `lie` the shower and the snow are. rain lands on what faces the sky and snow settles on it; the sea wets what it reaches, and what it reaches on this coast includes the seaward face of every jetty pile, every mole stone and every wave-cut platform standing at the waterline.

### which shore, and how far below the waterline it gives out

`swash.lee` is the same shape as the surf's `SURF_LEE` and is read off the same compass the winter's drift is — `vScapeFace.z`, the face resolved against the **base** wind bearing rather than this instant's gust. so a coast cannot be taking the sea on one side and running it up the other, and the band veers when the wind does without a second bearing existing anywhere. a third of the weather shore's run is what the lee keeps, which is harder than the surf's own lee for the reason the whitecaps' is: what reaches a sheltered beach has refracted round the headland rather than been stopped by it.

under the waterline the band fades out over 40 cm rather than ending, and that is a seam rather than a nicety: the lake thins out against the sand rather than ending either, so a wet band with a hard bottom edge would show its own edge through the last few centimetres of water.

### what it costs

**no draw call, no triangle, no texture, no new varying and no tier gate.** thirteen uniforms and about twenty lines of arithmetic in the ground fragment, on three values it was already holding — the altitude the snow line computes, the face angle the grain weighs itself by, and the world position the cloud shadow is read at. the altitude moved out of `seasonFragment` into a chunk of its own so that the snow line and the swash read one dot product rather than two under different names.

it is on every tier, and that is a decision rather than an oversight: a band that only exists where there is a normal map to spare would be a coastline that changes shape with the hardware, and the capture harness pins `--tier mobile`, so an effect the cheap ground cannot draw is an effect no still in this repository can show. the lite path and the full path take the identical chunk.

foliage does not get it. the band is a gradient and a shelter taken off the face varying, and foliage emits neither — a tuft standing in the wash is wet by the sand it is standing in.

### `--poses swash`, the twenty-seventh set

the tour cannot see it, and the frame is why rather than the clock: the run-up is about two thirds of a metre of rise and a couple of metres of walk on the typical shore here, which at the tour's fifteen-hundred-metre frame is four pixels under the haze. a knob turned until the tour can read it is a knob that has been lied to, so the set comes down to the shore instead.

`swash` is the harbour bank west of the landing, the flattest coast on the home island and the one the `tide` set already aims at. `swash-crag` is the other end of the gradient, where the claim is that the *same* relation leaves a handspan rather than a tide mark. `swash-blow` is the gust lift, which no other frame can show — `STILL` zeroes `wind.strength` by definition, so every other frame draws the dead-calm three quarters. `swash-back` moves the band by moving the *sea under it*, since the clock is stopped: a longer swell puts the far side of the surge over the same ground. `swash-none` is the switch at zero and has to come back byte-identical to the shore this scape had before the band existed.

## the lee the land throws

six islands, fifty-nine skerries, a breakwater twenty-four metres out and a causeway across a sound — and the sea went through every one of them. the surf knew which way a *coast* faced, because [`shore-mask.ts`](src/scene/landscape/shore-mask.ts) bakes the seaward bearing into the bathymetry's spare channels and a fragment can dot against it; the whitecaps borrowed the same reading. that is not shelter. a baked gradient only exists within a texel or two of a bank, so the lee it drew stopped *at the bank*: the water a hundred metres behind an island broke exactly like the water in front of it, the harbour raised the same swell as the open sound, and the arm built to flatten that harbour flattened nothing. [`landscape/shelter.ts`](src/scene/landscape/shelter.ts) is the whole of it and [`config-shelter.ts`](src/scene/config-shelter.ts) is its two knobs.

### shelter is a function of bearing, and a map cannot hold a function

sixteen rays out of every texel of a depth grid, out to `shelter.reach`, and how far each one gets before it strikes land. that is a *function of bearing* per texel — sheltered from the north-west, open to the south — and no map holds one.

but the function is smooth, because it is an integral over an arc, so its **mean and its first harmonic carry nearly all of it**: three numbers, `r` and `gb` of a 128² map, and the shader turns them back into the shelter for whatever bearing the wind is on with one dot product — `clamp(shelter.r + dot(shelter.gb * 2.0 - 1.0, upwind), 0.0, 1.0)` — and no trigonometry at all. the wind can veer through a whole gale without a byte being rebaked, which is the whole reason this is storable. the clamp is load-bearing rather than tidy: a first-harmonic fit of a function that is 1 over a quarter of the compass and 0 over the rest overshoots at both ends, and the overshoot would otherwise put a *negative* shelter — water whiter than the open sound — on the weather side of a long island.

### the falloff is the root of the distance, and that is what makes a mole worth drawing

fetch-limited wave height goes as about the square root of the distance the wind has run over the water, which is the JONSWAP fit and every engineering table built on it. so the *deficit* — what the sea has not got up yet, which is what shelter is — falls off as the root too.

linear in distance, a nine-hundred-metre reach puts a shelter of 0.97 immediately behind a breakwater and 0.89 a hundred metres out, which is a smear across the whole sound. on the root it is a half at a quarter of the reach, which is a harbour with an open sound outside it. the survey says so: **0.86 behind the home island's mole and 0.18 in the middle of the sound**, at the authored wind.

### the two seas answer to different distances, and the shorter one is the swell's

the first build had this the other way round, and the fourth channel is where the argument is.

a **wind sea** has to be *built*. water that has just come out from under a hill is flat, and the wind has to work on it over distance to get it up again — most of a kilometre before it is properly breaking. so the shadow a headland throws on the *white* is long, and it lies squarely downwind, because only the land the wind actually crossed is of any account. that is the mean and the harmonic, at `shelter.reach` of 900 m.

a **swell** is already made, somewhere else, days ago, and arrives as a long wave that bends round what it meets. nothing has to rebuild it: its own shadow fills in from the sides over a few hundred metres, and it fills in from every bearing at once. so the alpha carries the same search at `shelter.swellReach` of 320 m, as a **mean with no direction in it**. built the other way round — 420 m for the white and 1_150 m for the swell — every corner of the world came back a tenth sheltered and the swell quietly lost a tenth of its height everywhere, which is a tint rather than a lee.

### what reads it

the **whitecaps**, through `scapeShelterLee` against `-uSwell`, in place of the baked-bearing hack `water-caps.ts` had. `water.whitecapLee` is the same knob at the same 0.85; what it multiplies has changed from a fact about this fragment's bank into a fact about what is nine hundred metres upwind.

the **swell itself**, through `scapeShelterCalm` on the shoal gain — in the vertex stage, where the displacement is, and in both fragment programs, where the faces that displacement is shaded by are differenced. a sea that lay down only in the fragment would be a plane standing up in the silhouette and flat in its colour. `water.swellLee` at 0.45 is what a fully sheltered sea keeps, and it is held well above zero on purpose: a harbour on a day with a sea running outside is never glass.

### what it costs

**one 128² RGBA map — 64 KB — and one dependent fragment read, which takes the full lake from seven to eight and the cheap one from three to four.** the first tap any system has added to the cheap program since the whitecaps, and the argument for it is the size of the thing read: 64 KB is resident in texture cache after the first few fragments of a tile, where the bathymetry mask at 384² to 1_536² is streamed. a tap is not a tap is not a tap. the vertex stage pays a second fetch of the same map beside the bathymetry fetch it already makes, on a plane of at most 128 segments a side.

the **bake is 36 ms** — 16 rays × 128² texels, walked one texel at a time out to the shorter reach and two past it — against the ~11 s the composite survey already costs. no draw call, no triangle, no new varying, and nothing a tier gate takes away: `quality.shelterMask` moves the resolution between 96 and 160 and every tier draws the system.

`water.ts` went past the enforced 666-line ceiling on this, so the boat wake's chunk moved out whole and unchanged into [`water-wake.ts`](src/scene/landscape/water-wake.ts) — the split the house rules ask for, at the seam `water-caps.ts`, `water-floor.ts`, `water-gleam.ts` and `roost.ts` already mark out.

### `--poses lee`, the twenty-eighth set, and why the tour cannot see any of it

**the tour reports `same` at all six poses, and so does this set.** that is not the system failing to draw; it is the whole-frame metric failing to read water at this grade, which this repository has now written down twice — the swell run said the sea's shape is invisible to it, and here is the calibration that settles it:

at the 110 m harbour frame, **turning the entire surf system off** — `water.surf=0`, a system nobody would call invisible — moves 3.19 % of the frame's pixels by two levels of 255 and 0.92 % by ten. **switching this map off** at the same frame, `shelter.reach=0` against the authored 900, moves **11.45 % by two levels and 1.96 % by ten**. the change is three times the surf's and `scape:diff` calls both of them `same`. amplified twelve times, the difference image is black over every acre of land and bright in lobes behind the island, behind the skerries and inside the harbour — which is exactly where a lee is and nowhere else.

so the set is a **switch rather than a wider net**, read in pairs. `lee-none` is the identical frame with both reaches at zero: the sea this scape had. `lee-veer` turns the *wind* rather than the camera, because the stored field is a function of bearing and a build that kept only the mean would come back identical to `lee`. `lee-blow` is the whitecaps' half, which no other frame can show — `STILL` zeroes the wind by definition.

## the thing that made the ruts

the cart track has had a pair of worn wheel lines down the middle of it for a long time, and until now nothing in the scape had ever driven down one. there is a **hand cart on the road of every island**: two wheels at the gauge the ruts were cut at, a bed of sawn boards with a load of cut peat in it, a pair of shafts, and somebody leaning into them — out of the yard at first light, down to the shore, and home again as many times over as the day will take. [`props/carter.ts`](src/scene/props/carter.ts) is the geometry, [`landscape/carter.ts`](src/scene/landscape/carter.ts) is the round and the day, [`landscape/carters.ts`](src/scene/landscape/carters.ts) is the one instanced draw they all share, and the three knobs are [`config-carter.ts`](src/scene/config-carter.ts).

it is the first **person** in the archipelago. everything built here until now was a structure, an animal or a boat.

### the cart integrates nothing, and that is why it can be photographed

the ferries carry a departure clock, the mill carries a spin, the gulls carry a sweep and a wingbeat — better than a dozen systems in this scape own a rate, and every one of them has a line in `STILL` because a thing that is somewhere else in the next frame cannot be diffed. the cart has no line in `STILL` and needs none. **where it is on the road is a pure function of `daylight.time` and `season.time`**, the way the tide's level and the halo's ring already are: stopping the day stops the cart where the day left it, and naming an hour puts it back in exactly the same place.

the cost of that choice is that a pace cannot be metres per second. the day runs at `daylight.speed`, so a pace in seconds would mean that scrubbing the sky slider faster got the cart further down the road before dark. `carter.reach` is therefore **metres per turn of the day clock** — the only unit in which the journey is the same journey at every speed the overlay can set, the clock's own zero included.

### the working day is the sun's, not a pair of numbers

the window is `dayLength(year, latitude, axialTilt)` — the solver the arc has used since the year learned what week it was — capped at `carter.day`. both halves of that are load-bearing and neither is authored:

- **at midwinter `dayLength` returns exactly 0.** not nearly zero: at 68° the expression runs out of range and the window shuts. so there is a cart on the road for most of the year and **no cart anywhere in the scape in december**, and nobody had to write a december case.
- **at midsummer it returns exactly 1**, which is the other end of the same range and the reason for the cap. without it the cart would be working the road at what is nominally midnight, which is astronomically true at this latitude and reads as a bug.

between those two the fall-out is a season per island, and it is the road's own length that decides it. the round is walked when the day is at least as long as the round takes, so the meadow island's 31 m round is worked **87 % of the year**, the home island's 97.7 m **71 %** and the fell island's 191.6 m **40 %** — the long roads shut first, which is the right order, because they are the ones a short day cannot do.

### a day is loads, not a journey

the first cut sent the cart out once, and on four of the six islands that left it standing at the shore for most of the daylight — the walk took a third of the window and the rest was dwell. so the window is divided into as many whole out-and-backs as fit, and **what is left over inside each one is the loading**. the meadow island's 31 m round is six loads, the home island's 97.7 m is two, and the fell island's 191.6 m is one with no standing about in it at all. the refusal lives in the same expression: fewer than one whole load means the cart would not be home before dark, and a cart that would not be home before dark does not set off.

### the road stops at the top of the beach

the layout draws the track out to `landRadius`, which is the radius the ground is *reliably* dry inside — and the coast is warped, so on a bearing where the island is thin that last stretch of road is already in the sea. walking it to the end of the line put a cart in **seven metres of water** on the shield island. the round therefore stops at the last station standing 0.45 m clear of mean water, which is the top of the beach rather than the end of the drawing, and `carter.test.ts` states that as a fact about every station of every round.

### what it found, and did not fix

the cart is the first thing in the scape that has to *follow* the cart track, and following it turned up something that has been there since the track was first drawn. `buildTrack` lays down four control points — the shore, two swayed points at a third and two thirds of the way out from the yard, and the yard — and it pushes the two middle ones **in the wrong order**: `0.34` is measured from the yard and goes in ahead of `0.66`, so the middle of the road is behind its own far end. the spline joins them up in the order given. the home island's 27 m road is drawn as a **49 m Z with two one-metre hairpins in it**, and every island has one.

the ruts, the footpath network, the snow fence and the harbour's own searches have all been reading that fold for as long as it has existed. nothing could drive the road, so nothing noticed.

it is a one-token fix — `[ 0.34, 0.66 ]` becomes `[ 0.66, 0.34 ]`, and the road comes out as a clean S — and **it is deliberately not in this run**, because it is not a small change. with the fold taken out, the home island's track drops from 48.8 m to 32.3 m, both of the archipelago's **snow fences are refused** (`snowFence.bite` was calibrated against a road that crossed the wind at every bearing because it doubled back), the fell island **loses its watermill**, and `pier.test.ts` changes which islands build a trestle. that is a retune pass with a headline of its own, not a line smuggled into a run about a cart. the cart drives the road as drawn, hairpins and all, which is correct: it is in its own ruts.

### what it costs

**one draw call and at most six matrices a frame.** the cart and the person are one merged geometry rather than two — a figure between the shafts is never anywhere else, so modelling them apart would buy an articulation no camera here can resolve and cost a second instanced draw and a second matrix to keep in step with the first. a cart that is not out is written at zero scale rather than dropped from the count, so the instance order stays the round order.

a frame that moved neither clock writes no matrix and uploads no buffer, which is what lets a capture be taken twice the same way.

`quality.carterRounds` is the tier gate and it counts **rounds rather than objects**, because the cost is a matrix and not a triangle: mobile works three of the six roads, desktop and up all six, and the minimal tier builds no mesh at all. the absence is graceful by construction — a track with nobody on it is what this scape looked like until now.

### `--poses cart`, the twenty-ninth set

the subject is 3.46 m long and 1.71 m tall against a tour whose closest pose frames ten metres of yard facing the other way, so like the smokehouse and the chapel before it this is a thing that is either photographed on purpose or not photographed. `cart` is the road at a view size of 25 at the config's own hour; `cart-near` is the prop at 18, and it names an hour; `cart-dawn` and `cart-dusk` are the two ends of the working day on the same six metres of track, outbound at one and homeward at the other; and `cart-winter` is `cart` again in midwinter, the frame that has to be **empty** — the one claim in the set about the absence of geometry, and therefore the one that would silently stop being true.

**three of those five frames had to be re-aimed before they showed anything**, and all three failures are the same failure: at a fixed dimetric azimuth, *where the camera is* decides whether a 3.46 m object exists in the picture.

- **`zoom` is `camera.viewSize`, and the tilt is derived from it**, so a pulled-back frame sees far more ground than its own extent suggests. at 60 the whole 196 m island is in shot and the cart is four pixels of it. the road frames are 25 and the close ones 20.
- **the road runs nearly square away from the eye**, so a cart going *away* projects its carter up the screen onto its own load — the first `cart-near` read as somebody standing on a wheelbarrow, and no shaft length fixes that. it names `time: 0.46`, the homeward leg on the straight above the yard, which is the bearing that puts the person in front of the cart.
- **the cart is at the farmyard door at the boundary phases**, and the farmhouse stands between that spot and this camera. the first `cart-dawn` and `cart-dusk` came back with the road empty whether the arithmetic was right or wrong. they moved a few metres out onto open track at 0.21 and 0.79, and the exact-boundary claim went where it can actually be checked — two assertions in `carter.test.ts`.

`scape-poses.ts` was a handful of lines under the 666-line ceiling again, so the set ships in [`scape-poses-cart.ts`](scripts/scape-poses-cart.ts) on the seam the coast, the ice, the sky, the tide and the snow already marked out.

## the land the islands are the fringe of

every landform in this scape until now stood inside the archipelago plane, and the plane always ended in open water on every bearing. six islands, a sea four times the world wide to hide the edge of it, and behind them nothing. pull the camera out at any hour and the picture was an island group floating in the middle of an ocean — which is not what an island group is. an archipelago is the *fringe* of somewhere, and this one had no somewhere.

there is a coast out there now. [`landscape/farshore.ts`](src/scene/landscape/farshore.ts) solves it, [`landscape/skyline.ts`](src/scene/landscape/skyline.ts) sweeps it into one mesh, and the nine knobs are [`config-farshore.ts`](src/scene/config-farshore.ts).

### it is a ring in the world, not a flat on the camera

the cheap build is a painted backdrop hung off the view. it is wrong here twice over: the camera is orthographic *and* the reader turns it, so a flat hung at a bearing is a flat the moment the view swings off it, and a flat hung at the view is land that slides when you zoom. the coast is a ring in world space, built once, standing still, and the camera is free to do whatever it likes with it. `farShore.reach` is a multiple of `archipelago.worldSize` for the same reason the stand-off exists — a world that grows takes the coast out with it rather than growing a sea with a mountain range in the middle of it.

### three fields on one ring, and why they are not `valueNoise`

an angle wraps, and a field that does not wrap with it leaves a seam at due east — on a ring of mountains, a cliff with nothing on the other side of it.

the first draft read the scape's own `valueNoise` round a circle in noise space, on the reasoning that a closed path through a continuous field is continuous. it is, and it is useless here. a circle whose *circumference* is the wanted number of features has a *radius* of that number over two pi, so seven summits is a circle 1.1 lattice units across: every sample on it lands in the same two cells, the bilinear interpolation makes one smooth bump of them, and the coast came out as a single headland of 281° with one sound in it. the arc-length argument was right and the resolution was not.

so the fields are a one-dimensional value noise over a whole number of control points, wrapped with a modulo — exactly periodic by construction rather than by geometry, with the feature count chosen directly instead of inferred from a radius. eleven lines, and the ring closes to the last bit.

three readings of it, and the third is the one worth noting: the **standing distance** is read off the *same* field as the skyline, so the high ground is the headland and the low ground is the back of the bay. a separate noise would have put summits in the bays as often as not.

### the archipelago decides where it is allowed to stand

`reach` is a radius and the archipelago is a scatter of square patches, so a single distance either clears everything — and is then too far out to photograph — or runs a mountain range through the two southern islands, whose patch corners reach 882 m from the middle against a frame that sees about 900 m past the focus.

so the radius is a floor rather than an answer. `patchReach` is the support function of the patches in a direction — for a square of half-size `h` at `o`, the furthest projection on a unit `d` is `o·d + h·(|dx| + |dz|)` — and the coast stands at the further of that plus `farShore.standOff` and the configured reach. the bearings the big islands occupy get a *wider sound* rather than a mountain in them. that is also the whole guarantee that this thing never intrudes: it is not checked afterwards, it is where the coast is defined to be. `scape:map` prints the clearance it achieved, and `farshore.test.ts` states it as a fact about the data.

### a coast, not a reef

the first build swept a prism — toe, crest, toe — and a prism is an island. the capture said so at once: a dark ribbon curled round the archipelago with open sea on both sides of it. what makes a far shore a far shore is not its height, it is that **the sea ends**, and a sea that closes again 160 m later has not ended.

the cross-section has four parts: a toe under the water, the coastal ridge, a vale behind it, and an outer rim past the corner of the widest frame the camera has. `farShore.hinterland` is how far that is, and it is the one number in the section sized against `camera.maxViewSize` rather than against the world — what it has to cover is the picture. it costs nothing: one more ring of vertices, two more triangles a bearing, and a quad that leaves an orthographic frustum is clipped rather than shaded.

### a range, not a cutout

four rings a bearing — toe, ridge, vale, rim — is a smooth collar. from the opening frame it read as a cardboard cutout laid round the archipelago, with a clean outline where it met the sea. it had no spur, no gully and no summit, and its coastline was drawn with a compass. the sweep is now fifteen rings, packed toward the toe because the first fifth of the face is where the coastline is decided. `sectionAt` in [`skyline.ts`](src/scene/landscape/skyline.ts) is the single definition of the surface:

- **relief that only carves.** two broad world-space ridged octaves (170 m and 75 m) make the massif. the drainage is ridged noise *along the bearing*, 110 gullies round the horizon, wandered sideways by a world-space warp. it is periodic by construction, so the ring still closes. gullies run downslope, so the pattern is fine across the face and long down it. that needs fine bearings rather than fine rings, and the drainage fades out behind the ridge, where a straight kilometre-long gully would read as a spoke. spurs stand at the surveyed crest and gullies are cut down from it, so nothing stands over `shore.summit`.
- **a waterline that wanders.** world-space bays drop the foot of the face under the sea in patches, so the coast is wherever the ground happens to cross the water.
- **sounds with arms.** a bearing has one share of land from toe to rim, so every way out to sea used to be cut along a bearing: a kilometre of shore as straight as a ruler. `inletAt` takes land away in world space, up to 17° in from open water, so the side of a sound is headlands and arms. it only carves, and leaves the seaward foot alone, because the sea's strip (`coastline.ts`) holds the waterline there. water seen behind that waterline is an inlet, and its bed deepens going in.
- **colour from the ground, after the normals.** the littoral at the water (`littoral`: weed and wet rock under the low-water mark, a pale splash zone the waves scour bare up to `SPLASH_ZONE` — a dark band there, smeared over a 19 m face ring, was an ink line round the coast in every wide frame), forest stands and heath clearings from world-space noise, bare rock wherever the slope is too steep to hold soil, scree above a treeline that climbs with the stand, and the radial haze as before.
- **the toe is not a knob.** `farShore.sink` is retired. the toe stands a metre under the bottom of a spring tide, read off `tide.range`.
- **the lights stand on it.** `shore-lights.ts` climbs `sectionAt` from the toe instead of keeping its own copy of a straight-line face, so a lamp is on the carved hillside, less its seaward standoff.

bearings are one a degree on mobile and up to four a degree on the tiers with fine terrain (`skylineSubdivision(quality.terrainSegments)`): the far coast is terrain, and it gets the terrain's density.

### the sounds cost a few triangles rather than a branch

where the sea runs out there is no land, and the obvious build breaks the strip and starts a new one. instead the taper both **sinks and shrinks** the cross-section: every radial offset is scaled by the land amount and every height is pulled down toward the seabed, so an open bearing collapses to a single point on the crest line, on the bottom. the strip stays one unbroken ring, the index buffer stays a loop with no special case at either end of a headland, and the sea runs out through the gap to the edge of the picture because there is nothing standing in it.

both halves of that were learned from captures:

- **sinking to the toe was not deep enough.** three metres under mean water is inside the lake's own depth tint, and every sound drew as a pale bar straight across itself — a shoal nothing had surveyed, in the one place the coast has to be open. the collapse goes to the seabed.
- **sinking without shrinking left ramps.** a half-tapered cross-section still reached its full 190 m inward, so each sound had a drowned ramp either side of it pointing in at the islands: three dark spikes in the noon frame. scaling the radii by the same taper closes a headland to a point instead.

### it is made of the material everything else is made of

the shared `ground` material, which is why this is as cheap as it is: no program of its own, no uniform of its own, no texture. it picks up the scape's linear fog, the snow line, the wet pass and the cloud shadow for nothing, because every one of those is already in the material every other static surface draws with. `atmosphere.fogDensity` (through `airHaze`, which the panel's *air* row turns with the mist) is therefore the far coast's only live knob, and a second haze beside it would have been two answers to one question.

the one thing baked rather than inherited is **aerial perspective across the range's own depth**. the scape's fog is linear in *view depth*, and the camera at the zoom that can see any of this looks down at fifty degrees — so the outer rim, a kilometre further across the water than the ridge, is barely further from the camera and the fog treats the two the same. distance through the air is radial here, not axial, so the rings are lerped toward the horizon colour by their radius. it is an albedo rather than a light, so a hazier rim is still a dark rim at night.

### what it costs

**one draw call, on every tier: 10k triangles on mobile, 30–40k where the terrain is fine.** no texture, no uniform, no work in `update` — the land does not move, so it has no speed, and nothing of it goes in `STILL`. it casts no shadow and receives none: the sun's shadow camera is fitted to the ground the view can see, and a two-kilometre ring of mountains in the caster list would open that fit up and spend the islands' shadow resolution on a thing the air has half dissolved.

there is no `AtmosphereQuality` number for it, for the reason there is none for the ice cap: a system that costs a phone exactly what it costs a workstation does not need a budget, and a tier knob that reads the same on all five tiers is a knob lying about having a choice in it.

### what the tour saw

`default`, `noon`, `night` and `winter` all moved — 3.3%, 3.8%, 25.8% and 9.8% — and `near` and `far` came back `same` to the pixel. that is the right answer rather than a shortfall: those two are the 10 m and 540 m view sizes, and the nearest the coast ever stands is 808 m. a run that wants to see this coast has to be looking at the whole world, and the four poses that are are the four that moved. `structural:` reported `no structural change`, which is the other half of it — nothing in the height field, the waterways or the fleet knows this exists.

## the crossing the ways needed

for thirty runs this scape had a bridge. it was a prop: six metres long, two
point six wide, the same object on every island, dropped at whichever point of
the cart track had the highest claim on the beck — or, failing that, at the
lowest dip the road took below the waterline. it never measured the gap it
spanned. it was not told how wide the water was, how deep the cut was, or
whether its two ends were on ground at the same height. and it only ever
watched the **road**: the twenty footpaths the network wears across each island
could walk straight through running water and nothing in the scape noticed.

this run replaces it with a crossing that is **measured**.

### a crossing is a way with water in it

the subject is not the beck. it is any place a way the farm wears goes into
water it cannot step over, and on these islands that is two different waters:

- **the beck** — running water in a cut channel, with a centreline to square a
  deck across and a course position to ask questions about.
- **the tide** — the sea itself, standing in a hollow the road to the landing
  has to get through. no channel, no course, and the level to clear is the
  waterline rather than a sheet lying on a bed.

everything after the finding is the same for both, which is why they are one
structure and not two: square the deck across whatever is running under it,
walk out to the first ground on each hand that stands a freeboard clear of the
water, and build between them.

### the peak of the claim, not the edge of it

the first cut of this looked for the step where a way's tread crossed from
outside the channel's claim to inside it. that is the wrong point, and it is
wrong by a lot. `Creek.clearanceAt` reports the edge of the channel's *claim* —
the cut plus four or five metres of dry bank either side, which is the corridor
the placement searches keep out of. on the fell island the cart road runs down
the side of its beck for twenty metres before it crosses, so the first step
inside the corridor was nowhere near the water, and the span measured from
there came back as ten metres of estuary on a stream you could jump.

so the crossing is the **peak** of `claimAt` along each contiguous stretch a way
spends inside the channel. the claim is 1 on the centreline by construction, so
the peak is in the water every time — and a way that crosses twice gives two
peaks, because the stretch between them drops back out. it is the same
instrument the old prop placement used, and that part of it was right.

the threshold is what separates the two things a way can do near water: a tread
that walks the bank for thirty metres and a tread that steps over the stream
both spend time inside the claim, and only one of them needs a deck. **a
crossing peaks; a towpath does not.**

### the four refusals, and why each one is reported

the useful half of this survey is the crossings that got **no** deck, and a
blank cannot say which of four quite different things happened:

- **`tidal`** — the channel down there is an inlet, salt twice a day and twenty
  metres across. a farm keeps a boat for that. this is the survey working.
- **`dry`** — the beck's cut ramps in over the first fifth of its course, so a
  way that meets the channel up near the spring is crossing a damp crease
  rather than a stream. the test is on the **cut** rather than on the span, and
  it has to be: measuring a gap across a crease finds a bank on the uphill hand
  and nothing at all on the downhill one, and comes back reading like an
  estuary. a reading about the *course*, not about the crossing.
- **`wide`** — past twelve metres a crossing is a causeway or a boat. this one
  is a finding about the terrain. it is also how an open beach refuses itself
  without anybody writing a rule about beaches: the seaward hand never finds
  firm ground.
- **`uneven`** — a plank bridge is a **level** deck, and a level deck between
  banks at two different heights has one end standing in the air on an abutment
  nobody could have built. without this the fell island put a three-metre
  footbridge across a sea gut with one end nearly four metres over the other.
- **`budget`** — `crossing.most` biting. a refusal about the farm rather than
  about the ground, which is why it is counted separately: a `budget` that
  climbs across runs is the network growing legs over one stream, and a `wide`
  that climbs is a beck that grew.

### two waters in one place is one place, and the beck wins it

a drowned channel mouth is found **twice** — once as a stream and once as a
hollow the sea is in — and on the meadow island the two sites are a metre and a
half apart. the first version of this built both, which is two nine-metre decks
side by side over one piece of water. so the grouping is on position alone and
the beck takes the pair, because a channel has a line to be squared across
where a hollow has only the road's.

the same grouping settles the other collision: a cluster the road goes through
is a **cart** crossing however many treads also use it, never the other way
round. one deck gets built at a place and it has to carry the heaviest thing
that goes over it — a plank bridge beside a ford the cart still drives through
is two structures where a farm would have built one. and where a group spans a
stretch of channel, the deck goes to the member whose **cut is deepest**: two
ways can meet the beck a stride apart with one of them up where the cut has
barely opened, and siting the shared bridge on whichever was found first
refused the pair over a crease with a perfectly good gorge beside it.

### the water is the higher of the stream and the sea

the mouth of a beck is dredged *below* the waterline — that is what makes it an
inlet rather than a stream running onto a beach. a freeboard measured from the
bed plus the sheet's own depth therefore puts the water a metre under the tide
that is actually standing in the channel, and the deck with it. the sheet a
crossing has to clear is `max(bed + beck.depth, waterLevel)`, and it is stated
that way in the survey, again in the dressing against the ground the tier
actually tessellated, and once more in `crossing.test.ts` as a fact about every
deck in the archipelago.

### a span longer than a beam grows legs

a sawn stringer carries about four and a half metres and then it carries a
pier. `crossing.bay` divides the run into a whole number of bays and drives a
trestle at each joint — two piles cut to the bed under them and a cap laid
across, which is exactly what the pier's bents are. it is what lets the span
limit be twelve metres rather than seven without the beams under the deck being
a lie, and it is the difference between a nine-metre crossing that reads as a
bridge and one that reads as a plank levitating over an estuary.

### what it found

six decks on five of the six islands, from four and a half metres to eleven:

```
ridge   foot/tide  4.3 m over 2.4 m wet, 1.59 m clear
meadow  cart/beck  9.2 m over 6.4 m wet, 0.99 m clear, 3 ways over it
sound   foot/tide 10.7 m over 8.5 m wet, 3.44 m clear
fell    cart/beck  6.8 m over 4.6 m wet, 1.63 m clear
fell    foot/tide  7.8 m over 5.5 m wet, 2.47 m clear
shield  foot/tide  4.5 m over 2.6 m wet, 1.03 m clear
```

and the **home island gets none**, which is the finding rather than a gap. its
beck comes off the high ground in the north-east corner, and nothing the farm
walks to is on the far bank of it: twenty routes, and not one of them meets the
water. the survey reports that as `bridges NONE  <- no worn way on this island
goes into water` rather than as a blank, which is the difference between an
island that fords its beck and an island whose paths never see it.

the old prop found three crossings. this finds six, on different islands, and
says why the rest were left.

### what it costs

**no draw call on any tier.** every deck merges into the steading's single hero
geometry beside the piers, the dykes and the lades. six bridges is about 180
boxes and 40 rocks across the whole archipelago, built once at generation and
never touched in `update` — a bridge integrates no rate of its own, so there is
nothing of it in `STILL`.

the board density is `quality.pierBoards`, read by a second deck rather than
given a budget of its own: a bridge and a pier are both a course of sawn boards
over stringers, and a second number for the same timber is a second number to
keep in step with the first. the cheapest tier gets a bridge planked in
half-metre boards rather than no bridge at all, which is the graceful absence
the brief asks for.

`crossing.deck` is the switch and the only one: at 0 nothing is built, and the
survey still settles and reports every crossing — a scape with wet feet rather
than a scape with a blank in its instruments.

### `--poses crossing`, the thirtieth set

the tour cannot see any of this, and that is not a failure of the tour. the
home island has no crossing, every deck is between a hundred and six hundred
metres out, and the longest is twelve metres of timber — a third of a pixel at
the tour's widest frame. so the set is five frames on three islands: the meadow
island's cart deck at eighteen metres and again at fifty, where the track
arrives at one end of it and leaves at the other; the sound island's gut; the
shield island's four and a half metres; and `crossing-low`, which drops to a
near-horizontal angle at the ebb, because the whole argument for a freeboard is
invisible from above.

`scape-poses.ts` is a handful of lines under the 666-line ceiling again, so the
set ships in [`scape-poses-crossing.ts`](scripts/scape-poses-crossing.ts) on the
seam the coast, the ice, the sky, the tide, the snow and the cart already marked
out.

## the lights of the places on the far coast

the run that built the mainland left a note for the next one: nothing out there is lit, and a scattering of shore lights across a sound would be the cheapest thing in the scape and the one that would most make it a place. this is that. there are **43 windows in 14 places** along the far coast now, strung over 298° of it and standing 1.2 to 10.6 m over the water, coming up on the same dusk the farmhouse lamps do and banking down when the households turn in. [`landscape/shore-lights.ts`](src/scene/landscape/shore-lights.ts) sites them, [`shore-lights.ts`](src/scene/shore-lights.ts) draws them, and the seven knobs are [`config-shorelights.ts`](src/scene/config-shorelights.ts).

### a search with no ground under it

every other search in this survey probes a height field. the mill wants a head, the chapel a knoll, the smokehouse a bank dry enough to keep a fire on, and all three walk a grid of samples and measure what they find. the far coast is not in a height field at all — it is a ring of 360 samples, a bearing and a distance and a crest and a taper, swept into a cross-section by `skyline.ts`. so this search asks the only three questions the ring can answer, and they turn out to be the three that matter:

- **how low is it.** a coastal settlement is in the gap between two headlands, not on the summit. `shelter` is 1 at the lowest standing bearing and 0 at the summit, and on a range with a hundred metres of relief in it that is most of the answer.
- **how near is the way out.** a place on this coast is a place with boats. `shoreLights.harbour` weighs an exponential falloff over 26° of arc to the nearest sound against the shelter term, and it is what moved the villages off the cols of the range and down to the mouths: **five of the fourteen sit two degrees from open water**.
- **is there a hill to stand on at all.** this one was not in the first draft and `scape:map` found it on the first run. the shelter term is largest exactly where the crest is *smallest*, so an unconstrained search puts every village on the last sliver of land before a sound — nine places standing between 0.63 m and 3.67 m over the water, which is a string of lights along the waterline rather than nine places. the score is multiplied by how much of the village's own climb the crest can carry, so **a bearing that cannot hold the roofline is not a place**, however sheltered it is. the fourteen now stand on crests of 27 to 87 m.

nothing else. no prominence term and no view term, because the far coast is looked *at* rather than from, and a term no instrument in this repository can check is a term that can be wrong for a year.

### the places are taken greedily, and the spread is why

both score terms are smooth around a col, so the nine highest-scoring samples on an unconstrained ring are nine neighbours of one another — one village drawn nine times, and eight bearings of coast left dark. the sites are taken best-first with `shoreLights.spread` degrees of horizon kept clear around each, which is the same greedy-with-a-floor the roost's gates and the footpath junctions already use. a coast that cannot seat what it was asked for reports the **shortfall** rather than going quiet: at `spread` 90 only two of the fourteen fit, and the line says so.

### a light is placed on the face, not on the bearing

the thing that could silently go wrong here is a light that is *near* the coast rather than on it. the seaward face is a slope between a toe three metres under the water and a crest a hundred metres over it, and the two are at **different radii** — so a light at the right height and the wrong radius floats off the coast, and from the default pose that is indistinguishable from a light on it.

so the placement climbs the same cross-section `skyline.ts` sweeps (`sectionAt`) from the toe, and stands the lamp where the carved ground first reaches its height. `shore-lights.test.ts` states the result as three facts about every light rather than as a comment — over the water, under the crest of its own bearing, and between the toe radius and the ridge radius.

one of those tests paid for itself immediately. the ceiling a light may climb to was taken from the crest at the **middle** of its place, and a cluster scatters up to 30% of the spread either side of that: the crest falls away fast toward a sound, and the harbour term puts most of these places two degrees from one. ask for a taller village and the outer lights hung forty-five metres over ground that stood nine. the ceiling is read at the light's own bearing now.

### points, not quads

every other lit thing in this scape is geometry at a known orientation — a pane is in a wall, a lantern is in a tower — and is drawn as a quad facing the way the thing it is set into faces. nothing out here has a wall. a window a kilometre off subtends a fraction of a pixel; what is drawn is not the window, it is the **glare** of it, and glare faces the eye from every bearing the reader can put the camera at.

so it is one `Points` draw, camera-facing by construction, one vertex a light. the alternative — an `InstancedMesh` of quads oriented inward at the middle of the world — looks identical from the bearings that face them and turns edge-on from the ones that do not, and this camera turns all the way round. the fragment is a hard core inside a soft halo rather than a single falloff, because a lamp seen through a kilometre of sea air has both and one smoothstep gives a dot of paint.

### it answers to the clocks the farmstead already has

`shoreLightLevel` is `shoreLights.glow` times the same squared dusk the lighthouse and the window lamps come up on, times the very `householdWake` the four `windows.*` sliders drive. that reuse is the point rather than a convenience: two coasts in one frame disagreeing about when dusk was, or about when a household turns in, would be the more obvious of the two bugs. what it does *not* share is the occupancy roll and the guttering — at this range a lit window is one sample of additive light, and a flicker nobody can resolve is a buffer write a still scape should not be making.

so it **integrates nothing**. where the coast is in its evening is a pure function of `daylight.time`, the way the tide's level and the cart's round on the road already are, which means there is no rate to add to `STILL` and no capture needs a new switch to hold it.

### what it costs

**one draw call and 43 vertices, on every tier.** no texture, no geometry update, no per-frame buffer write — the lights do not move and their colours are written once at build. the whole per-frame cost is one comparison against zero and, on the frames the coast is lit, two uniform writes. it is skipped outright while the sun is up.

there is no `AtmosphereQuality` number for it, for the reason there is none for the far coast it stands on or for the ice cap: a system that costs a phone exactly what it costs a workstation does not need a budget, and a tier knob reading the same on all four tiers is a knob lying about having a choice in it. what the tier does change is one constant — `SHORE_BLOOM` is dropped to 1 where there is no bloom to cross.

### the new `scape:map` line

```text
lights 43 windows in 14 places  largest 6  over 298° of coast  standing 1.19..10.58m over the water
```

`refused` appends to it when the spread floor could not seat what it was asked for, and `over` appends the one finding a still cannot make: a count of lights standing above the crest of their own bearing, which is a lamp hanging in the sky and from a kilometre away at night looks exactly like a light on a hill.

### `--poses shore`, and why the tour cannot see any of it

every pose in `tour` opens on the middle of the world. the far coast stands 808 to 1203 m out from it, and the widest frame the camera has — `camera.maxViewSize` 1600 — reaches about 800 m to an edge and 1130 m to a corner. so at the one tour pose that is both wide and dark, the coast is two wedges in opposite corners of a frame that is otherwise ice.

**the first capture of this system ran at 3.4 px a light and `scape:diff` correctly reported `same` at all six poses.** that is the finding rather than a shortfall, and it bought two things: the size is 6 px now, read off that capture rather than reasoned from the physics of a distant window, and there is a pose set that moves the camera out to the coast. `shore` is an 1100 m view of the north-western quarter of the ring late on a winter evening; `shore-near` is 420 m, where a place is a cluster of separate windows climbing off the water rather than a mark on a silhouette; `shore-none` is the switch, the identical frame at `shoreLights.glow=0`, which comes back **byte-identical** to the coast this scape had; and `shore-noon` is the second control, the same camera at midday, which has to stay identical at any setting of the glow because the lamps are gated on `1 - day` squared.

the hour is 0.9 rather than the tour's 0.02 on purpose. `householdWake` banks every lamp in the scape down to `windows.banked` outside the household's day, so at four in the morning the whole coast burns at three tenths — the right picture of four in the morning, and the wrong one to argue a new system from.

a last reading, from the tour: `winter` moved more than `night` did. that is the sun arc working rather than a bug. midwinter at 68° has no daylight in it at all, so the lamps on that coast are lit at midday.

## the pattern the plough leaves

the farm has had fields since the layout had `plots` in it, but only as a colour. a plot is a levelled rectangle and the terrain painter lerps it toward `palette.tilled` — so from the pulled-out zoom the infield read as four brown rectangles, and from the close one it read as four brown rectangles seen from nearer. nothing in them said a plough had ever been through, and a field with no direction in it was the one piece of this farm that did not look worked.

the **rigs** are the direction. ridge-and-furrow is what a single-furrow plough leaves when it is turned always the same way down a strip: the soil walks inward year on year, the middle stands proud, the hollow between two rigs carries the water off. [`landscape/rigs.ts`](src/scene/landscape/rigs.ts) lays the strips and builds the geometry, [`config-rigs.ts`](src/scene/config-rigs.ts) is the five knobs, and [`landscape/terrain.ts`](src/scene/landscape/terrain.ts) is where it all merges.

### a ribbon, for the reason the cart ruts are one

the ruts' note already stated this case and the rigs are the second instance of it: the terrain's colours live on its vertices, and those sit 0.68 m apart on the home island at the finest tier and 2.3 m apart on mobile. a furrow is 2.1 m from its neighbour. painting that into the grid gives a stripe that is aliased on desktop and gone on a phone, and — the part the ruts did not need — painting it gives no *shape* at all.

shape is the whole claim here. what makes ridge-and-furrow legible from four hundred metres up is not that it is striped, it is that it is **corduroy**: a row of parallel crowns lit down one flank and shaded on the other. a painted stripe looks identical at dawn and at noon. a raised one does not, which is why `--poses rigs` photographs the same camera at both hours — that pair is the argument for building this out of geometry.

so each rig is a `createSurfaceRibbon` five vertices across, laid on the drawn surface, with the two outer vertices sitting in the furrow at the ground's own colour and the middle standing `rigs.crown` above it. the outer edges hide the seam exactly as the ruts' do, and a rig abuts its neighbour's furrow rather than ending in mid-air. everything merges into the terrain's one draw, so the whole field pattern costs **no draw call**.

### the height function is only told an x and a z

`createSurfaceRibbon` hands its `heightAt` a world point and nothing else — no cross-section index, no lateral offset. a crowned profile needs the offset.

a *straight* strip is what makes that recoverable. two dot products against the rig's own direction and normal give the distance along and the distance across for any point in the plane, so `rigProfile` is called with both and the ribbon never has to pass anything down. that is the one reason `Rig` carries a direction and a half-length rather than two endpoints.

and the strips genuinely are straight. a footpath wanders because the person walking it chose every step; a rig is the line a plough was *held* on for the length of a field, and the pattern only reads as worked ground because every strip in a plot is parallel to every other one. curved independently, the field turns into scrub.

### the strips run the long way

the one decision in the module that is not arithmetic. a team ploughing a rectangle turns at the end of every strip and turning is the expensive part of the day, so the strips go the long way round — always, in every field pattern anybody ever worked with an animal. run them across the short axis and the field is still striped and still wrong, in a way that is hard to name and easy to see.

the **headland** is the other half of that: `rigs.headland` metres of unploughed turning ground at each end of every rig, which is also what keeps a raised rig end from poking through a fence post. `rigs.margin` is its sideways twin, and smaller, because the sides only need the outermost furrow not to be the field boundary itself.

each rig also **tapers out of its headland** over the last 0.9 m rather than starting at full height on its first cross-section — without it, every rig in the field ends in a 0.17 m wall across flat turning ground.

### the cuts are authored, not stepped

a ribbon traced at `length / cuts` lands on `cuts` or `cuts + 1` cross-sections depending on which way the last floating-point division rounded, so two rigs a metre different in length come out with different vertex counts. stable, but impossible to state as a fact about the data — and `rigs.test.ts` states exactly that fact. so the path is authored as `cuts + 1` points and the `step` handed over is deliberately longer than any of them, which makes the section count exact.

### the year owns the crop, and this section owns none of it

the crop is painted one green — `palette.crop`, a substance of its own rather than a yellower `meadow`, for the reason `moss` and `pasture` have entries — and the year does the rest.

`props/material.ts` weighs its seasonal tint by **how far a fragment's albedo leans green**, which is the trick that separates a birch canopy from a spruce. a sown rig is green, so it goes straw in the turn, takes lying snow on its crown while the furrow beside it stays dark, and comes back in spring, without `config-rigs.ts` owning a single second of time. `rigs-turn` and `rigs-winter` are the two frames that would catch a future run authoring a harvest colour here: a `cropSummer` beside a `cropWinter` would be a second opinion about the year, and the two would disagree on the first retune.

only the crown leans. the furrow keeps whatever the terrain painter already decided, which is both what makes the ribbon's seam invisible and what makes a half-grown crop read as rows rather than as a lawn.

### there is no flag, and every number turns off its own thing

`rigs.spacing` is the switch, reached through the arithmetic: the strip count across a plot is its width divided by the spacing, so 0 is a farm that never ploughed. `rigs.crown` at 0 is a field ploughed flat — the crop still stands on it and the corduroy is gone. `rigs.crop` at 0 is fallow — the relief without anything growing, which is a real state for a third of any infield and the setting to use if the shape ever needs judging alone.

all five are **metres, except the one that is a share**: a rig is a plough's width rather than an island's, so `spacing`, `crown`, `headland` and `margin` stay metres on an archipelago of any size and do not follow `archipelago.worldSize`. the one world-sized thing in the system is the plot the strips are cut into, and the plots were already sized that way.

### what it costs

`AtmosphereQuality.rigCuts` is the tier gate, and it is a count rather than a spacing because on a straight strip length-wise resolution buys exactly one thing — the unevenness of the crown's backbone and the taper at its ends. a rig is not a route and has no corners to round.

| tier | cuts | vertices, whole archipelago |
| --- | --- | --- |
| minimal | 0 | 0 |
| mobile | 7 | 2 320 |
| desktop | 18 | 5 510 |
| ultra | 26 | 7 830 |

fifty-eight rigs across the six inhabited islands at the authored seed — fourteen of them on the home island, 668 m of furrow in all — five vertices to a cross-section, merged into the terrain's existing draw. **no draw call, no texture, no material, nothing per frame.** `minimal` is a graceful absence rather than a broken cheap version: the plots are still there, still read as worked ground, and simply have no corduroy on them.

### the new `scape:map` line

`plots 4   rigs 14, 168.3m   ridges 5` — the strips and the metres of furrow, beside the plot count they were cut from.

it earns the space because it is exactly what a still cannot judge. a plot that shrank past twice the rig spacing stops carrying rigs **silently**: the field is still brown, still the right size and simply no longer worked. the only place that shows is a count that went to zero while `plots` stayed at four, and `scape-map.test.ts` states the claim — every plot, on every inhabited island, carries at least one rig.

the line pushed `scape-map.ts` over the 666-line ceiling, so the chimney and window readouts moved into [`scape-map-steading.ts`](scripts/scape-map-steading.ts) on the seam `scape-map-sites.ts` already marked out.

### `--poses rigs`, the thirty-first set

six frames, and the set is the claim rather than any one of them. `rigs` is the four fields on the shoulder above the yard at 26 m, aimed at their centre of area. `rigs-near` is one field at 10 m, where a 0.17 m crown is a measurable number of pixels. `rigs-low` and `rigs-noon` are that identical camera an hour apart — the pair that says the corduroy is lit rather than painted. `rigs-turn` and `rigs-winter` are the year taking the crop.

the close frames are aimed at the plot at (10.9, 10.2) rather than the larger one at (11.8, -2.9), and the difference is occlusion rather than taste — the same trap the cart set fell into at the farmyard door. this camera's ground depth is its view size over the sine of its tilt, so at close range it looks along forty metres of hillside, and the chapel stands on that line a little nearer the eye than the lower field. the first cut of this set photographed a chapel at three poses out of six. the weather phase is pinned dry for the reason the swell set pins one: the default phase parks a snow shower over the one surface the set is about.

`scape-poses.ts` was a handful of lines under the ceiling again, so the set ships in [`scape-poses-rigs.ts`](scripts/scape-poses-rigs.ts) on the seam the coast, the cart, the crossing and the far shore already marked out.

### what the set saw

```text
pose         changed   maxblock  verdict
rigs          0.31%     8.9%  same
rigs-near     0.90%    20.0%  CHANGED
rigs-low      0.50%    18.0%  CHANGED
rigs-noon     1.02%    23.7%  CHANGED
rigs-turn     0.35%     9.9%  same
rigs-winter   0.19%     5.7%  same
```

two readings worth keeping. the wide frames carry the same four fields and come back `same`, because the corduroy is a few hundred pixels of a 400 000-pixel frame — `maxBlock` at 8.9% is what says it is there at all, which is the same reason the shore lights needed that column and not the `changed` one.

and **`rigs-noon` moved twice as far as `rigs-low`**, which is the opposite of what this set was written expecting. a low sun dims the whole field, so the absolute change is smaller even though the relief is doing more of the work in it. the pair still says what it was built to say — one geometry, two lights, two different frames — but the high sun is where the difference shows up hardest, not the low one, and the note is here rather than quietly dropped because the next run to touch the rigs will read the set's own comment first.

## the courses the fields turn in

the infield has had the plough's pattern on it since the rigs landed, and every field was doing the same thing with it. four plots on the home island, fifteen across the archipelago, each levelled, each painted toward `palette.tilled`, each carrying rigs crowned the same height with the same crop standing on them — which from the pulled-out zoom is one brown block with corduroy on it. the one thing it did not look like was a farm, because no farm in the north ever cropped the same ground two years running and lived.

a **rotation** is what it did instead, and it is the whole of this section. the infield is cut into as many courses as the land can stand, each field walks round them a year at a time, and at any one instant the fields are in *different* ones. so the home island's four plots are now a field of standing corn, a field down to grass, a second field of corn and a field of bare turned earth lying fallow — a patchwork rather than a block, at every zoom and on all six islands. the arithmetic is [`landscape/cropping.ts`](src/scene/landscape/cropping.ts), the five knobs are [`config-cropping.ts`](src/scene/config-cropping.ts), the course is dealt in [`landscape/layout.ts`](src/scene/landscape/layout.ts) and spent in [`landscape/terrain.ts`](src/scene/landscape/terrain.ts).

**three states, and not a number.** corn, ley, fallow. they are not three points on one scale — a fallow is bare earth at full relief, a ley is green ground over old relief, corn is bare earth with a crop standing on it — and any ordering of the three is a lie about one of the pairs. a `cropAmount` per plot would have been one number and would have given a ley that was bare soil with no grass on it.

**three courses, three grounds, and the first cut of this had two.** the fallow is the reference: this year's bare tilth, the colour every plot in the archipelago used to be. a resting field is not an unworked one — it was ploughed this spring like its neighbour — so what it loses is the crop and not the plough. the first version let the corn keep the fallow's soil and carry its whole difference on the crowns, which is where the rigs put the crop and is right about the agronomy: a cereal is thicker on the ridge, where the drainage is. it is wrong about the picture. the crowns are a 0.17 m band of a 2.1 m pitch, so pulled out to where the corduroy is sub-pixel a field of corn and a field of bare fallow were the same brown rectangle — the exact thing this section exists to stop, found by the instruments rather than argued around. so the ground of a cropped field leans the way its crowns lean, `cropping.cornSward` of the way, and the field reads as rows close up and as green from four hundred metres.

**the ley is the course that is barely soil at all.** grass takes the tilth back, so a ley is painted toward `palette.pasture` by `cropping.leyGrass`, and its rigs are however much of the last ploughing has not yet slumped — `cropping.leyCrown`, 0.45, a few years of soil creeping back down into its own furrow. it is deliberately *not* the full sward of the grazed pasture up the hill: a ley is a field resting, and 0.85 leaves the wash of brown in the green that says so. it is also the only course whose *shape* differs, which is why it is the one frame in the set that a per-pixel instrument has no trouble with.

**the resting years are spread through the corn rather than stacked after it, and the small islands are why.** written out as corn, corn, grass, fallow, a four-course rotation is a field that crops twice and then rests twice, which is not how any of them were run — the norfolk four-course alternates, cereal, fallow, cereal, ley, because the point of a rest year is to come *between* two crops rather than after both of them. that is the agronomy, and the picture agrees with it for a reason the agronomy does not mention: an island's fields are dealt consecutive courses off one cycle, and most of these islands site two or three plots rather than four. with the resting years together at the end, an island starting two thirds of the way round the cycle gets grass and fallow and **no standing crop anywhere on it**. three of the six did, and nothing about that is visible in a still of the home island, which is the one the tour photographs. spread them and any two consecutive courses contain a corn year — which `cropping.test.ts` states as a fact about the cycle and `scape-map.test.ts` states again about every island on the map.

**dealt round the cycle rather than rolled per field.** rolling a course per plot independently gives a farm that is all corn one seed and all fallow the next, because four draws from four states does that often enough to see. dealing guarantees what a rotation actually guarantees: over any `courses` consecutive fields, every course appears exactly once. the only thing the seed touches is `shift` — where the island's first field is standing in the cycle — and it is drawn from a dozen rather than from the cycle's own length so that a rotation of 2, 3, 4 or 6 years is not quietly biased toward its own start.

**the course lives on the plot.** `Plot.course`, set once when the field is sited and read by both the terrain painter and `rigs.ts`. two copies of the same arithmetic in two modules is one retune away from a green field with corn standing on it.

**three calls to the rig builder, and not one vertex more than the one call made.** the crown and the crop are properties of the *course* rather than of the strip, so `courseRigs` gathers an island's strips by what their field is doing and `laidPatches` builds each group with its own numbers. the alternative was teaching the geometry builder to look a plot up per vertex. the groups come back in a fixed course order rather than in siting order, so the geometry an island produces does not depend on which field happened to be sited first, and all of it merges into the terrain's one existing draw exactly as before.

**there is no season in here.** a course is what a field is doing this *year*; the year itself is `season.ts`, and it tints the corn on a corn plot exactly as it tints everything else green. a field does not change course while the clock runs, which is not a shortcut — `season.ts` is explicit that the year is a surface response and never a change of shape, and a field that ploughed itself at midwinter would be the first thing in the scape to break that.

**every number turns off its own thing and there is no flag.** `courses` 1 is a cycle one year long, every field in the same course as every other — the single-crop infield this section was written to break, reached through the arithmetic. `ley` and `fallow` at 0 is a farm that never rests its ground. `leyCrown` 0 is a ley flat enough to have stopped reading as a field; `leyGrass` 0 is a ley sown so lately the tilth still shows through it; `cornSward` 0 is the first cut of this section, with the crop on the ridges and nothing between them. `ley` and `fallow` together are *allowed* to exceed the cycle they are in — a person can type that — and they are clamped rather than validated, because this runs inside the layout of every island on the map and throwing there is not an answer.

**cost: nothing added, and a little given back.** no draw call, no texture, no material and nothing per frame — the strips merge into the terrain's one existing draw at build exactly as they did, and three calls to the rig builder produce the vertex count one call produced. the ground colour is one `Color` resolved per field at painter creation rather than a branch per vertex, which is also what keeps `paint` under the complexity ceiling the lint config sets. the one number that *moves* is the crop scatter, and it moves down: `dressing.crop` is the same budget and it now has half the island to land on, so fewer of its instances find a spot inside their attempt limit. `scape:shot` reports **69 draws and 3.13M triangles on both sides of the diff** — the same instanced mesh with fewer instances in it. `AtmosphereQuality.rigCuts` is still the only tier gate the field pattern has, and `minimal` — which has no rigs at all — shows the rotation anyway, in what stands on the fields.

**what grows on a field is the course, and that is where the visible work is.** the first two cuts of this section were paint — three grounds, and then three grounds with the corn's leaning further — and `scape:diff` reported `same` at every pose in two different pose sets. the readout was right and the reasoning was wrong: **a plot's ground is almost entirely hidden under what stands on it.** `dressing.ts` scattered a crop on any plot claiming a point by more than 0.35, so every field in the archipelago carried standing corn, and a fallow with a crop on it is a fallow nobody can see however the soil under it is painted. so the two scatters ask the course rather than the plot — `zones.onCourse`, beside `onPlot` rather than replacing it, because everything kept *off* a field wants the plot whatever it is doing and everything that *grows* on one wants the course. corn stands on a field under corn and nowhere else; the sward closes over a ley at full density and stays a one-in-four weed on the other two; a fallow carries neither and is bare ground with the plough's relief on it. that is the frame moving from `same` to `CHANGED` at 5.55%, and it is also simply the truth about a resting field.

**the paint still earns its place, and the instrument is why it looked as though it did not.** every ground colour in this scape is a muted northern one, so the browns and the greens sit within a few levels of each other in *luma* and differ in chroma — `palette.tilled` at (109, 90, 68) against the ley's sward at (116, 122, 64). `scape:diff` counts a pixel changed with pixelmatch, whose per-pixel distance weighs luma at 0.5 against 0.3 and 0.2 for the two chroma axes, so the colour-only cut of this section measured 0.06% at the default `--tolerance 0.1` and 1.10% at `0.03` on the identical frame. the colours are still carrying the field *edges* and the ground between the drills. **the reading to take for anything whose claim is a colour rather than a shape is `--tolerance 0.03`**, and a run that lands one should quote both rather than shout the palette.

**`scape:map` gains `courses corn 2 ley 1 fallow 1`** beside the rig count, and it is there for the same shape of reason: the rotation is dealt in the order the plots were *sited*, nothing about the siting knows the cycle exists, and a seed that happens to place one field is a seed whose whole infield is in one course. the counts come off the plots rather than off the rig groups, because a field too small to carry a strip is still a field in a course and the only place that would show is this line disagreeing with `plots` beside it. two claims are stated as facts about the data: every infield has a crop standing somewhere on it on every inhabited island, and the home island carries the whole rotation at once, a field to a course. a third is stated about the colours rather than the counts — the three courses are three different grounds, greenest first — because that is the one a still is held against.

**what the tour saw.** `--poses tour` moved exactly one of its six frames: `near`, the close look at the farm, at 11.38% changed and 79.7% in its worst block, with `default`, `far`, `noon`, `night` and `winter` all under a tenth of a percent and the structural line clean. the diff image is the argument on its own — every changed pixel in it is a crop tuft standing on the field that is lying fallow this year, and nothing else in the frame moved at all.

**`--poses rotation`, the thirty-second set**, in [`scape-poses-rotation.ts`](scripts/scape-poses-rotation.ts). a separate set rather than two more frames in the rig one, because the rig set is argued on a *single* field and this one is a difference between two of them: they cannot share a camera, and a set whose frames disagree about what they are of is a set nobody reads twice. three frames are the three courses at 12 m, one each, where what separates them is partly shape; three are the ley and the corn field together at 26 m, where the corduroy is sub-pixel and colour is the only thing left, taken dry and then through the turn and the snow. every frame in it pins the weather, and the rig set's wide half is what taught it to: the default phase parks a snow shower over the scape, and the infield at 26 m under falling snow is a picture of a shower rather than of a farm.

## what the harbour hangs out to dry

five of the six islands now carry a **hjell**: six bays of split timber standing in the open above the boat harbour, with the winter's catch hung over its rails from spring to early summer and nothing on it at all for the rest of the year. [`landscape/hjell.ts`](src/scene/landscape/hjell.ts) is the search and the seats, [`landscape/hjells.ts`](src/scene/landscape/hjells.ts) is the one draw the fish cost, [`props/hjell.ts`](src/scene/props/hjell.ts) is the timber and the fish, and the eleven knobs are [`config-hjell.ts`](src/scene/config-hjell.ts).

the harbour already had a net rack — a fixed frame with cloth on it, built at a surveyed spot and merged into the steading. this is the other thing a fishing farm builds beside the water, and the difference is not the shape. a net rack looks the same in february as in august. a hjell is a frame the *year* fills and empties, and that is the whole of why it is here: everything else at ground level on these islands is a thing that is simply there, and this is a thing that is there for a third of the year and bare poles for the rest of it.

### it is sited from the weather, not from the ground

every other building on these islands was placed by a fact about the shape of the land. the mill takes the exposed shoulder, the chapel the knoll the yard can see, the smokehouse the first dry patch up the bank. the snow fence was the first thing sited from a *season*. this is the first sited from the **wind itself**, and it has to be, because still air does not dry fish.

so the run has no bearing of its own to choose. it is laid along `wind.bearing` — the same base heading the drift and the lee read — because air goes *down* a rack rather than around it, and a rack laid across the weather is a fence. what the search picks is only where that line sits: a sweep of twenty bearings and eight rings out from the harbour bank, laying the whole run through each candidate and keeping the one that is nearest the boats.

the exposure is a **refusal rather than a term in the score**, and that is the one decision in the search worth arguing with. a rack that half sees the weather is not half a rack; it is a rack that does not dry fish. scored, the search would trade exposure for a shorter carry on every coast with a shoulder on it, and the first cut of this did exactly that — it returned a line with fourteen metres of fetch at five metres from the bank in preference to a fully open one twenty metres further out, which is a structure placed where it is convenient rather than where it works. gated, every line that gets scored already has its fetch, and what is left to choose between them is the walk.

`fetch` is **walked rather than sampled**, in metre-and-a-half steps upwind from the windward trestle, and it stops at the distance the config asks for. what shuts a rack off from the weather is not a far hill but the first shoulder, and a single probe at the far end steps straight over it. the walk is capped because a site with open sea upwind and a site with a hundred metres of flat machair upwind are the same answer and both are right — which is also why the gate almost never fires on a real island in this archipelago and fires every time on a shelf with a wall round it, as `hjell.test.ts` builds one to show.

### the rails are level and the legs are what follows the ground

the first cut of this put the rails on the mean of the two ends and refused any line whose feet differed by more than 0.9 m. it found one island. a shore bank is the steepest ground anything in this scape is built on — the home island's harbour shelves at about a metre in four — so a straight fifteen-metre line near the boats is almost never level, and a search demanding one is a search that reports `NONE` five times and calls it honesty.

a real rack does not want level ground. it wants a level **rail**, which is a different thing: the legs are cut longer downhill and the poles lie flat across the heads of them, because a rail that followed the slope would tip its load off the low end. so `HjellRun.deck` is one number for the whole run — the highest foot plus `hjell.height` — the trestles are each cut to reach it, and `hjell.fall` stopped being a flatness requirement and became what it should always have been: **how much extra timber the farm will cut**. at 2.2 m it buys five islands out of six, and the island it does not buy is the smallest one in the archipelago, which is a real answer.

the deck is carried on the run rather than recomputed by each reader, for the reason a station's level is: the geometry stands the timber under it and the catch hangs off it, and two answers to where the rail is would be a row of cod floating beside its own pole.

### the catch is a year, and it is not the bird cliff's year

the fish are one `InstancedMesh` over the whole archipelago, placed once and scaled per frame against `season.time` — the same week the ground takes its snow from and the cliff takes its colony from. nothing here integrates and nothing here remembers: a still taken with every clock stopped shows the racks that week actually has on them.

what differs from the colony is the **shape of the window**. `colonyAshore` is centred on midsummer, because an auk's year is symmetric about the longest day — it comes to the rock to lay and for nothing else. a fishing year is not symmetric about anything astronomical: the catch is hung out of the winter fishery and taken in before the weather turns warm enough to spoil it. so `hjellHung` takes a `peak` as well as a width, and at the authored 0.3 the racks are fullest in spring and empty through midsummer — which is exactly when the cliff is fullest. two things on one coast keyed to the same clock at *different* phases of it is most of what makes a year read as a year rather than as a single slider.

the loading is dealt across the run rather than applied to all of it at once, the way the cliff's tiers are: the windward bays carry fish a fortnight before the lee ones and are stripped a fortnight after, so the coast fills and empties rather than blinking. four hundred fish appearing between two frames is the sort of thing a diff catches and a reader never forgives.

### there is no flag, and every number turns off its own thing

`hjell.height` at 0 is a coast with no racks on it — every length in the section is measured against the rack's height, so the arithmetic takes the timber out rather than a boolean. `hjell.hung` at 0 is a coast of bare poles all year; `hjell.fill` at 0 is the same thing reached from the other end. `hjell.fetch` raised past what a coast offers refuses it one island at a time, and `hjell.bays` is the sharpest gate of all: a run is a *straight* line and the ground it has to cross grows with every bay, so eight bays takes the rack off three of these six islands and six leaves it on five.

### what it costs

**one draw call for the whole archipelago, and it is the fish.** the timber is a parametric world-space run pushed into the steading's existing merged hero geometry, exactly as the pier and the weir are, so a coast full of racks costs no draw on any tier. the catch is one `InstancedMesh` of a four-part, 36-triangle fish, with one scale and one position per fish per frame and none of that in the two seasons the racks are bare.

the seats are a budget: a trestle carries four poles — two at each height, one either side of the legs — so five runs × six bays × eight fish a bay × four rails is 960, which is what `ultra` is given. `desktop` takes 680 and `mobile` 260, thinned by stride across the flattened list rather than by island, so a phone gets a thinner coast rather than two loaded racks and three bare ones. `minimal` gets none, and that is a graceful absence rather than a cheap version: the timber is merged and stays at every tier, so a mobile harbour still reads as a fish harbour and what a fish buys is the season.

**the first cut of the catch was invisible, and the instrument is what said so.** the fish were 0.085 m across and hung 0.085 m either side of the run's centreline — while the rails lie at 0.21. so four rows of cod hung in the *air between* the poles they were supposed to be over, which from directly above is four rows of cod and from a thirty-degree camera is nothing at all. `scape:diff` reported the loaded week and the bare week within 0.16 percentage points of each other, which is the readout the brief calls a real failure rather than a clean result: a change claiming something visible that photographs as nothing. the rail offset is `HJELL_BEARER` now, exported from the survey, laid by the geometry and hung from by the planner, and the fish is wide enough to be a fish.

each trestle reserves 1.9 m of ground against the scatter, for the reason the pier's bents do — this is open ground a short walk from the yard, which is exactly where the dressing seeds juniper.

### the new `scape:map` line

```
hjell (-18.7,3.6)->(-23,-11.4) 15.6m of 6 bays  rail 3.89m  legs +0.22m  fetch 16m  25m from the bank
```

end to end rather than as a centre, because a run is the one site in that block whose whole claim is a *length* of ground: a centre says nothing about whether the line fits, and the two ends are what a reader can put a ruler between on the grid above, where the trestles stamp as `h`. `legs` is the extra timber the slope cost and `fetch` is the one number no still can show — a run that comes back at the cap is standing in the weather, and a `NONE` beside a harbour is a coast that had nowhere out of the lee. the per-island summary carries `hjell 6 bays fetch 16m`.

### `--poses hjell`, the thirty-third set

in [`scape-poses-harbour.ts`](scripts/scape-poses-harbour.ts), which is also where the smokehouse's set moved to — `scape-poses.ts` sits a handful of lines under its ceiling and the two subjects are the same subject, a hut and a rack both sited off the harbour bank and both for keeping a catch.

four frames. `hjell` and `hjell-bare` are the same camera at the week the racks are fullest and at the week they are empty, and the second is the half of this that no other capture in the scape can reach: the claim the feature makes is that the coast *empties*, and a set with only the loaded week in it would show a decorated rack rather than a working one. `hjell-harbour` pulls back to the claim the siting makes — the racks, the hut and the water they both work for in one frame. `hjell-winter` is the control the ground supplies: the loading begins before the snow has gone, so it is the one frame where the fish and the drift are in the same picture.

the pair is at a **13 m view rather than the 26 m the set opened at**, and the instrument chose the number. at 26 m a fish is a few pixels on a rail: the loaded week came back at 3.40% and the bare one at 3.14%, a quarter of a percentage point apart on two frames whose entire job is to differ. at 13 m they are 5.18% and 4.55%, and the difference between them is the catch rather than the rounding.

### what it measured

`bun run gate`, all five green — lint 17.6s, typecheck 12.7s, test 718.9s, build 13.6s, prop:audit 0.3s. `scape:diff --ref origin/main --poses tour` moved exactly one frame, and it is the close look at the farm:

```text
pose         changed   maxblock  verdict
default       0.04%     1.7%  same
near          5.82%    89.6%  CHANGED
far           0.14%     4.8%  same
noon          0.04%     1.7%  same
night         0.01%     0.6%  same
winter        0.02%     0.8%  same
structural: ... no structural change
```

and `--poses hjell`, where all four moved and the loaded week stands clear of the bare one:

```text
pose         changed   maxblock  verdict
hjell         5.18%    76.8%  CHANGED
hjell-bare    4.55%    76.6%  CHANGED
hjell-harbour  2.63%    41.7%  CHANGED
hjell-winter  3.04%    43.8%  CHANGED
structural: ... no structural change
```

`scape:shot` on the working side reports **63 draws and 3.14M triangles** at a 9 m frame on the home island's rack. the before/after draw count was not measured with the same command on both sides, so what is quoted here is the structural budget rather than a comparison: one `InstancedMesh` added, and the timber in a geometry that already existed.

## the bank they burned the shells in

all six islands now carry a **lime kiln**: a battered drum of dry granite cut into the brae above the boat harbour, charged from a plank stage level with the ground behind it, drawn through an arch at the foot, with the quicklime heaped clear of the mouth and a column of smoke standing off the rim for a fortnight at the end of every summer. [`landscape/kiln.ts`](src/scene/landscape/kiln.ts) is the search and the burn window, [`props/kiln.ts`](src/scene/props/kiln.ts) is the stonework, and the eight knobs are [`config-kiln.ts`](src/scene/config-kiln.ts).

this is the one piece of *industry* on the archipelago. everything else these farms built is a shelter for a thing — a hut for a fire, a rack for a catch, a wall for a flock. a kiln is a machine for changing one material into another, and it is the only structure in the scape whose whole reason is a process rather than a place to put something.

### it is sited from a slope, and it is the first thing here that is

every search on this shore until now wanted ground that was *level enough*. the smokehouse refuses anything with more than 0.8 m of drop across its sill. the hjell refuses anything with more than `hjell.fall` across its run. the mill wants a shoulder but it wants a flat one at the top of it.

a kiln wants the opposite, and not as a preference. the charge goes in at the top in alternating courses of shell sand and peat and the quicklime is raked out at the bottom four days later, so the two ends of the building have to be at two different heights or somebody is digging the difference out by hand. so `kiln.brae` is a **floor** rather than a ceiling: a site with less than a metre of fall across the drum is refused outright, exactly the way the hjell refuses a site with no weather on it. `kiln.scarp` is the other end of the same gate, and it is a fact about dry stone rather than about taste — a drum is a ring of unmortared block holding a fire in, and a bank steeper than the drum is tall gives the uphill half of that ring nothing to bear on.

two buildings on one bank wanting opposite ground is most of the point. the smokehouse takes the level shelf, the kiln takes the brae twenty metres along it, and neither is competing for the other's patch — which is what stops a harbour reading as a row of sheds all facing the same way.

the **racks go in before the kiln**, and that order is a judgement about which site is scarcer rather than about which building matters. a hjell is a straight fifteen-metre line that has to be level, near the boats and open to the weather all at once, and these islands offer one or two such lines; a kiln wants a brae with a metre of fall in it, and a shore bank is mostly brae. the first cut of this sited the kiln first and took the shield island's rack away with it. the run is then handed to the kiln as obstacles, a trestle at a time — and it is the only thing in the survey that is given them, because a *footpath* worn under a drying rack is a footpath, while a kiln standing inside one burns the winter's food. a building is not a path.

### the arch looks downhill, and that took a sweep rather than a gradient

the drum is modelled with its draw arch on local `+z`, like every door in the kit, so the same `faceToward` that aims a farmhouse aims this. what it is aimed at is not the water, though — it is the way the ground falls, which on a cove shore is often a quarter circle away from the bearing of the sea.

finding that direction is a **sixteen-bearing sweep at the drum's own radius**, not a two-sample gradient. the gradient of a height field on a shore bank is as likely to name the lip of a gully as the line of the brae, and the building is 3.7 m through — asking the question at that scale is the only scale that answers it for this building. the probe returns a *yaw* rather than a bearing, which is the reflection the design record has had to write down once per structure since the farmhouse first stood with its door in the hedge: `rotateY(θ)` carries local `+z` to `(sin θ, cos θ)`, so the answer is `atan2(dx, dz)` and never `atan2(dz, dx)`. a kiln that gets it wrong is a kiln drawn into the hillside, and from the default pose that reads as a drum with no arch at all. `kiln.test.ts` states it as a fact about the data: a slope on each axis, where the two conventions disagree, and the answer in yaw for both.

`freeboard` is asked at the **sill** rather than at the axis, for the same reason. the arch is the downhill end by construction, so a centre a metre clear of the sea says nothing about the floor the lime lands on — and quicklime slakes on contact with water hard enough to boil, so a kiln mouth a spring tide reaches is a kiln nobody stands in front of.

### it is merged at its own sill, and that is not a stylistic choice

the five farmstead buildings and the smokehouse are **plopped**: a `Ploppable` resolves its floor from its own footprint and grows a stone skirt down onto whatever is under it. that is the right answer for a hut on a shelving bank and it is exactly the wrong one here. `plop` levels on the *high* side — it has to, or the uphill half of a floor ends up under the turf — and then bridges the drop with a closed band of masonry. do that to a kiln and the band walls up the draw arch, which is the one opening the building has.

so the kiln is set down at the ground under its own arch and merged into the steading's existing hero geometry, the way the pier, the weir and the hjell's timber are. `KILN_SILL` is the one number `landscape/` is allowed to know about the geometry: how far forward of the axis that arch is, so the dressing and the hearth survey agree about which patch of ground this building stands on.

the consequence is the nicest thing about it. the geometry is one fixed drum and the bank behind it swallows however much of the back of it the site's fall reaches — a metre on the ridge, two and a half on the sound — so how deeply a kiln is buried is the *site's* answer rather than the geometry's, and nothing in the prop takes the fall as a parameter. the revetment wings running back on either side of the charging floor are what stays above the turf on the shallow ones.

### a kiln is not a hearth, and the smoke had to learn the difference

the plume comes out of `scene/hearth.ts`, which until now had one claim: a house fire is lit every day of the year and banked harder as the cold comes on. `hearthDensity` never reaches zero, because there is a meal to cook in july.

that is the wrong curve for a kiln by a mile. a kiln is charged, fired for four or five days, drawn, and then stands cold until next summer's peat is dry — so `kilnBurn` is a window round `kiln.peak`, ramped at both ends, and it is **zero for most of the year**. late summer rather than midsummer, and that is downstream of the fuel rather than of the lime: peat is cut off the moor in spring and is not fit to fire a kiln with until the end of a dry summer. which puts the burn almost exactly half a year from the hjell's spring peak and at half its width, so the two structures on this shore are never busy in the same week and never busy for the same length of time.

the smoke system carries both curves as **two lanes rather than two systems**. a stack says which lane it is in with one flag, `hearthGeometry` writes it as a float per vertex, and the fragment stage picks between `uOpacity` and `uBurn` with a `mix`. every chimney in the archipelago still draws in one pass off one static buffer, which a per-stack strength would have cost — that would have meant a uniform per plume or a re-upload per frame, to buy a difference between two house fires that are never seen beside each other.

`kiln.draw` is deliberately over one and is **headroom rather than brightness**: `kilnDensity` clamps at 1 the way `hearthDensity` does, so a draw above one does not make the column denser, it makes the burn come up faster and hold at full across the whole window instead of peaking for a single week. which is what a kiln actually does — it is lit once, it runs, and it is let out.

### there is no flag, and every number turns off its own thing

`kiln.brae` asked higher than `kiln.scarp` is an archipelago with no kiln on it, refused in the search rather than around it. `kiln.freeboard` raised past what the bank offers is the same answer by the other route. `kiln.burn` at 0 is six cold kilns standing all year, and `kiln.draw` at 0 is a kiln that is fired and shows nothing for it. there is no `enabled` anywhere in the section, for the reason there is none anywhere in this document.

### what it costs

**no draw call at all.** the kiln is merged into the hero geometry the steading already draws, exactly as the pier and the weir are — 570 triangles an island, which `prop:map` measures: less than the smokehouse's 812 twenty metres along the same bank, and half the farmhouse's. the smoke gains one stack per island on top of the four each holding already had, and one `float` attribute across the whole hearth buffer; at the desktop tier's 14 puffs that is 56 extra vertices for the archipelago.

the **mobile tier already answers for it**: `quality.hearthPuffs` is 0 there, so the smoke module is absent rather than cheap, and a phone gets six kilns in stone and no plume — a graceful absence, which is the rule. the stonework itself costs the mobile tier nothing it was not already paying, because it is merged into a draw that existed.

`config.ts` went over its 850-line ceiling on the three lines this section's import cost, so **the year moved out whole** into [`config-season.ts`](src/scene/config-season.ts) — the twelfth slice, and the first that is a clock rather than a place. nothing about the section changed in the move. it moved to here rather than anywhere else because the burn window is read against `season.phase`, and writing down why a kiln's year is not a hearth's year meant reading the two sections side by side rather than nine hundred lines apart.

### the new `scape:map` lines

**`kiln (x,z) brae 2.25m  sill 0.28m  32.7m up the bank`**, and `kiln brae …m sill …m` in each island's summary row. `brae` is the measurement the search actually scored on, so it is the field worth reading first: a kiln whose fall has crept toward `kiln.scarp` is a kiln standing *against* a bank rather than sitting in one, and a harbour whose brae has flattened out reports `NONE` rather than a kiln on the level. `sill` is the ground under the draw arch, which is the end the freeboard is asked at and the end a retuned falloff drowns first. the grid glyph is `N`.

### `--poses kiln`, the thirty-fourth set

in [`scape-poses-harbour.ts`](scripts/scape-poses-harbour.ts), beside the smokehouse's and the hjell's, because a kiln, a hut and a rack are three things one harbour built on one bank and a reviewer reading any of them wants the other two.

every frame in the set is taken at **`rot: 225`**, and that is the one decision in it worth writing down. the arch faces whichever way the ground falls, which on the home island is southwest — at the tour's default heading the camera stands behind the kiln and photographs a drum with no mouth in it. a structure whose whole read is an opening has to be photographed from the side the opening is on, and the pose set is where that is decided rather than the siting. the weather is pinned on all four for the reason the rotation set pins it: the default phase parks a shower over the scape, and a three-metre drum at 15 m under falling snow is a picture of a shower.

four frames. `kiln` and `kiln-cold` are the same 15 m frame at the fullest week of the burn and at midwinter, and the pair is the whole claim: the feature's argument is that a kiln is *out* for most of the year, and a set with only the burn in it would show a chimney. `kiln-bank` pulls back to 46 m for the claim the siting makes — the kiln, the hut and the water they both work for in one frame, where a reviewer can see whether the search found a brae or walled a drum up against a flat shelf. `kiln-blow` is the burning frame with the wind *put back*, and it is there instead of a `-still` twin because of what the first cut of the set measured: `STILL` already zeroes `wind.strength`, so every capture this scape takes is taken in a dead calm and `kiln` and `kiln-still` came back identical to two decimal places. The column laid over by a real blow is the half of the plume no other capture can reach.

## what comes off the face

the bird cliff has been a place birds *are* since the run that put them on it. four rows of guillemots standing on a seven-metre face, on five of the six islands, with the whitewash of decades under them — and not one of them ever left the rock. the run that landed it said so in its own follow-up: `birds.ts` already flies a flock on a ring, and it had only ever been handed harbours. every headland the colony gate takes now carries a **wheel of birds off its face**, pinned to the air between its lowest ledge and the sky over its lip, and gone from that air in the same weeks the rock goes bare. [`landscape/colony.ts`](src/scene/landscape/colony.ts) is where the ring is sited, [`scene/birds.ts`](src/scene/birds.ts) is what flies it, and the two new knobs are in [`config-ledges.ts`](src/scene/config-ledges.ts) rather than in `birds` — because how far over a clifftop a guillemot turns is a fact about the colony and not about the gulls.

### a third anchor, and it is the one most of the birds were on

`anchorsOf` offered two places a flock could hang: the harbour an island lands its boats at, and the outer rock it built its light on. those are the two places on a coast a *gull* has a reason to be, and the reasoning was right as far as it went. it went as far as the fishing. the single densest concentration of bird on any northern coast is a breeding cliff, and this scape had five of them with nothing in the air over any one.

the anchor is the waterline under the middle of the headland, walked out to sea on the crag's **own** bearing — the same line the ledges themselves are dealt along, so the ring hangs off the face the birds are standing on rather than off whichever stretch of coast happened to be nearest the island's centre. everything after that is the search the harbours already pass: step seaward, fit the widest ring the coast will hold, shrink it rather than move it, refuse it outright where no radius clears the land. the home island's comes back at **r13.2** against the asked twenty-eight, which is the stack standing in the way of the full wheel and is exactly the answer that search exists to give.

### a flock is pinned to a band, or it is not pinned at all

a ring over open water hangs at a share of `birds.ceiling`, read live, the way it always has. a ring off a face cannot: the whole claim of the thing is that the birds cross the rock they came off, and a slider in the overlay that could lift them into the sky over the island behind it would be a slider that breaks the feature. so `Colony` gained a **band** — two numbers in metres over mean water, `null` for every ring over the sea — running from the lowest row of ledges to `ledges.wheel` above the lip.

two ways to be at a height, and a bird uses exactly one. `aPerch.x` is metres and `aBird.y` is a share of the live ceiling, and the vertex stage **adds** them rather than choosing between them, because one of the two is always zero. the consequence worth having is that `birds.ceiling` still does precisely what the overlay says it does — to the gulls, who are the birds it was written for — and cannot reach a colony at all.

the band is also the reason `FLOOR_SHARE` stops applying. a gull's ring keeps its lowest bird at 45 % of the ceiling so nothing flies into the sea it is fishing over; a cliff's band already has its floor built into it, and a flock that kept the share would leave the bottom two fifths of its own face empty. the same draw is stretched back over the whole band instead, so the rng stream is unchanged in shape and a cliff ring crosses the face at every height the face has.

### the deal stopped being flat, and the budget was scaled so nothing was taken

`quality.birdCount` is one budget for every ring in the scape, and the deal was `which % colonies.length` — twelve birds over three colonies were four birds each. five cliffs added to seven sea rings under a flat deal is a bird cliff dealt a dozen gulls in front of thirty standing ones, which reads as nothing at all; worse, it would have taken those birds *out of the harbours*, which is a change to seven frames nobody asked to change.

`ledges.flock` is what a cliff ring is worth against a harbour ring, and `dealFlock` is **largest remainder**: whole birds, summing to the budget exactly, ties to the earlier colony. the exactness is not fussiness — a deal that drops one to rounding drops a *different* one on the next island the archipelago gains, and the flock counts stop being reproducible between runs. `flockSeats` then lays the shares out one round of the robin at a time rather than one colony's birds before the next one's; the deal is the same either way, and the order is what makes an equal-weighted archipelago deal byte-for-byte what the flat version dealt. `birds.test.ts` states that as a fact rather than leaving it to be noticed.

the other half is arithmetic on the ladder. seven rings at weight 1 became twelve rings in twenty-two parts, so **every tier's `birdCount` was multiplied by 22/7** — 90 to 280, 260 to 820, 420 to 1320. each harbour keeps the flock it had to the bird (37 at the desktop tier, where 260 over seven rings was also 37) and each cliff is *added* at three times it. that is written into the knob's own documentation, because a tier retuned without it is a tier that quietly empties every harbour in the scape. `--poses wheel` carries the control either way: `ledges.flock=0` is every ring back to the flat deal and the cliffs simply never flying.

### the year is the colony's, not the birds' own

an auk is on this coast for the weeks it breeds and at sea for the rest, and `colonyAshore` has said so since the ledges landed — it is what empties the rock in `landscape/seabirds.ts`. the flock reads the **same function off the same published `season.time`**, so the two halves of one colony arrive and leave together instead of each keeping a clock. one uniform, one flag per vertex, and a `mix` in the fragment stage: `uAshore` fades the pinned rings and leaves the harbour gulls alone, so the winter frame is a bare cliff under empty air and the boats still have their gulls.

### there is no flag, and every number turns off its own thing

`ledges.flock` at 0 is a colony that never flies — the rock is still occupied, which is a real colony in a real january and is also the control frame. `ledges.ashore` at 0 is a coast whose cliffs are never occupied at all, and empties the air by the same route it empties the rock. `ledges.face` past what any headland offers is an archipelago with no cliff rings on it and every harbour ring untouched. `ledges.wheel` at 0 flies the flock level with its own clifftop, which is still a flock. `birds.flight` at 0 is a coast whose birds never leave the water, and it was already the only switch the module had.

### what it costs

**no draw call at all.** the cliff rings are drawn in the pass that already existed, from the same static buffer, with the same program and one more uniform. what it costs is geometry, and a bird is the cheapest thing in this scape: eight vertices and four triangles. the desktop tier went from 260 birds to 820 — **6 560 vertices and 3 280 triangles**, against the 3.1 M the same frame already draws, which is to say less than one spruce — plus `aPerch`, a `vec2` per vertex, at **13 120 floats, about 52 kB** of static buffer. nothing is instanced, nothing is uploaded per frame, and nothing was allocated that is not released in the same `dispose` that released the mesh.

the **mobile tier answers for it by already being absent**: `quality.birdCount` is 0 there, so `createBirdFlocks` returns `null` and a phone has had no transparent bird pass at any point in this scape's history. it still gets the colony standing on the rock, which is `cliffBirds` and a different budget. that absence is also the reason this run's pose set had to learn to ask for a tier — see below.

### the new `scape:map` line

the `gulls` line gained the cliff rings and the air they are pinned to: **`home/ledge (54,-41) r13.2 air 2.24..12m`**, alongside the harbour and rock rings it already printed, with `asked` now counting the cliff anchors as well. `air` is the band, and it is the field worth reading first — a cliff flock that stopped crossing its own face is a band that collapsed or inverted, and that is invisible in a still taken from any pose but one. a ring over open water prints no `air`, because it has none: it is at the ceiling, live.

### `--poses wheel`, the thirty-fifth set

in [`scape-poses-coast.ts`](scripts/scape-poses-coast.ts), beside `ledge`, and at the same `SEAWARD` rotation for the same measured reason: the home island's crag stands on the 322.5° bearing, so at the camera's authored heading of 45 the face is the far side of the island and the flock is behind the hill.

aimed at the ring's own centre, **(54,-41)**, off the `gulls` line rather than guessed. the first cut split the difference with the ledges at (46,-35) and put a third of the wheel outside the frame. `wheel` is the whole subject at 46 m; `wheel-near` is 20 m, where a bird crossing the face is a shape with a wingspan rather than a mark, and is the frame that says the band is against the rock and not over the island behind it; `wheel-winter` is the same 46 m at midwinter and carries half the claim — bare rock under empty air; `wheel-bare` is the control, `ledges.flock=0`.

three things in the set are pinned, and each one was a frame this run wasted before it was. `weather.time=0.62` because the default phase parks a shower over the scape and `birdsAloft` keeps **seventy per cent of a flock on the water** through a squall — a capture at the default weather is a capture of three birds in ten, in falling snow. `tier: 'laptop'`, because `quality.birdCount` is **0 on mobile** and every capture this repository takes is pinned to mobile: the first cut photographed an empty sky four times and the table came back `same` at every frame, which is the one result the brief says to treat as a failure rather than a pass. and `skip: 'post'`, because the tier that has birds in it also runs the optical chain the mobile tier does not, and a depth-of-field pass over a subject a metre and a half across photographs the blur rather than the gull.

### the instruments the set broke, and what was done about them

four of them, all in the capture harness rather than in the scene, and every one of them was found by this run's own frames coming back wrong.

**a pose can ask for a tier and for a chain to be skipped.** `Pose` gained `tier` and `skip`, floors rather than overrides — `--tier ultra` and `--skip` on the command line still win. the alternative was a pose set whose correct use is a flag the reader has to know to pass, and whose incorrect use reports `same` rather than an error.

**`scape:diff` no longer reads a loading spinner as a change.** `shoot` has a budget to reach `ready` and photographs whatever is on screen either way, which is right for `scape:shot` — the row says `BOOTING` and the reader sees it. in a diff the picture is the only output, and a plate of the spinner against a real reference measures as **ninety-odd per cent of the frame changed, whole-plate**: a failed capture wearing the costume of the most alarming possible finding. it happened to three of this run's six tour frames on a loaded box, and the table said `CHANGED`. now a pose that did not come ready is retaken once and then reported as `NEVER READY` rather than as a percentage, and a reference plate that never came ready is **not written into the reference cache**, which every later run trusts without looking.

**the ready budget is a hang detector again.** 40 s was the figure when this scape was one island. six islands, a waterway router and thirty-odd sited structures later it was about what a loaded box actually needs, and a budget that close to the truth does not fail honestly. it is 150 s, overridable with `SCAPE_READY_BUDGET`, and the shutter is given the same — playwright's own 30 s default is reached on the screenshot rather than on the boot by a heavier tier under a software rasteriser, and that one throws and takes the whole set with it.

**the chromium finder knows both layouts.** playwright renamed the unpack directory partway through the revisions the finder walks: builds up to about r1200 land in `chrome-linux`, newer ones in `chrome-linux64`. a cache populated by a recent `playwright install` holds only the second, so a box with a perfectly good chromium in it reported `NOT FOUND` and cost the run its visual check.

## the frame, drawn for what it shows

the census the studio added (`bun run studio census`) showed where a mobile frame went: **3.2 million triangles at the default whole-archipelago frame**, nearly all of it things too small to see or too far to be in frame. every scattered family was one `InstancedMesh` over the whole world with culling off, so four thousand grass tufts a fifth of a pixel tall were drawn at the default zoom, and the whole world's grass was drawn when the camera stood in one yard. and the two mist sheets were 224k triangles each — a six-kilometre quad subdivided every twenty metres to carry a radial fade in its vertex colours.

- **[`scatter-lod.ts`](src/scene/landscape/scatter-lod.ts)** decides per frame, from the orthographic camera. a family whose median instance projects under `lod.pixels` (2) is not drawn — under two pixels a tree is a speck of its darkest texel, and at the wide frames the trees under it were a third of the triangles for no pixel an A/B could see. each family is also cut at build into `lod.tile`-metre tiles with real bounding spheres; inside `lod.wide` metres of view the tiles are drawn and the renderer culls them, and past it the one world-wide mesh is, so the draw count does not multiply exactly when everything is in frame anyway. a family with a far form (`buildFarProp`) draws it under `lod.coarse` (40) pixels, the geometry swapped on the same meshes, and is cut into tiles of `CROWN_TILE` (0.3) the size: a 160 m tile is a whole island's wood. the merged steading is one mesh an island for the same reason — one mesh of all six drew 339k triangles in every frame.
- **[`detail-order.ts`](src/scene/landscape/detail-order.ts)** does the same for what is merged. an island's steading is one mesh of thousands of parts, so nothing in it could be culled: half the phone's `default` frame. its triangles are sorted at build by the size of the part they belong to, and a frame draws the prefix that is at least `lod.pixels` across. one geometry, one draw, no far copy.
- **the mist mask is gone.** it was one 512² bake in world metres (the sea smoke's offshore band, and before that the ground mist's), retired when both became terms in the aerial chunk; it was read off the weather bank's varying, so every sheet is two triangles. the vertex version had also read the plane's local `y` as world `z` — every island's mist stood over its mirror image.
- **smooth shading.** the ground and foliage materials dropped `flatShading`: the terrain already had computed vertex normals, and the facets were the single most diorama-like thing in a close frame. rocks and buildings keep hard edges because their own geometry has them.

the result, mobile tier: default frame **3.20M → 0.95M triangles, 167 → 142 draws**; `near` **3.15M → 0.89M, 67 → 84 draws** (more draws, since the tiles in frame replace one world-wide mesh each, for a third of the triangles).

**the build got cheaper too.** `Math.hypot` was forty per cent of the archipelago survey — it is variadic and overflow-safe, and nothing in a world a few kilometres wide needs either — so every two- and three-argument call is now [`hypot`/`hypot3`](src/scene/hypot.ts). the boat-route search caches each grid edge's wetness across its five legs. the survey went from 20 s to 11.5 s, which is boot time on every page load, and `surveyArchipelago` is memoized on the config's content, which took the test suite from ~12 minutes to ~2.

**the camera knobs are live.** `camera.focusX/focusZ/viewSize/rotation` were read once at build. now a change to any of them snaps the camera there — which is what the studio needed, and what the overlay's camera knobs should always have done.

## the wash on the line

every farm in the archipelago now has a **washing line** strung across the yard between the house and the sauna: two strutted T-posts and a rope that sags, merged into the steading draw, with up to seven cloths pegged along it — sheets, shirts, towels, mostly white and unbleached linen with the odd faded blue or red. the cloths are one `InstancedMesh` ([`landscape/wash.ts`](src/scene/landscape/wash.ts)), and the line is placed by [`landscape/steading.ts`](src/scene/landscape/steading.ts) beside every other thing the yard is arranged around.

the hjell is the year's clock at ground level; this is the **day's and the weather's**. every frame it answers two questions, and both come from clocks other modules own:

- **is it out.** `washOut` is daylight off the sun's own arc (`dayAmount(sunHeight(...))`, the same height the caustics read) times *dry*, off the front's `fall`. each cloth has its own `keen` in that share, so a line fills one cloth at a time in the morning and empties one at a time at dusk or as the shower arrives — a taken-in cloth shrinks up into its pegs rather than blinking.
- **which way is it blowing.** only the share of the wind **across** the rope lifts the wash (`washBillow`): a wind along the line runs down the edge of every sheet and leaves it limp. so one gust stands one farm's wash straight out and leaves the next farm's hanging, which is the read a real coast gives. the flap is a phase integrated from `wash.flutter`, scaled by the wind's strength, clamped short of level.

the cloth is three thin panels set at alternating angles — a sheet on a line hangs in vertical folds, and the zig-zag is what breaks the light across it into bands. thin boxes rather than planes so the shared single-sided material lights both faces. it is painted white and tinted per instance, so one geometry is every garment.

**cost:** one draw call for the whole archipelago's wash; `quality.washCloths` is 0 / 42 / 64 / 64 (minimal / mobile / desktop / ultra), dealt by stride so a phone thins every line rather than stripping one farm. the posts and rope are merged and cost no draw at any tier. `wash.height` at 0 is a farm with no line; `wash.flutter` is in `STILL`.

## ground that casts

the terrain has always been a shadow caster, but the sun's shadow frustum was fitted with a margin sized for the tallest *prop* — about a spruce. the terrain is by far the tallest thing in the scene, so every ridge shadow was clipped where it left the visible ground and hills read as though lit from inside. the margin is derived from the terrain's own relief now.

the ground it falls on carries **two octaves of grain, and a roughness break**. one scale gives ground a texture but not a history: real soil has metre-wide patches of wear and damp under the centimetre-wide grit, and without the broad octave the fine one tiles into a visible weave the moment you zoom out past its repeat. both fetches come from the same 256² texture at different frequencies, so the second costs a sampler read and no memory. the third piece is specular — uniform roughness is the giveaway that a surface is a render — so the fine grain also polishes and dulls it by a few percent.

## the graphics overlay

a drawer on the right edge exposes the scene's optics, the three clocks, the air, the ground and water, the camera and the device budget — with a switch per effect and its parameters nested underneath. it collapses to a handle, starts collapsed on touch and narrow viewports, and resets to the authored values.

**one design system, in tokens.** every overlay surface — the card, the drawer, the vitals — is drawn from the `--ui-*` custom properties on `:root` in [`style.css`](src/style.css): dark-first neutrals (`#121212` → `#2a2a2a`), one accent (the scape's lime), and status colours. the grammar is three things: tracked uppercase micro-labels, mono readouts with tabular numerals, and glass panels on a hairline border. the drawer is docked flush to the right edge at full height, and on a phone it becomes a bottom sheet. sliders are a 3 px track filled to the value (`--fill`, written by `graphics-panel.ts`), and an effect's switch is a pill drawn over a native checkbox, so the keyboard and the semantics stay native. a new surface takes the tokens; it never carries its own hex.

**its furniture is markup, not script.** the `<aside>`, the header, the collapse handle, the form and the footer ship in [`index.html`](index.html); [`graphics-panel.ts`](src/ui/graphics-panel.ts) fills the form and wires the two buttons. that is what lets the drawer survive the canvas being replaced under it after a context loss — and after the effects switch rebuilds the scape — and it gives the panel a shape before its module has parsed. only the controls are built at runtime, because only those depend on which tier resolved.

**a row is a look, not a physics constant.** the panel was twenty sections and a hundred and six rows; it is eleven and sixty-three. every effect is one strength row (a lamp's flicker depth, the haar's top, the tide's lag, the caustics' cell size, the beacon's turn rate are the place's physics and live on as config leaves for `--set` and the url), the three clocks share one section, and the swash, the floes, the hearth, the cart, the lamps and the gulls file under *the sea*, *season* and *life on the coast*. the tide's spring range and the beck's flow are hydrology, and config leaves (`tide.range`, `beck.flow`), not rows. later runs took it further: the deck's cover follows the rain (`skyCover`), so *the front · cloud, rain, hail, the wet and the veil* is one row (and since the mist rides the wet the front leaves — `dampAir` — *the mist* too: the *air* row is gone and `atmosphere.mistAmount` is the place's dry-day mist, a config leaf); the moon's light is a share of the night sky (`daylight.moonStrength` × `auroraStrength(atmosphere.starlight)`), so the night sky was one row — and then none: the stars, the aurora and the moon are what this latitude has on a clear night, and the film's eye makes them read, so `atmosphere.starlight` is a config leaf; the wind's bearing and the camera's two tilts are config leaves, and the *framing* section is gone. the wash rides the sea state (run-up scales with the wave, so `swash.reach` is Hunt's coefficient and a config leaf), and the floes follow the sea ice (*sea ice · freeze and floes*; `pack.cover` is a config leaf). the year's cover, the front, the air and the sea were three sections under two headings; they are one, *the weather*, four rows — the drawer is five sections (optics, the clocks, the weather, lamps, effects). then the lamps went too: they light by the hour and the household, so `windows.glow` and its shares (the far coast's glow, the lantern, the beacon, the chimneys) are config leaves — four sections (optics, the clocks, the weather, effects). then the clocks went into the weather: the hour and the year are what the sky is doing as much as the front is, so *the day & the weather* opens on them — three sections (optics, the day & the weather, effects). then *effects* went into the optics drawer: which effects are built is the camera's too (`runtime.effects`, *effects built*) — two sections (optics, the day & the weather).

**sections are `<details>`, and their animation is five css declarations.** ten flat legends in a nineteen-rem drawer is a list rather than an interface: finding the snow line meant reading every legend on the way past it. runs of sections now share a heading — *look*, *time*, *air*, *ground & water*, *camera*, *device* — and each one collapses on its own underneath it, remembering by name whether the reader left it open. a `<details>` already collapses, takes the keyboard and announces its state; `interpolate-size: allow-keywords` plus a `block-size` transition on `::details-content` is the whole animation, and both degrade to an instant open on a browser without them. there is no javascript in the collapse at all.

the thing worth knowing is that **it holds no state**. every control reads and writes `SCAPE_CONFIG` directly, and the scene modules re-read that config every frame — uniforms are refreshed in each module's `update`, not captured at build. so there is exactly one copy of every number, the panel and the scene cannot drift apart, and nothing has to be pushed anywhere when a slider moves.

**a control is a path, not a closure.** each knob is declared as a dotted string into the config — `look.lens`, `daylight.time` — rather than as a `get`/`set` pair. a closure can only be *called*; a string can be collected, compared and written to disk, which is why one declaration list drives the panel, the local-storage snapshot, the reset and the `?set=` url without any of them enumerating the scene's settings a second time.

there is no `enabled` flag anywhere in the config: an effect is off when its strength is zero. so a switch is a view of the number underneath it — it remembers what it turned off at, restores that on the way back, and follows its own slider if you drag that to zero yourself. what a slider cannot do is change the *shape* of the chain: which passes exist is a quality-tier decision made once when the composer is built, so a knob whose pass the tier never created renders greyed rather than lying.

### the card, and the corner it was in

the card in the top-left — title, gestures and the diagnostics log — **starts hidden** and is toggled by the chevron beside it or by `h`, remembered under its own key.

the handle is pinned to the *figure* rather than to the card, for the same reason `.gfx-toggle` sits outside `.gfx`: a control that hides along with the thing it controls is a one-way door.

the card is hidden rather than removed. the log inside it is the only crash report a phone gives and it goes on collecting whether or not anyone is watching, so it stays in the document — `inert` is what keeps it out of the tab order and the hit test. **`?debug` opens it whatever was last chosen**, because a debugging surface you have to already know a keyboard shortcut to reach is not one.

the offset on the handle is a `left` and not a `transform`, and that is not a preference. a percentage inside `translateX` resolves against the *element's own* width — so `--card-width`, carrying a `calc(100% - 2rem)`, collapsed to a negative six pixels against a 26-pixel button and parked the handle on top of the card it had just opened.

### the frame counter

`.fps` sits in the bottom-left and reads `58 fps · 17.2 ms`, with `41 calls · 812k tris` added under `?debug`. it is deliberately in neither the card nor the panel: both are things you put away, and a frame counter you have to open is a frame counter that was not measuring the thing you were looking at when it got slow.

it times nothing itself. [`vitals.ts`](src/scene/vitals.ts) has been measuring the frame all along, and this is a second view of that one measurement on its own quarter-second cadence.

### the performance section

three knobs applied live by [`runtime.ts`](src/scene/runtime.ts): pixel ratio, frame cap, and how often the shadow map is rebuilt. none is a panel row: all three are the tier's and live on as config leaves for `--set` and the url.

the last is the one worth explaining. three rebuilds the entire shadow depth pass — terrain, merged steading, every scattered instance — on **every frame it draws**, at up to 4096². nothing here moves fast enough to need that: the sun crosses the sky over minutes and the foliage sway is a slow shader animation. `runtime.ts` takes `shadowMap.autoUpdate` off the renderer and hands the map out on a cadence instead, and `atmosphere.ts` only fits the sun's frustum on the frames the map is actually rebuilt on.

measured in headless chromium on an m5, desktop tier: cadence 1 draws **110 calls** a frame, cadence 4 draws **73**. the frame rate barely moves there, because that machine is fill-rate bound rather than draw-call bound — the same run has ratio 1.75 at 18fps, ratio 1.0 at 31 and ratio 0.5 at 44, which is also why the default ratio is 1.0. the cadence is for the devices where the depth pass *is* the bill.

**this section is deliberately not persisted.** its values are seeded from whatever tier the device resolved to on *this* load, re-seeded when a context loss buys a cheaper one, and re-seeded again by `reset`. a pixel ratio kept from one session and replayed into the next is exactly how a device that has already lost a context gets handed back the budget that took it — underneath a tier [`tier-memory.ts`](src/scene/tier-memory.ts) had correctly held down.

### settings that stick

the overlay writes a debounced snapshot of every exposed path under one local-storage key and applies it before the scene is built. two details carry the weight:

- **stored values are only accepted when their type still matches the config.** a snapshot from an older build cannot poke a string into a uniform and take the shader down on load — it is ignored, field by field.
- **`reset` removes the key rather than overwriting it with the defaults.** re-authoring a value in `config.ts` should reach anyone who has pressed reset, and it cannot if reset leaves a snapshot of the old defaults in front of it.

the authored values are captured when the store is constructed, *before* `load` runs — after that the config no longer holds them.

`localStorage` access alone throws in a sandboxed frame and in safari's private mode. a graphics overlay is not worth taking the scene down for, so a missing store degrades to "settings do not persist".

the panel's controls carry `autocomplete="off"`, which is not cosmetic: browsers restore a reloaded form's controls to whatever the user left them at, *after* the page's own initialisation — so a reload would put stale numbers back into the sliders, fire `input` for them, and save them over the real snapshot. right for a form; wrong for a view of external state.

---

## deployment

`vite.config.ts` uses `base: './'`, so built assets resolve relative to whatever github pages route contains the app. `bun run build` writes `dist/`; publish it to the desired pages path. the [`deploy`](.github/workflows/deploy.yml) workflow does this from `main` automatically, and [`pr checks`](.github/workflows/pr-checks.yml) runs lint, typecheck, test and build on every pull request into it.
