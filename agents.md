# agents.md

the tool reference for anything working on this repository without a pair of eyes on the canvas. [`instructions.md`](instructions.md) is *what to do*; this is *what you have to do it with*. the [readme](README.md) is the design record and explains why the scene is the way it is; its [working on it](README.md#working-on-it) table is the one-line list of every command, and this file is every flag of each.

**the one rule that saves the most time:** almost nothing here needs a browser. world generation, prop building, path planning and the whole palette are pure typescript — no `three`, no gl context, no dom. so the fast loop is `bun` and ascii, and a screenshot is the *last* resort rather than the first.

| you want to know | reach for | costs |
| --- | --- | --- |
| what does this box have | `bun run setup` | seconds, then a detached prewarm |
| where am i starting from | `bun run brief` | ~2 s, no browser |
| what does the runtime already do | [`threejs-scene-api.md`](threejs-scene-api.md) | one read |
| what is its exact signature | `node_modules/threejs-scene/llms.txt` | one read, ships with the package |
| did the composition survive | `bun run scape:map --stats` | ~1.5 s cold, no browser |
| where is everything | `bun run scape:map` | ~1.5 s cold, no browser |
| what does this one prop look like | `bun run prop:map <name>` | ~40 ms, no browser |
| what colour is where on a prop | `bun run prop:map <name> --audit` | ~40 ms, no browser |
| is any prop floating, buried or heavy | `bun run prop:audit` | ~0.4 s, no browser |
| did a build-time change move the world | `bun run scape:bench` on both sides | seconds, no browser |
| do the shaders compile, and which line does not | `bun run scape:link [--tier desktop]` | ~15 s; stop the studio first |
| what assets exist, what they cost, where they live | `bun run assets [filter]` (skill: `scape-assets`) | ~1 s, no gpu |
| what does the roster look like | `/props.html` (dev server; linked from the main page's card) | one gpu context |
| how does one prop measure up | `/props.html?prop=<name>` | one gpu context |
| what does it look like, live | `bun run studio shot …` (skill: `scape-studio`) | ~60 s once, then ~5–15 s a look |
| where do the triangles and draws go | `bun run studio census` (skill: `scape-perf`) | seconds, once the studio is up |
| does it still draw at all | `bun run scape:shot` | ~90 s per pose, cold browser |
| did my change move the picture | `bun run scape:diff --ref origin/main` | minutes, builds a ref |
| is it safe to push | `bun run gate` (skill: `scape-verify`) | a minute or two |

costs are on a four-core cloud container. every script takes `--key value` and `--key=value` alike, and `--set` repeats ([`scripts/args.ts`](scripts/args.ts)).

---

## the session-start hook — before anything

[`.claude/hooks/session-start.sh`](.claude/hooks/session-start.sh), registered in `.claude/settings.json`, runs when a cloud session starts (it exits at once anywhere else). it runs `bun install --frozen-lockfile` only when `package.json`, `bun.lock` or the hook itself changed (hash in `node_modules/.session-start.sha256`), then prints the **run card**: the command cheat sheet, `brief` without its readme index, the asset counts and the branch. about five seconds when nothing needs installing. it is synchronous, so the card is in context before the first message. keep the card's command list in step with `package.json`.

## `bun run setup` — before the brief

```sh
bun run setup                     # install, chromium, api digest, prewarm origin/main, then the brief
bun run setup --ref origin/feat   # prewarm a different reference
bun run setup --no-prewarm        # skip the background reference build
```

in order: `bun install --frozen-lockfile`; a chromium lookup; `api:digest --check`; and, if a chromium was found, `scape:diff --ref-only --ref <ref>` spawned **detached** with its output discarded, so the reference half of stage 5 builds while the change is being written ([below](#bun-run-scapediff--what-the-change-did)); then `bun run brief`. **it never fails** — a run that cannot take a picture can still do good work, and this exists to say so at minute one rather than at stage 5.

the chromium is found, never installed (`playwright-core` ships none, on purpose — [`scripts/browser.ts`](scripts/browser.ts)): `$PLAYWRIGHT_CHROMIUM` first, then the newest `chromium-*` revision under `$PLAYWRIGHT_BROWSERS_PATH` or `~/.cache/ms-playwright` (both the `chrome-linux64` and the older `chrome-linux` layout), then `/usr/bin/google-chrome`. `chromium NOT FOUND` means `scape:shot`, `scape:diff` and the studio cannot run: `bunx playwright install chromium` fixes it; otherwise pick a theme `scape:map` can judge and say so in the pull request.

## `bun run brief` — where a run starts

```sh
bun run brief                          # every section: inventory, themes, api, prs, map, readme
bun run brief --sections readme        # the design record's index, heading by line
bun run brief --sections inventory,api # a subset
bun run brief --sections map           # the full scape:map --stats block, not just its headline
bun run brief --themes 12              # more history
bun run brief --out .scape/brief.txt   # keep a copy to quote into the pull request
```

the sections are `inventory` (files and effective lines under `src/` and `scripts/`, anything over the 666-line ceiling, the five largest), `themes` (the newest `## ` headings of [`CHANGELOG.md`](CHANGELOG.md), eight by default), `api` (whether [`threejs-scene-api.md`](threejs-scene-api.md) matches the installed version), `prs` (`gh pr list`; where there is no `gh`, as on the cloud container, it says so and points at the github tools), `map` (`scape:map --stats` — only its world line and one line per landmass unless `map` is asked for by name) and `readme` (every `#`–`###` heading of the readme with its line number, so a `# ` at the start of a line inside a readme code block shows up as a heading here).

```text
brief · 3.2s

inventory   450 files · 57889 lines · 290 code, 160 test · none over 666
            largest: scripts/scape-map.ts 663 · scripts/scape-poses.ts 662 · scene/landscape/dressing.ts 661 · ...
themes      the shower and the sea, at the distance they are seen
            the pattern the frame can resolve
            ...
api digest  matches threejs-scene@0.6.2 · 74/415 exports used
open prs    gh unavailable — list open pull requests with the GitHub MCP tools
scape:map   seed 7319  world 1520m  home 196m  water -1.25m  grid 96x48  15.83x31.67 m/cell

            land 19%  above snowline 77.6%  peak 8.63m @ (9, 18)
            home/home @ (0,0)  land 19% peak 8.63m  paths 20  jetty (-26,-17)  mill (35.9,-8.1)  peat (33,-22) face 1.63m
            ridge/ridge @ (-178,128)  land 14.5% peak 6.5m  paths 12  jetty (-151,138)  mill NONE  peat NONE  pier 9m bert
            ...

readme      the design record, by section — read the one you are about to change

  three-iso  ·L1
    working on it  ·L17
      the ascii instruments  ·L48
      ...
```

everything it prints is derived from this working tree, and none of it is committed — a generated file that churns on every commit is just a second thing for every
branch to conflict on, which is the same reason `.scape/` is gitignored.

**it never fails.** step 2 orients, step 6 verifies, and a `brief` that could go red would collapse that distinction.

the line counts are *effective* lines — comments and blanks skipped, the way the lint rule counts them. that is why `config.ts` reads 535 here and 1122 in an
editor: it is mostly documentation, and it is not the file that needs splitting.

## `threejs-scene-api.md` — what the runtime already does

```sh
bun run api:digest           # regenerate after a version bump
bun run api:digest --check   # say whether it is stale, change nothing
```

every symbol the runtime exports, which subpath it comes from, and which of our files import it. **read it before writing a helper.**

**for a signature, read the runtime's own reference instead:** `node_modules/threejs-scene/llms.txt`. it ships with the package, is generated from its built type
declarations, and carries every export's real signature plus the rules that separate code which compiles from code which behaves. our digest answers *do we already
have this and do we use it*; theirs answers *what exactly does it take*. do not guess a signature when both files are on disk.

it is the one generated file that *is* committed, and the exception has a reason: everything else the brief prints changes on every commit, and this changes only
when the dependency's version does — so its diff is a review event worth having rather than noise. `--check` warns and never rewrites, because bumping the
dependency is a reviewed decision and regenerating a committed file as a side effect would hide exactly the diff worth reading. a test fails if the stamp and the
installed version disagree.

the reinvention it exists to stop was never a discipline problem. nothing in this repository said what was already available, so each run rebuilt what it could
not see — a gesture rig, a renderer bootstrap, three copies of one ribbon builder. a minority of the exports are used — the digest's header carries the count — and the rest are one read away.

---

## the fast loop, in order of cost

### `bun run scape:map` — the whole composition, as ascii

no browser, no gpu, no dependency. [`landscape/archipelago.ts`](src/scene/landscape/archipelago.ts) resolves five local surveys, projects their paths and ports, and plans the water-only route without building a vertex; this renders the combined result.

```sh
bun run scape:map                      # grid + stats
bun run scape:map --stats              # numbers only, including route/fleet safety
bun run scape:map --seed 7318          # a different valid archipelago
bun run scape:map --window 40,-20,60   # crop: cx,cz,span
bun run scape:map --w 150 --h 60       # grid size, default 96x48 (cells are ~2:1, so that keeps the world square)
bun run scape:map --layers paths,waterways,boats,buildings
bun run scape:map --set archipelago.worldSize=1800 --stats   # any dotted config path, repeatable; --seed n is --set seed=n
bun run scape:map --json               # the stats as json, for scripting (what scape:diff's structural line reads)
```

layers: `height` `creek` `paths` `track` `waterways` `boats` `buildings` (alias `steading`); all of them when `--layers` is absent, and the grid always ends with its legend. `--help` prints the flags. it exits 0 whatever the stats say — a `NONE` or a `FAILED` is read, not trapped.

the stats block is the check that catches what a still cannot — a beck that stopped tracing, an island that drowned, a pasture that never found room, a mill that lost its shoulder, footpaths that collapsed to zero, a route that crossed land or a fleet that collided. the `dyke` line is the sharpest *ratio* in it: `Nm built of Mm` says how much of the head dyke's contour actually carries stone, and the circuit half of that only moves when the terrain does — so a built length that fell while the circuit held means something else has moved onto the contour, and the wall that is no longer there is invisible in every still. the `force` lines are the sharpest case of it: the step in a beck's long profile preserves the fall of the window it was cut from, so every other figure in this readout — the wetted reach, the total fall, the mouth — is identical whether the fall is two metres deep or was never cut at all. the `shelter` line is the newest and the one a run that widens the world should read first: `lee N% of the water` is the share at or over half sheltered at the authored wind, and it has a finding at each end — under about a per cent nothing on the water reads as sheltered at any zoom, and past about a third the lees have run together and the archipelago has no weather side left. `swing` beside it is how much of the field answers to the *bearing* rather than merely to being enclosed; a swing near zero with a healthy mean is a pond. the `mole` line carries another of these — `shelters Ndeg of Mm fetch`, degrees of the landing's own horizon the breakwater now stands in the way of against the open water it was built against. it is the structure's whole claim as a number and it is invisible in every still, because a photograph of an arm shows stone in water whether the water behind it is quiet or not; an arm whose length held while its shelter fell has been moved onto the wrong hand of its bank. the `shore` line is the only one in the block about something that is not in the height field at all, and it carries the check a still cannot make: `clears the islands by Nm` is the least open water between the near toe of the far coast and the furthest corner of any terrain patch on that bearing. it is fifty metres by construction rather than by luck — a run that grows the world, moves an island or changes a patch size has moved the thing that number depends on, and a coast that has started standing in the archipelago looks perfectly fine from every bearing but one. the `bridges` line is the newest, and it is the one block here whose *refusals* carry the reading: `N/M crossings` is how many places a worn way goes into water against how many got a deck, and `left wet:` names which of the five reasons the rest were left — tidal, a dry crease, too wide, banks too uneven, or over the farm's budget. a `budget` count that climbs across runs is the path network growing legs over one stream; a `wide` count that climbs is a beck that grew. a bare `bridges NONE` on an island is not a gap either: it says that island's ways never meet its water at all, which is a different world from one that fords it. the first block is the legacy home-island shape; the landmass, waterway and boat blocks cover the full world. **read it before and after every change.**

```text
seed 7319  world 1520m  home 196m  water -1.25m  grid 96x48  15.83x31.67 m/cell

land 18.5%  above snowline 72.2%  peak 8.63m @ (9, 18)
yard (-17,-0.7) r19    track 27pts 48.8m    landRadius 44
footpaths 19 routes, 245.8m total, longest 22.3m
creek OK  head (19,23) 6.49m -> mouth (36,56) -14.3m  len 38m
beck  15.9m wetted, 8m of fall
tarn  (33,3.7) surface 2.59m  wetted r5.9m  rim 2.34m
peat  (29.3,-18.3) moor 3.34m  face 0.82m standing  ground 1.7m
pasture (24.5,3.9) r6   plots 4   ridges 5   isles 15/15 surfacing
mill (35.9,-8.1) prominence 6.85m
chapel (26.8,15.1) prominence 1.56m  46.6m from the yard
smokehouse (-8.5,-10.3) 18m up the bank
beacon (60.9,39.3) isle 5 freeboard 6.69m  reach 74.7m
croft (-66.2,-37) isle 10  freeboard 3.95m  53.9m from the harbour
causeway (52.4,32.5) isle 5  crossing 13m  crest 0.22m  covered 31% springs / 0% neaps
steading  farmhouse(-8,3) barn(-16,-14) aitta(-27,6) woodshed(-28,-7) sauna(-17,16)
landing (-26,-17)  harbour (-13,-28)
landmasses 6
home/home @ (0,0)  land 18.5% peak 8.63m  paths 19  jetty (-26,-17)  mill (35.9,-8.1)  peat (29.3,-18.3) face 0.82m
ridge/ridge @ (-178,128)  land 14.3% peak 6.5m  paths 12  jetty (-151,138)  mill NONE  peat NONE
meadow/meadow @ (178,128)  land 27% peak 5.68m  paths 16  jetty (151,126)  mill (168.2,157.5)  peat NONE
sound/sound @ (-300,-480)  land 15.5% peak 12.62m  paths 16  jetty (-362,-396)  mill (-282.7,-482.5)  peat (-337.5,-457.5) face 2.23m
fell/fell @ (300,-480)  land 13.9% peak 14.94m  paths 15  jetty (322,-393)  mill (339.3,-515.2)  peat (306.3,-442.1) face 2.19m
shield/shield @ (0,520)  land 16.5% peak 22.85m  paths 13  jetty (-50,557)  mill (17,555.9)  peat NONE
waterways 5 legs 2515.5m  connected OK  wet OK  clearance 0.55m
boats 5  separation 115.79m  conflicts 0
holms 16  12.5ha of dry ground  crowns 3.2..12.5m over the water
skerries 59 in 16 guards  widest 23.7m  lowest 0.8m over the water  nearest island 76.4m
roost 16 gates  tightest 6.1m  widest 37.9m  6.2% of the water  nearest 53.6m out  springs 0.72
seals 246 on 23/59 rocks in 13 guards  ashore 246 low / 189 high  ledges 0.21..1.4m over mean  springs ±0.4m
creels 13/70 strings, 97 pots off 6/6 harbours  water 2.67..5.73m  longest 80m  least 2.27m low / 3.07m high springs
ledges 148 birds on 5/5 headlands  4 tiers of a 7m face  band 2.28..6.06m over mean  ashore 148 midsummer / 0 midwinter
pack 1200/1709 plates  6.3..21.7m across  standing 0.61m  ice 6.7% of the world  in from freeze 0.49 to 1  up 874 midwinter / 1200 at a hard freeze / 0 midsummer  sheet 0.55  lane 9.1m
fjord sound  len 115m  sea 11.7m  sill 5.5m  basin 16.3m  head +2.8m  OVERDEEPENED
fjord fell  len 115m  sea 11.7m  sill 6m  basin 16.3m  head +3.8m  OVERDEEPENED
ice shield  (-11.1,482.9) reach 56.1m  covers 38.3% of the island  apex 21.93m  thickest 19.88m  front in 2.12m of water
dune home  crest 2.4m  ridge 8.5m inland  belt 104.8m of coast  2/15 bearings blown out  21% refused  lowest ground 0.003m
dune ridge  crest 2.03m  ridge 6.5m inland  belt 74.9m of coast  2/15 bearings blown out  35% refused  lowest ground 0.04m
dune meadow  crest 2.07m  ridge 7.5m inland  belt 84.2m of coast  6/15 bearings blown out  33% refused  lowest ground 0.025m
dune sound  crest 2.37m  ridge 10.5m inland  belt 223.7m of coast  3/12 bearings blown out  31% refused  lowest ground 0.001m
dune fell  crest 1.91m  ridge 9.5m inland  belt 209.2m of coast  5/15 bearings blown out  58% refused  lowest ground 0.004m
dune shield  crest 1.5m  ridge 9.5m inland  belt 179.8m of coast  6/15 bearings blown out  64% refused  lowest ground 0.004m
marsh ridge  mouth 152°  runs 38.9m of coast  flat 174.1m2 tidal / 140.4m2 turf  gutters 0%  the tide walks 14.5m across it  lowest turf 0.22m
marsh sound  mouth 224°  runs 122.7m of coast  flat 840.6m2 tidal / 704.4m2 turf  gutters 4.4%  the tide walks 17m across it  lowest turf 0.24m
crag home  headland 322°  lip 6.28m  face 69°  runs 45.5m of coast  low 3.23m  1 clefts  stands 5.77m over the coast  plunge 8.95m  coast 0.38
crag fell  headland 218°  lip 9.26m  face 69°  runs 102m of coast  low 3.38m  1 clefts  stands 5.14m over the coast  plunge 6.71m  coast 0.61
stack home  (57.2,-34.6)  off the 328.8° headland  crown 5.95m of a 7m lip  girth 5m  gut 9.5m of water 10.65m deep  clear 5.55m at springs  rock 0.62
stack fell  (185.1,-539.5)  off the 207.4° headland  crown 5.95m of a 7m lip  girth 5m  gut 11.75m of water 15.38m deep  clear 5.55m at springs  rock 0.79
hearths 19  lowest mouth 4.17m over the ground
windows 108  lowest pane 0.73m over the ground  facing out 108/108
storm 6/7 strikes  peak @ phase 0.3161 over fell  ridge(-193,77) 1x on -1.25m  meadow(206,141) 0x on -1.05m  sound(-336,-501) 2x on 1.72m  fell(282,-480) 3x on 7.02m  shield(-42,526) 0x on 4.01m
bow   sun 42.1° up  apex -0.1°  bearing 143.5°  cover 0.29  now 0.482  best 0.585 @ phase 0.201
moon  phase 0.184  lit 0.3  up 6.9°  lights 0  key share 0  track 1  fire 0
treeline wooded 42.2%  margin 38.2%  bare 19.6%  line 1.8..8.5m mean 5.68m
            home 48.3%/5.21m/e0.49  ridge 33.3%/4.44m/e0.61  meadow 62.5%/5.69m/e0.42  sound 61.8%/6.32m/e0.33  fell 45.7%/6.22m/e0.34  shield 21.2%/6.23m/e0.34
grazing 7/12 flocks  thinnest cover 0.72  home/outfield (32,-14) r7  home/outfield (24,23) r7  meadow/infield (158,146) r7  sound/infield (-329,-518) r7  sound/outfield (-266,-443) r7  fell/infield (311,-424) r7  fell/outfield (322,-541) r7
gulls 7/7 colonies  home/harbour (-53,-63) r24.1  home/rock (93,60) r28  ridge/harbour (-116,147) r28  meadow/harbour (103,132) r28  sound/harbour (-373,-353) r28  fell/harbour (322,-361) r13.2  shield/harbour (-98,577) r24.1
```

`dune home crest 2.4m` is the belt on the weather shore, one line per island that has one. `crest` is the metres of sand standing over the ground at the highest point of the ridge and `ridge` is how far inland of the waterline that point is — a crest that fell to nothing means the ground refused the belt everywhere, which the next number explains. `refused` is the share of the belt's own probes the *ground* turned down, and it is a siting reading rather than a fault: the reach is measured radially and a coast is not a circle, so a belt whose arc lands over a bay asks for a ridge across open water, and one on a steep weather shore asks for sand halfway up a hill. both are refused, which is why `lowest ground` is the invariant to read first — **at or under zero the belt has laid sand in the sea**, and no pose in the tour is pointed at the shore it would be on. `bearings blown out` is how many of the arc's bearings the blowout field has taken under a quarter of the crest; at zero the ridge is an unbroken embankment.

`crag home headland 322°` is the cliff on the steep shore, one line per island that got one — and the islands that got none are the first thing the block says, because a crag is refused a coast that shelves. `coast` is the gradient that won the siting search, in metres of rise per metre inland over the first ten metres of the bare coast: it has to clear `crag.steep`, and a crag whose `coast` reading moved on a run that touched neither the falloff nor the seed has been re-sited. `lip` and `low` are the highest and lowest the drawn cliff top stands over mean water along its own arc, and **they are the claim as a pair** — a cliff line whose two numbers came out equal is a sea wall rather than a headland. `face` is the steepest drawn fall on the rock above the foot, in degrees, and it is the number a screenshot cannot check: a face that quietly became a bank still draws as a dark edge from 1 520 m. `plunge` is the water off the outer edge of the platform, and at or under zero the shelf is a step in a field rather than a cliff. the invariant is silent unless it breaks: the line gains `<- the crag cut Nm out of the island` if the landform ever *lowers* ground, which it cannot do by construction and which is checked anyway, because everything ashore was sited before the rock was raised.

`stack home (57.2,-34.6)` is the pillar the sea left standing off that headland, one line per island that got one — and every line here has to have a `crag` line above it, because a stack cannot exist where a cliff does not. **`gut` is the number to read first, and it is the only one that says this is a stack at all**: it is the submerged run walked back from the foot toward the coast on the *drawn* ground, so at zero the platform has grown out to meet the pillar and what the scape is drawing is a promontory — which is indistinguishable from a stack in every still the tour or any other pose set can take. `depth` is the deepest water in that gap and `clear` is the metres the crown stands over high water at *springs*; at or under zero the rock goes under twice a month, which makes it a skerry, and there are already fifty-nine of those. `crown ... of a ...m lip` is the pair: the share is taken of the level the crag was authored to stand at, the weakness field takes up to a quarter off what gets drawn, and a crown that has reached the lip is a pillar standing over the cliff it was cut out of — the line says so. `rock` is how weak the stone was on the line the sea cut behind, 0..1, off the same field that wanders the lip and punches the clefts: a stack whose `rock` reading moved on a run that touched neither `terrain.crag.geo` nor the seed has been re-sited.

`arch home (33.8,-38.8)` is the hole the sea cut through that headland and has not yet dropped, one line per island that got one — and like the pillar above it, every line here has to have a `crag` line, because an arch is the same cliff one stage earlier. **`headroom` is the number to read first, and it is the only one that says this is an arch at all**: it is the daylight under the middle of the span at high water *springs*, and at or under zero the rock is sitting on the sea, which from every pose this scape is drawn at is the same dark shape as a boulder. `floor Nm wet` is the second half of the same question asked downward — the solve refuses a dry portal against the *bare* seabed and the shore shelving runs after that, so an arch whose hole the drawn terrain filled in is a bridge that passed its own audit, and the line says so in words. `opening` is the clear water between the legs and `Nm of rock over it` is what the span is carrying; the two together are why a `clear` much over three refuses the landform outright rather than drawing a lintel. `crown ... of a ...m lip` is the stack's pair, read the same way, except that this one has a second reading beside it: **the arch's crown has to come out under the pillar's on any headland carrying both**, because the pillar is the later stage of the same rock. `leg stands in Nm` is the drawn water under the outer leg — deeper than `arch.founded` is normal, because the knob is read off the bare bed and this is read off the ground — and `rock` is the weakness the line was cut on, which on a headland with a stack is always the *second* weakest line, never the first.

note that this is the one block in `scape:map` that reports geometry rather than ground. the arch changes no height anywhere, by construction: a height field has one surface per column of air and cannot put rock over water, so the landform is surveyed in `landscape/arch.ts`, drawn in `props/arch.ts` and merged into the steading's hero draw. which means the structural snapshot `scape:diff` compares is *supposed* to be unmoved by a run that adds one.

`marsh ridge mouth 152°` is the tidal flat at the beck's mouth, one line per island whose mouth came out on a coast the sand and the rock had not already taken — and the islands with none are half the archipelago, which is the siting rule doing its work rather than a fault. `mouth` is the bearing, and it is the channel's rather than a search's: silt is delivered, so there is nothing to find. **`the tide walks Nm across it` is the number to read first**, because it is the whole reason the landform exists: the flat's surface stands inside the spring range from end to end, so the sea covers all of it at high water and leaves all of it at low, and this is how far apart those two shores are. under ten metres and the marsh has stopped being flat — the shore the tide poses are taken on shelves at about a metre in four, which 0.4 m of rise walks under two metres, and that was the most any coast in this scape could show before there was a marsh in it. `flat` is the area between low and high springs against the area standing high enough to carry turf, and `gutters` is the share the drainage creeks have cut. `lowest turf` is the invariant, and it is the dune belt's `lowest ground` read from the other end: **at or under `saltings.sward` it is a sward growing in the sea**, and no pose in the tour is pointed at the coast it would be on.

`moon phase 0.184` is the moonlight line, and it is here because every way that system goes quiet looks the same in a still. the moon is a body on an arc, so half of every month it is under the sea at the hour a pose asks for, and a night with no moon up photographs exactly like a night with `daylight.moonStrength` at zero. `up` is its elevation at the parked hour, `lit` the share of the disc the month has left, `lights` the two of them through the astronomical-twilight gate, and **`key share` is the one to read**: how much of the key light the moon has taken, which is how far round the shadows have swung from the bearing the sun set on. the line names both silences — `<- under the sea at this hour` and `<- the moon is up and lighting nothing: moonStrength is at zero` — and a dark night with neither note on it is one the sun has not finished leaving. **`track` and `fire` are the same question asked of the water**, and they are the only reading either half of the night sea has: `track` is the specular budget the key light has on it — 0.41 on the tour's night clock, 1 at any daylight hour, 0 with no moon up — and `fire` is how hard the broken water burns, which is the *complement* of it. a night with a bright track has no fire in it and a new-moon night is all fire and no track, so the two columns summing to more than one is a bug in the coupling rather than a brighter sea.

`bow sun 42.1° up` is the rainbow line, and it is here for the reason the storm line is: the arc is only out on the *edges* of a shower, so the phase the config is parked on decides whether a still has one in it at all. `now` is the bow at that phase and `best` is the brightest the whole front ever gets — a `best` of 0 is the finding, because it means no instant of any front on this coast has a bow in it, and the causes are all silent ones: the sun over 51° all day, `weather.rain` at zero, or a week cold enough that everything falling is snow. `apex` is the geometry — 42° less the sun's own elevation, which is how far the top of the inner arc stands over the sea — and it goes *negative* in the middle of a summer day, which is not a fault: it is the hours this coast keeps its outer bow and loses its inner one, and it is why the module gates on 51° rather than 42°. `bearing` is where to look, opposite the sun.

`wreck (-60.1,-56.3) isle 11 freeboard 0.45m` is the hull out on the ring, and it is the one reading in this block that runs the *opposite* way from the line above it. the beacon's freeboard is meant to be large and this one is meant to be small: the search takes the **lowest** qualifying rock on the argument that a rock nobody can see is the rock that catches boats, so **a freeboard that has climbed is the finding** — she has been moved onto a rock a helmsman would have kept off, and in a still that is a hull on a rock either way. `bed Nm of fall` is the second reading: it is the worst the ledge drops away under her bearing, and one that has grown is a hull bridging a hollow rather than aground along her keel. `turn 0deg` says she is still lying on the line she was driven in on; a turn that has gone to the edge of the sweep is a wreck lying square along a skerry, which reads as a boat somebody moored. `wreck NONE` is a real answer and the ordinary one on five of the six islands — only the home island has a ring of rocks at all.

`shoal home (50.1,-14.4) runs 310° for 240m` is the drowned bank trailing off that island's downdrift flank, one line per island the sound leaves room for. **`shelf Nm2` is the reading, and it is the only one that says whether the bank can be seen at all** — it is the area of the bank's own footprint standing in less than `MAX_DEPTH` of water, measured off the composite field rather than off the profile, so anything else that has raised the same ground is in it too. a `shelf` that has collapsed is a bank built under the mask's saturation: still in the field, still in the ferry grid, still on this line, and invisible in every capture ever taken of it. `Nm at low springs` is the other invariant and it runs the other way: **at or under zero the crest dries**, and a bank that dries is an islet, which is a thing nothing in this scape draws — the survey refuses that rather than clamping it, so the line should never show it. `cut short by the sound` says the island opposite took the reach rather than the drift running out, and `shoal ridge NONE` is the refusal, which on this seed is one island in six.

`chapel NONE` is the same kind of answer with an extra clause: a chapel needs a rise *and* a rise inside `chapel.reach` metres of its own yard, so an island whose only knolls are out on a headland gets no church rather than one nobody walks to. the line carries the distance from the yard beside the prominence for that reason — a chapel that moved on a run which touched neither `chapel.prominence` nor `chapel.reach` is a finding, and so is one whose `from the yard` crept toward the reach.

`tarn NONE` is that answer for standing water. a pool is *sited* rather than traced — the search takes the flattest upland the holding has not already claimed, and the surface it draws is the lowest point of that rim, because that is the first place the water would run out over. so an island whose spare ground is all hillside gets no pool, and the ridge is exactly that island. the two numbers beside the position are the finding: `wetted` is how far the water actually reaches once the basin is cut, measured against the same field the bank occludes the sheet with, and `rim` is the relief the search settled for. `wetted r0m` on an island that still reports a tarn means a basin that stopped holding water — invisible in every still, because the sheet is drawn to the full radius either way and simply disappears behind its own bank.

`peat NONE` is that answer for the turf cutting, and it is the pool's search with its bribe reversed: flat, *low* and off everything the farm has taken. three of the six holdings have no low ground level enough along an eleven-metre face, and loosening `peat.spread` until they did would be cutting a peat bank into a hillside. the finding is `face ... standing` — the drop actually left at the face, measured on the carved ground. the carve takes a constant depth below whatever the moor was doing, so it guarantees at least `peat.depth` there: a reading *below* the configured depth is a bug rather than a siting outcome, and a reading far above it says the working is on ground steeper than it looks. a cutting whose face went flat is a rectangle of dark paint on an untouched hillside — identical from every pose, and invisible in every still the tour takes.

`hail now 0.412  peak 0.413  best 0.75` is the hail line, and it is here because **every way this system goes quiet looks the same in a still, and there are four of them.** the pulse is about nine per cent of the front, so a capture taken at any other phase is a frame with no stones in it — identical to a frame with `weather.hail` at zero, identical to a midwinter where the column is cold the whole way down and delivers snow instead, and identical to a frame the cell simply is not standing over. a picture separates none of those. `now` is the parked instant and is *allowed* to be zero; `peak` is the hardest this week's fronts ever hail and `best` is the hardest any week does, and **a `best` of zero is the finding** — no instant of any front in any season of this scape has a stone in it. `lead` is the claim as a number: how far ahead of the rain's own peak the stones come, resolved off `showerAmount` rather than written down, and at or under zero it is hail falling with the heaviest rain, which is the one shape a hail shower does not have and photographs as a perfectly reasonable white squall. `cell Nm of Mm` is the world-sized half — a cell as wide as the archipelago has no edge in any frame, and the edge is the whole reason the shower is a patch rather than a weather setting. `travels` is how far that edge moves over the pulse.

`roost NONE` is a real answer too, and it is the switch's own: the search wants a channel narrower than `roost.gate` *with a way out of both ends*, so an archipelago whose sounds are all wide gets no races rather than a race up every cove. the two findings in the line are `gates` — a count, and therefore an outcome rather than a setting, so a retune that quietly halved the number of races is invisible in every still but obvious here — and `% of the water`, which is what moves when `roost.spread` or `roost.gate` is turned. past about a tenth of the water the gates have run into one another and what is drawn is a wash over the whole inshore sea; the line says so in words when it happens.

`beacon NONE` is the same kind of answer: the light goes on the *outermost* islet in the ring that is broad enough for masonry and has eight dry bearings at its footing, so an archipelago whose skerries are all too small gets no lighthouse. a beacon that moved isle on a run that did not touch `beacon.minRock`, `beacon.freeboard` or `terrain.isles` is a finding.

`causeway NONE` is that answer for the crossing out to the nearest rock, and it is the only search in the block that is run *after* the boats: the bar has to keep `causeway.clear` metres off the landing and the harbour, so those are settled against the island as it is and the crossing is told to miss them. the finding is the pair at the end of the line. `covered N% springs / M% neaps` is the share of a semidiurnal cycle the sea stands over the lowest point of the bar at each end of the month, and it is what says which of three things the scape has: `0% / 0%` is a mole, anything at neaps is a ford, and springs-only is a causeway. the crossing is a strip two metres wide seen from two hundred, so no still can tell those apart — they are separated by a couple of centimetres of `causeway.crest` against `tide.range`, and this line is the only place the difference is legible.

`fjord <id>` is one line per island with an inlet cut into it, and it is four depths rather than a position because the landform's whole claim is a *relation* between them: the sea outside the mouth, the sill across it, the basin behind it, and how far the valley floor at the head stands over the water. `OVERDEEPENED` means the basin is deeper than the sea it opens into, which is what separates a fjord from a bay. none of it can be read from a still — the depth channel of the bathymetry mask saturates a few metres down and paints all three the same blue — so a run that retunes the falloff, the shore shelving or `seabedDrop` and quietly drowns a sill has this line and nothing else. it is measured off the island's *own* field, not the composite one: the guard answers with the seabed wherever it has no rock, so the composite is floored nine metres down and cannot see a trench.

`ice <id>` is one line per island that keeps an ice cap, and it exists for the fjord line's reason turned over: an inlet's claim is three depths a picture cannot separate, and a cap's is a *thickness* a picture cannot see at all. white ground on top of an island is white ground whether it is twenty metres of ice or a hill with snow on it. `covers` is the share of the island's dry ground under the dome, `apex` how high the ice surface stands over the water, `thickest` the most ice over rock anywhere — measured by surveying the island a second time with `crown: 0`, because by the time anything can be sampled the ice *is* the ground — and `front` how deep the water is where the ice ends, which is `ends ashore` on a cap that never reaches the sea. a run that retunes the falloff, the shelving or `seabedDrop` and quietly leaves the cap floating has this line and nothing else.

`gulls 7/7 colonies` is the flock line, and the two numbers are the finding: the second is what the islands *offered* — one landing each, plus an outer rock where a light was built — and the first is how many of those found open water wide enough to fit a whole ring over. `6/7` on a run that did not touch `birds.spread`, the coastline or the landings means a bank closed up. this is here rather than in a screenshot because a flock is four pixels wide at the default pose.

`seals 246 on 23/59 rocks` is the haul-out line, and it carries two findings rather than one because a colony can fail in two unrelated ways. `23/59` is the **search**: how many of the guard's rocks are between `haulout.sill` and `haulout.reach` and wide enough for `haulout.stone`. `NONE` there is a sill and a reach that no longer straddle the freeboard the chains deal, and no picture would say so. `ashore 246 low / 189 high` is the **siting**: the same colony at the two ends of a spring tide, and `<- the tide never reaches the colony` when the pair is equal — animals dealt so far up their rocks that the sea has stopped mattering to them, which draws exactly like a working haul-out at any single hour. the line reports the desktop budget whatever tier is running, because a number that changed with the box would be useless for comparing two runs.

`storm 6/7 strikes` is the lightning line, and it is here because a still cannot see this system at all: a strike is somewhere for two thirds of a second in seven minutes, so almost every frame of the scape is a frame of a coast with no storm in it. the second number is the whole comb the seed planned and the first is how many of them `storm.rate` lets through — `NO STRIKES` is a front with no lightning in it, which is a legitimate setting and a silent regression if nobody asked for it. `peak @ phase` is the instant the `storm` poses are aimed at, asked for the same way the capture harness asks so the two can never describe different frames. the per-site counts are the second finding: every strike on one island is a hash that stopped spreading, and the line says so. the metres are what each fork stands on — a site out over open water reads as the waterline, which is a bolt striking the sea and is fine.

`cart 97.7m round worked 71% of the year` is the hand cart's line, and every number in it is invisible in a still. **`worked` is the one to read**: it is the share of the year the round fits inside the daylight there is, walked a week at a time, and it is the only field that catches the system going silent. a reach retuned down, a track that grew with the island, a latitude pushed north — any of the three shuts the road, and all three leave a scape that builds, lints, typechecks and photographs exactly as it did, because the empty frame is also the correct midwinter frame. `NONE` with a round beside it is the hard refusal: no day of this year is long enough for that road. `window` is today's share of the day and `loads` how many out-and-backs it will take; `Nm out, on the road` / `standing` / `in today` is where the cart actually is at the hour the config is parked on, which is what makes a still explicable rather than surprising. the per-island summary carries `cart <round>m <worked>%` for the same reason the fence carries `drifts`.

`hearths 10  lowest mouth 5.5m over the ground` is the chimney line, and `lowest` is the whole check: two stacks a holding, and the tightest clearance between any mouth and the ground under it. a building is levelled onto the *highest* ground beneath its footprint while its chimney stands 2.6 m off the middle of that footprint, so on a slope the two are measured against different heights — anything under about three metres means a stack has been placed against a floor it does not stand on, and the map says so in the line. here rather than in a still because a plume is three pixels at the default pose.

`windows 65  lowest pane 1.9m over the ground  facing out 65/65` is the lamplight line, and it carries two checks. `lowest` is the chimney check from the other end of the building — a pane is inside a room, so anything under about half a metre means a window has been placed against a floor it does not stand on. `facing out` is the sign check, and the more valuable of the two: it counts the panes whose outward bearing points away from their own building's placed centre. anything short of the full count is a lamp lit on the *inside* of the wall it belongs to, which the building's own geometry hides — and from the default pose that is indistinguishable from the lamps not working at all.

`mill NONE` is a valid answer and not a failure — an island with nowhere level and exposed enough for a trestle does not get one. what would be a finding is a mill *appearing* or *moving* on a run that did not touch the siting rules, because everything the search reads is either the ground or something the farm already claimed.

### `bun run scape:link` — do the programs compile

```sh
bun run scape:link                 # mobile
bun run scape:link --tier desktop  # the six-tap ground, the post chain
```

a shader that fails to compile throws nothing: the page is never ready and the studio waits out its whole budget before it reports a timeout with no line in it. this opens the page at 320×200 with `compileShader` hooked and leaves on the first answer: `linked  mobile  12s`, or the log with the source round the failing line, and exit 1. run it after any edit to injected glsl, before the first look. the usual error is a uniform declared twice, or declared under `USE_COLOR_ALPHA` and read outside it.

### `bun run scape:bench` — the first load's cpu, without a browser

```sh
bun run scape:bench                    # mobile tier
bun run scape:bench --tier ultra       # the heaviest dressing: minimal | mobile | desktop | ultra
bun --cpu-prof scripts/scape-bench.ts  # where the time goes, as a .cpuprofile
```

```text
mobile  survey … ms  terrain … ms  dressing … ms  fingerprint <instances> instances <checksum>
```

builds what the page builds before its first frame — `surveyArchipelago`, `createArchipelagoTerrain` at the tier's segments, `createDressing` — and times each, then sums every instanced matrix into one **fingerprint**. that line is the proof a build-time optimisation needs: run it on main and on the branch, and if the fingerprints differ the change moved the world, whatever it claimed. `scape:map --stats` is the same check for the survey alone. the timings are one cold run on a shared box; read them as a ratio between two runs, not as a number. the skill `scape-perf` has the levers.

### `bun run prop:map` — one prop, as ascii

the same bargain one scale down. builds exactly one geometry and draws it through the runtime's z-buffered ascii rasteriser (`rasterizeAscii` from `threejs-scene/modules/assets`). **use this instead of a screenshot when you touch a prop builder.**

```sh
bun run prop:map farmhouse                 # the play angle
bun run prop:map farmhouse --view right    # the angle you can measure from
bun run prop:map barn --view front,right   # stacked
bun run prop:map farmhouse --audit         # palette entry by height band
bun run prop:map --all --cols 48           # the whole roster
bun run prop:map --list                    # names only
bun run prop:watch farmhouse               # re-render on save
```

views: `front` `back` `right` `left` `top` `iso` (default `iso`). flags: `--cols` (default 96, clamped to 16–400), `--cell` (terminal cell height over width, default 2), `--seed` (build seed, default 11), `--all`, `--list`, `--help`. several names in one call draw one after another; an unknown name prints the usage and exits 1 (`--list` is the roster). `prop:watch` is the same script under `bun --watch`, so it reruns on a save of anything it imports.

`--audit` names the palette entry every baked facet came from and the height band it covers, so *"does `faluDark` appear above the roofline"* is one line of output. two things to know: the match is done in **linear** colour (three bakes the colour attribute out of srgb, and that is a power curve, not a scale — matched in srgb the rust chimney lands in the falu bucket); and the greys — granite, shingle, iron, trim — are near-collinear, so read them as one family.

### `bun run prop:audit` — every prop, reviewed

```sh
bun run prop:audit       # one report per prop, then "N props with notes"
```

builds each prop in [`PROPS`](src/scene/props/index.ts) at one fixed seed, wraps it in a `Prop` and runs the runtime's `reviewProp` over it — floating, detached, buried, heavy. **advisory**: notes never fail it, because a floating cloud is right and a floating chair is not and only the author knows which this is. it exits 1 only when a prop throws while building, which is therefore the only way the gate's `prop:audit` stage goes red. the base-height and scale checks that *are* enforced live in [`props.test.ts`](src/scene/props/props.test.ts) — see `reviewProp` under [also available, unused here](#also-available-unused-here) for why the rest of the review is not a test.

### `/props.html` — the prop viewer

its own vite entry importing the roster and nothing else from the scene, so it stays loadable exactly when the terrain or the post chain is what is broken.

```sh
bun run dev     # then open /props.html
```

- **bare** — a contact sheet of the whole roster, grouped `placed by hand` / `scattered`, captioned with triangle count and metres, filterable. cards flag any prop whose base is off `y = 0`.
- **`?prop=<name>&seed=<n>`** — four orthographic viewports (top / front / left / iso) with grids, wireframe and bounds.

both are real urls. `esc` returns to the sheet, `1`–`4` solo a pane, `0` restores, `f` frames, `g`/`x`/`w`/`b` toggle grid, axes, wire and bounds.

### `bun run studio` — a warm browser

```sh
bun run studio serve                                  # background, once; "studio ready on :4199"
bun run studio shot --poses tour [--census]           # .scape/studio/<pose>.png + draws/tris
bun run studio shot --zoom 12 --set camera.focusX=-12 --name yard
bun run studio shot --set archipelago.worldSize=1800 --rebuild
bun run studio shot --tier desktop
bun run studio shot --hide sun-shafts,cloud- --name bare  # the same look without those meshes
bun run studio probe 0.5 0.2                          # which meshes are under that point of the frame
bun run studio eval "scape.census(300)"               # any expression in the page, the bridge in scope
bun run studio census | status | stop
```

| command | does |
| --- | --- |
| `serve [--gpu]` | the daemon: vite dev on :4175, one 800×500 chromium page (swiftshader unless `--gpu`), a control server on :4199 (`$SCAPE_STUDIO_PORT`). run it in the background and wait for `studio ready` |
| `shot` | one look per pose. `--poses <set>` (any `scape:shot` set, or comma-separated `tour` pose names) or `--rot` `--zoom` `--time` `--season` `--name`; `--set a.b=1` (repeatable), `--hide name,name` (substring of the object name), `--rebuild` (for build-time knobs), `--tier` (reopens the page), `--frames 4` (drawn frames before the shutter), `--census` (the top twelve rows under the line). lands in `.scape/studio/<name>.png` |
| `census` | the renderer's counters and the forty heaviest rows: name, kind, draws, instances, triangles |
| `probe x y` | the named meshes under that point of the last look (0..1 from the top left, default the middle), nearest first; `(sky)` for none |
| `eval <js>` | any expression in the page, `scape` (the bridge) in scope, answered as json |
| `status` / `stop` | is it up, at which tier and url / shut down the browser, vite and the daemon. no command at all is `status` |

no `--size`, `--skip`, `--ratio`, `--aa` or `--post` here: the page is opened once, so those belong to `scape:shot`. `--hide` is the live substitute for `--skip`. a look has 180 s to come ready; a page error before the scene mounts fails the look at once with the message. looks are queued — the page is one camera — and any client call with no daemon up exits 2 and says to start one.

[`scripts/scape-studio.ts`](scripts/scape-studio.ts) keeps one chromium page open on vite's dev server (port 4175) and drives it through `?bridge` ([`src/bridge.ts`](src/bridge.ts)): `scape.write(path, value)`, `read(path)`, `reset()`, `rebuild()`, `drawn()`, `census(limit)`, `info()`, `hide(names)`, `probe(x, y)`, `find(name)` — the last is for `eval` to read one mesh's own state. **to find what paints something, `probe` the point, then `--hide` the suspects** — it is how the white tick field and the white decals over the wide sea were traced to the sun shafts and the whitecaps in one run, where reading screenshots had not. `census` counts points, lines and sprites too. every look resets to the opening config (`STILL` applied), applies the pose and the `--set`s, waits a few drawn frames and photographs. the page follows source edits by itself (vite reload), so the loop is edit → look. `camera.focusX/focusZ/viewSize/rotation` are live knobs now — the camera snaps to a change in them — which is what lets a look move the camera without a reload. the full how-to is the `scape-studio` skill in `.claude/skills/`.

### `bun run scape:shot` — a still

```sh
bun run scape:shot                                  # one frame, default pose
bun run scape:shot --poses tour                     # 6 frames, one browser launch
bun run scape:shot --poses beacon                   # the light, 4 headings, at night
bun run scape:shot --poses coast                    # the shoreline, 4 frames, weather side and lee
bun run scape:shot --poses steading                 # the farmyard, 4 frames, summer/winter/night/evening
bun run scape:shot --poses guard                    # the rocks in the open sea, 4 frames
bun run scape:shot --poses window                   # one farmhouse wall, 2 frames: the glass by day, the lamp at dusk
bun run scape:shot --poses chapel                   # the church and its yard, 4 frames
bun run scape:shot --poses grazing                  # the flocks on the rough ground, 3 frames
bun run scape:shot --poses shallows                 # the light on the bottom, 4 frames
bun run scape:shot --poses beck                     # the water in the channel, 4 frames
bun run scape:shot --poses force                    # the fall the beck goes over, 4 frames
bun run scape:shot --poses smokehouse               # the hut above the harbour, 3 frames
bun run scape:shot --poses shieling                 # the hut on the summer grazing, 3 frames
bun run scape:shot --poses howe                     # the barrow, the sightline that sited it, and the island with none, 3 frames
bun run scape:shot --poses watermill                # the mill on the beck, its lade and its winter, 4 frames
bun run scape:shot --poses croft                    # the holding out on the islets, 3 frames
bun run scape:shot --poses wreck                    # the hull on the low rock, 4 frames
bun run scape:shot --poses shoal                    # the banks in the sound, and the tide over them, 4 frames
bun run scape:shot --poses swell                    # the sea's own shape: the bank it stands up over, the fan at both ends, and the wind turned a quarter, 6 frames
bun run scape:shot --poses tide                     # the sea at both ends of its swing, 3 frames
bun run scape:shot --poses fjord                    # the drowned valley in the sound, 5 frames, and the fell's inlet
bun run scape:shot --poses aspect                   # two sides of one hill, 4 frames
bun run scape:shot --poses tarn                     # the pool on the high ground, 4 frames
bun run scape:shot --poses peat                     # the turf cutting on the moor, 3 frames
bun run scape:shot --poses storm                    # the lightning on the far islands, 4 frames
bun run scape:shot --poses causeway                 # the bar out to the nearest rock, 3 frames, covered and dry
bun run scape:shot --poses ice                      # the cap on the northern island, 3 frames
bun run scape:shot --poses bow                      # the rainbow, 4 frames, three heights of sun
bun run scape:shot --poses halo                     # the ring round the sun, 5 frames, in the weeks that hold one
bun run scape:shot --poses haulout                  # the seals on the guard, 4 frames, low water and high
bun run scape:shot --poses wood                     # the treeline on two hillsides, 3 frames
bun run scape:shot --poses dune                     # the blown sand on the weather shore, 4 frames, near, the lee and the winter
bun run scape:shot --poses crag                     # the cliff on the steep shore, 4 frames, near, from the sea and bare
bun run scape:shot --poses stack                    # the pillar off that headland, 4 frames, near, from the sea and bare
bun run scape:shot --poses arch                     # the hole the sea cut through it, 4 frames, near, its reach and none
bun run scape:shot --poses saltings                 # the tidal flat on the sound, 4 frames, low water, high, near and bare
bun run scape:shot --poses pier                     # the trestle out to deep water, 3 frames, and a coast without one
bun run scape:shot --poses weir                     # the fish trap on the flat, 4 frames, low water and high
bun run scape:shot --poses creel                    # the gear on the ground, 5 frames, low water, high water and in a blow
bun run scape:shot --poses drift                    # where the wind put the winter, 4 frames, with the swing and without
bun run scape:shot --poses fence                    # the snow fence and the road behind it, 4 frames, with the fence and without
bun run scape:shot --poses mole                     # the breakwater and the landing it shelters, 4 frames, with the arm and without
bun run scape:shot --poses dyke                     # the wall between the farm and the hill, 4 frames, with the wall and without
bun run scape:shot --poses moon                     # the farm by moonlight, 4 frames, with the moon, without it, and at a new one
bun run scape:shot --poses nightsea                 # the sound after dark, 5 frames, the moon track and the fire in the surf
bun run scape:shot --poses shore                    # the lights of the places on the far coast, 4 frames
bun run scape:shot --poses blow                     # the sea getting up, 5 frames, a blow, a light air, a gale, a lee, and switched off
bun run scape:shot --poses shade                    # the cloud shadow, 5 frames, with it, without it, under a clear sky, low sun and at night
bun run scape:shot --poses haar                     # the night fog bank, 5 frames, near and far, switched off, blown away and at noon
bun run scape:shot --poses shafts                   # the beams under the deck, 6 frames, near and far, a low sun, switched off, a clear sky and an overcast
bun run scape:shot --poses ledge                    # the birds on the headland, 4 frames, midsummer, midwinter and a bare cliff
bun run scape:shot --poses wheel                    # the flock off the headland, 4 frames, midsummer, close, midwinter and a colony that never flies
                                                    #   (the set pins its own tier: `birdCount` is 0 on mobile, which every capture defaults to)
bun run scape:shot --poses swash                    # the band the sea wets, 5 frames, a beach, a crag, a blow, half a swell on, and switched off
bun run scape:shot --poses lee                      # the lee the land throws, 4 frames, the harbour, the switch at zero, the wind veered, and a blow
bun run scape:shot --poses pack                     # the ice on the sound, 6 frames, shut, half in, switched off and in summer
bun run scape:shot --poses roost                    # the race in the narrows, 6 frames, running, slack, switched off and in a calm
bun run scape:shot --poses hail                     # the stones and the cell they fall in, 8 frames, switched off, in rain, in winter and in a blow
bun run scape:shot --poses cart                     # the cart on the track, 5 frames, four hours of a summer day and one midwinter with no cart in it
bun run scape:shot --poses crossing                 # the decks over the water, 5 frames, three islands, three sizes, and one from under the deck at the ebb
bun run scape:shot --poses rigs                     # the plough pattern on the infield, 6 frames, four fields and one, a low sun and a high one, the turn and the snow
bun run scape:shot --poses rotation                 # the course each field is in, 6 frames, the three courses one each and the ley beside the corn, dry, through the year
bun run scape:shot --poses sea                      # the sea at the swell's own scale (150–400 m): the mirror, the ripple and the spits, with a flat-swell control
bun run scape:shot --poses hjell                    # the drying racks above the harbour, 4 frames, loaded, bare, pulled back, and under snow
bun run scape:shot --poses kiln                     # the lime kiln on the brae, 4 frames, burning, cold, pulled back, and with the wind put back
bun run scape:shot --rot 30 --zoom 12 --time 0.02
bun run scape:shot --tier ultra --set look.lens=0
bun run scape:shot --skip post                      # drop the optical chain
bun run scape:shot --poses quick                    # one default frame, the cheapest named set
bun run scape:shot --poses near,night               # tour poses by name, comma-separated
```

[`scape-poses.ts`](scripts/scape-poses.ts)'s `TOURS` is the list of sets, not `--help`: the usage text names only some of them. a comma list is looked up **in `tour` only** — any other name, or a misspelt one, silently becomes a default pose saved under that name, so `--poses crag-near` is a still of the default frame called `crag-near.png`.

| flag | default | does |
| --- | --- | --- |
| `--poses <set>` | — | a named set, or `tour` poses by name |
| `--name` `--rot` `--zoom` `--time` `--season` | `shot`, the config's | one ad-hoc pose: file name, camera yaw, view size (tilt follows zoom), day 0..1, year 0..1 |
| `--tier` | `mobile`, or the pose's own | pinned, never detected |
| `--set a.b=1` | — | any dotted config path, repeatable, applied after the pose's own |
| `--skip a,b` | the pose's own | leave whole families out (`SCAPE_FAMILIES` in [`audit.ts`](src/scene/audit.ts)) |
| `--ratio` `--aa 0\|1` `--post 0\|1` | `1`, the tier's | pixel ratio, antialias, optical chain — the `?ratio=`/`?aa=`/`?post=` overrides. not in `--help` |
| `--size WxH` | `800x500` | viewport |
| `--frames` | `40` | drawn frames before the shutter |
| `--gpu` | off | real adapter instead of swiftshader: fast, noisy, never diff it |
| `--no-still` | off | let the clocks run (drops `STILL` and `?camera=fresh`); never diff it |
| `--clock` | off | fake the browser clock as well — slower, rarely needed |
| `--chrome` | off | leave the overlay, card and frame counter in the picture |
| `--dist <dir>` / `--port` | dev server, `4174` | serve a built directory with `vite preview` instead; a server already on the port is used and left alone |
| `--out` | `.scape/shots` | where `<pose>.png` lands |

exits 1 if any pose never came `ready` or logged a page error; the first three errors print under the table.

`tour` is `default`, `near`, `far`, `noon`, `night`, `winter`. `night` pins a week as well as an hour, because the sun runs a seasonal arc and the config opens at a midsummer that has no night in it. every capture prints a line before anything opens the image, and most runs need only that line:

`roost` is the set for the tide race, and it exists because the tour genuinely cannot see the system rather than because nobody pointed a camera at it. this archipelago's gates are six to forty metres wide in a world 1520 m across, so at the tour's 1400 m frames a race is a handful of pixels under the haze and five of the six poses come back `same` with the effect drawing correctly. six frames, on the trick `tide` invented — hold the hour and turn the water underneath it, because two frames at two hours of one day differ by the light as well and the light is the larger signal. `tide.spring=0` is a flat month at the full range, which puts the stream at its own maximum without moving the week; `tide.lag=5.664` is high water at the same instant, which is slack. `roost` is the 23 m strait between the home island's northern shore and the islet off it; `roost-slack` is the claim, and has to come back as smooth as the sound around it; `roost-none` is `roost.strength=0`, the switch; `roost-calm` is `water.whitecap=0`, the one frame where the race is the only white water in the picture, because the caps are the larger signal at every zoom; `roost-guard` is a lane through an outer skerry chain with no land in the frame to read the water against; and `roost-sound` is four gates at 200 m. reach for it whenever the change touches `roost.*`, `tide.*`, the bathymetry mask, the coast warp, or anything that moves the islets around the home island.

`cart` is the set for the hand cart on the track, and it is the usual small-subject argument plus one frame that is a claim about *nothing being there*. the cart and the person pulling it are one merged prop 3.46 m long and 1.71 m tall, in a tour whose closest pose frames ten metres of farmyard facing the other way — so `cart` is the home island's road at a view size of 25, at the config's own hour, and `cart-near` is 18 — the only frame in the repository where the shafts, the load and the figure between them are resolvable. **`zoom` is `camera.viewSize` and the tilt is derived from it**, so a pulled-back frame sees far more ground than its extent suggests: at 60 the whole 196 m island is in shot and the cart is four pixels. `cart-near` also names `time: 0.46` rather than taking the default, because at this azimuth the road runs nearly square away from the eye and a cart going away projects its carter up the screen onto its own load; 0.46 is the homeward leg, coming toward the camera. `cart-dawn` and `cart-dusk` are the two ends of the working day on the same six metres of track at 0.21 and 0.79, outbound at one and homeward at the other, which is what says the window is centred on the sun rather than authored — a few metres out from the door rather than at it, because the cart stands at the farmyard door at the boundary phases and the farmhouse is between that spot and this camera. `cart-winter` is the empty one: at 68° the midwinter day length is exactly zero, the window shuts, and the road has to come back bare — which is the only claim in this set that would stop being true *silently*, because a system that has stopped drawing anything photographs identically to a system that is correctly out of season. nothing here is in `STILL` and nothing needs to be: the cart integrates no rate of its own, so `daylight.speed=0` holds it wherever the pose's hour puts it. reach for it whenever the change touches `carter.*`, `cartRuts.*`, `buildTrack` in [`layout.ts`](src/scene/landscape/layout.ts), `daylight.latitude`, or anything that moves a yard or a shoreline.

`hail` is the set for the stones, and it is two claims rather than one. the first is about **when**: hail arrives on the squall's leading flank and is over before the rain is at its hardest, which is a statement about two instants of one front and needs two frames to make. so the set asks `weather.ts` for `HAIL_CENTRE` rather than writing a decimal down — the pulse is a twentieth of the cycle, and a phase copied into a pose file would go stale the moment a run reshaped a band, *silently*, photographing an empty sky and reporting `same`. the second claim is about **where**: the fall is one cell about 334 m across in a world of 1 520, so it has an edge, and an edge is only in the picture at a frame wide enough to hold both sides of it. eight frames. `hail` is the home island at 520 m with the cell centred on it, which is the only framing that holds the stones *and* the dry water beyond them; `hail-far` is the whole archipelago, where the shower is a patch on one sound; `hail-near` is 60 m, the only frame in which a stone is an object rather than grain. `hail-crossed` is the pair to `hail` and says the cell *travels* rather than fading where it stands — a little past half way through the same pulse, about a hundred and forty metres downwind and still falling at most of its rate. then three controls: `hail-none` is the switch at `weather.hail=0` and must be identical to the reference build; `hail-rain` is the same front a tenth of a cycle later, the heaviest rain it has and not a stone in it, which is the lead stated as a picture; `hail-winter` is the year's own silence, a midwinter where the column is cold the whole way down and delivers snow instead. `hail-blow` is the half no other frame can reach — `STILL` zeroes `wind.strength`, and the most legible difference between the two falls is that a gust lays the rain over at 0.42 m per metre fallen and takes a quarter of that out of the stones. reach for it whenever the change touches `weather.hail`, `weather.hailCell`, [`fall-column.ts`](src/scene/fall-column.ts), the rain, or anything that resizes a mark against the view.

`ice` is the set for the cap, and it exists for the reason `beacon` and `peat` do: the cap is 520 m north of the world origin every tour pose is aimed at, so `default` and `far` render a dome a hundred metres across as a white thumbprint. three frames — `ice` is the whole island at a 200 m view, and it is also the claim, because the config opens at midsummer and this is therefore the week every other white thing in the archipelago has gone; `ice-front` drops onto the seaward side at 90 m, the only frame that shows the ice *ending* in water rather than on a hillside; `ice-winter` is the control, where the lying snow reaches the same white down to the shore and the dome still has to read as a shape. reach for it whenever the change touches `terrain.icecap.*`, the terrain paint, or anything that scatters on ground.

`pier` is the set for the trestle, and it carries its own control. a pier here is nine metres of two-and-a-half-metre deck standing a metre over the water, which at the tour's default 1400 m frame is a hairline and at `near`'s ten metres is inside the farmyard on the wrong side of the island; the one set already aimed at this ground, `smokehouse`'s `harbour` frame, looks up the bank away from the water — and it is on an island that has no pier at all. three frames: `pier` close on the ridge island's run — the bents, the cut of the piles, the bollards and the ladder — `pier-reach` back to 62 m so the boathouse, the trestle beside it and the open water it walks into are in one frame, and `pier-none` on the home island's harbour at that same view, which is the control. half of what the pier decides is which coasts *cannot* have one, and a set with no refusal in it cannot show that. reach for it whenever the change touches `pier.*`, the harbour's own arrangement in [`landing.ts`](src/scene/landscape/landing.ts), the coast warp, or the depth the falloff drops to.

`weir` is the set for the fish trap, and it needs two hours for a reason no other structure in the settlement has: the weir is the only thing here that is *not there all day*. twenty metres of wall standing a third of a metre over the bed is a hairline at the tour's 1400 m frame, and the claim the landform makes is the difference between two states of the sea rather than anything in one picture. four frames, on the home island's harbour flat — the one coast in the archipelago that has one: `weir-low` is the trap working, the flat drained and the leader and the ring standing clear of it; `weir-high` is the identical frame with the sea over the top of it, and the pair is the claim — a wall the tide never covered, or one that never showed at all, is two identical pictures. `weir-reach` pulls back to 46 m for the siting, with the boathouse, the bank and the whole course in one frame, and `weir-none` is that same view over the ridge island's harbour, the coast that gets a pier instead. the two hours are the haul-out's own, solved rather than chosen. reach for it whenever the change touches `weir.*`, `tide.range`, the harbour's own arrangement in [`landing.ts`](src/scene/landscape/landing.ts), the shore shelving or the falloff.

`creel` is the set for the fishery, and it needs the same two hours for the same reason `haulout` does: a float is sixty centimetres across, so at the tour's 1400 m frame a whole fleet is three pixels and `near` at ten metres is standing in the farmyard — and the two things worth photographing are both relations rather than objects. how high a mark rides is the sea against the seabed, which is a difference between two states of the tide; whether the line follows a contour only reads from above at a zoom that holds the whole eighty-metre string. five frames: `creel-low` and `creel-high` are the home island's long string at the two ends of one spring tide and the pair is the claim, `creel-near` at 26 m is the only frame the staff and the flag are separable in, `creel-blow` puts `wind.strength` back — `STILL` zeroes it, so the heel cannot be in any other frame — and `creel-shore` at 150 m is the meadow island's coast, where two full strings lie on one shelf and the thing on show is that neither is on top of the other. reach for it whenever the change touches `creel.*`, the tide, the shore shelving or where the landings are.

`crossing` is the set for the bridges, and the tour cannot see those for a sharper version of the same reason: the home island has no crossing at all, so every deck in the archipelago is on an island the tour never frames. the five frames are the meadow island's nine-metre cart deck at 18 m and again at 50 m — where the track arrives at one end and leaves at the other, which is what says a bridge is a thing *on* a road — the sound island's eleven-metre footbridge over a sea gut, the shield island's four and a half metres, and `crossing-low`, which drops to a near-horizontal angle at the ebb because the whole argument for a freeboard is invisible from above. reach for it whenever the change touches `crossing.*`, `beck.depth`, `creek.*`, the footpath network or the cart track.

`fence` is the set for the snow fence, and the tour cannot see it for the reason it cannot see a hillside — twenty-six metres of lath fence six hundred metres from the tour's focus is under a pixel of timber at 1 520 m. the sound island is the subject because it gets the long run, and all four frames are deep winter at noon. `fence` is 60 m with both the structure and the stretch of track it guards in frame, because a fence photographed alone could be standing anywhere and the setback between the two *is* the siting; `fence-bare` is the same frame with `snowFence.height=0`, which is the scape exactly as it was before the fence and the control the others are read against; `fence-near` is 22 m where the laths, the gap under them and the braces raking downwind are timber rather than a texture; `fence-fell` is the other island's ten-metre run, because two islands got very different fences. reach for it whenever the change touches `snowFence.*`, `wind.bearing`, the cart track, the farmyard radius or `quality.fencePalings`.

`drift` is the set for the winter the wind lays, and it is three winters in one frame. the fell island is the subject because it is the tallest ground in the archipelago with no ice cap on it — a run about lying snow cannot be judged on the one island where the white is mostly not snow — and the four frames are all deep winter at noon, pinned for the reason `beck-winter` is. `drift` is the hillside as it now is; `drift-even` is the same frame with `season.snowDrift=0`, which is the winter the scape had and the control the others are read against; `drift-lee` turns the weather right around and has to take the bare ground to the far side of every ridge, which is the dune belt's own argument in snow; `drift-near` is 45 m, where the scoured face and the packed bank either side of one shoulder are surfaces rather than a tone. reach for it whenever the change touches `season.snowDrift`, `season.snowSwing`, `wind.bearing`, the ground normal or the season injection in [`props/material.ts`](src/scene/props/material.ts).

`moon` is the set for the light the moon gives back, and the tour genuinely cannot see it — not for the usual reason. the hour is right: `night` is already pinned at an autumn midnight with a gibbous moon 35° up. the **frame** is wrong. at 1400 m the archipelago is a handful of dark thumbprints under cloud, aurora and stars, moonlight lands on ground, and there is barely a hundred pixels of ground in that picture; it reports 0.11 % changed, which is true and says nothing. so these are the steading's own 48 m frame at the same instant, and they carry **two** controls rather than one, because a night with no moonlight in it has two quite different causes and one appearance. `moon` is the yard as the clock actually has it; `moon-none` is the identical frame at `daylight.moonStrength=0`, which is the night this scape had before the run and the control every claim is read against; `moon-new` is the same yard three weeks on, where the month has put the disc back beside the sun and thirty degrees under the sea with it — it has to look like `moon-none` and it has to do so for a reason in the sky rather than in the config. `moon-reach` pulls back to 90 m for how far the light carries: the ground out to the waterline, and the sound past it. that sound used to be the failure in this frame — the lobe was pointed at the moon and multiplied by a term that was zero at night — and `nightsea` is the set that owns it now. read the stills against `moon` in `scape:map --stats`, which is the only thing that separates the two silences. reach for it whenever the change touches `daylight.moonStrength`, the arcs in [`daylight.ts`](src/scene/daylight.ts), the night half of the sky palette, or anything reading `DaylightState.direction`.

`storm` is the one set that names a *time* rather than a place, and it is the only way to photograph the lightning at all. every other system in the scape is somewhere in every frame; a strike is somewhere for two thirds of a second in seven minutes. so the set asks `stormPeak` in [`storm.ts`](src/scene/storm.ts) for the front's brightest strike and pins `weather.time` a fiftieth of a flash into it — the phase is resolved from the seed rather than written down, because a hard-coded one would go stale silently and photograph an empty sky. four frames: `storm` at the default frame, `storm-night` at the same instant in the dark half of the year, `storm-fork` on the striking island at 70 m where the channel is readable, and `storm-clear` a quarter of a cycle on, which is the control and must stay identical to the reference. reach for it whenever the change touches the front, the deck the flash sits under, or the render order between the two.

`bow` is the second set that names a *time* rather than a place, and it needs two of them. a rainbow stands on the *edges* of a shower — `bowLight` peaks where the front covers half the sky — and the six frames of `tour` are parked on a phase that is not one, so the set asks `bowPeak` in [`rainbow.ts`](src/scene/rainbow.ts) for the front's brightest instant rather than writing a decimal down. the second time is the hour: the arc is 42° from the point opposite the sun, so the whole of it is under the sea whenever the sun is higher than that, and this coast's midsummer sun stands at 42.1° at the hour the config opens on — a tenth of a degree over the line. four frames: `bow-morning` at 28° of sun with both arcs clear of the water, `bow-low` in the late evening at 10° where the arc is tallest, `bow-noon` for the one frame in the day that has only the secondary in it, and `bow-clear` parked in the heart of the same band, which is the control and must stay identical to the reference. reach for it whenever the change touches the front, the sun's arc, the sea's own level, or the render order down at the waterline.

`coast` is the third set, and it exists for the same reason `beacon` does: four frames on a shoreline — `wash` at one bay, `lee` at the *identical* frame with `wind.bearing` turned right around, `shores` pulled back over the home island's whole coast and its skerries, and `frozen` at midwinter where the ice is meant to take the white water away. reach for it whenever the change touches the water's edge: surf, foam, the ice front, the depth tint or the alpha ramp. every pose in `tour` is aimed at the middle of the home island, so a change that repaints every shore in the archipelago reads as `same` at all six.

`steading` is the fourth set, and the same argument again one scale further down: the farmyard at a 48 m view, in the authored light, at midwinter and at night. every pose in `tour` is aimed at the middle of the archipelago, and `near` — the one exception at ten metres — is focused on the world origin, which is open yard between the farmhouse and the sauna and takes neither of them in. the fourth pose, `yard-evening`, is nine in the evening rather than half past midnight, and it is there because `yard-night` is deliberately *after* the household has turned in: the lamps in the windows are banked to a stove glow at that hour, and a pose that only ever saw them banked could not tell a farm with people in it from an empty one. reach for the set whenever the change is the size of a building or something standing on one: a roof, a doorstep, a rut, a chimney, a lit window.

`guard` is the fifth set, and the argument once more in the other direction — out to sea rather than in at the yard. four frames on the chain of rocks at (305, -99): `reef` over the whole 199 m line, `reef-near` on its widest rock at a zoom where the drowned shelf, the break on it and the dry crown are three things rather than one speck, `reef-lee` at the identical frame to `reef` with the wind turned right around, and `reef-winter` where the shallows the guard created are the first water in the archipelago to shut. the tour *can* see the guard — the chains read at `default`, `far` and `noon` — but forty-nine rocks of forty metres in a 1400 m frame move a fraction of one per cent of the pixels, so the whole-frame column says `same` and only `maxblock` is honest. reach for it whenever the change touches the open water between the islands, or anything standing on the rocks in it — `littoral.*` included.

`shallows` is the eighth set, and the first whose subject is not a thing at all — it is a *pattern*, two and a half metres across, on the bottom of the water. four frames on the harbour bank west of the landing: `shallows` in the authored light, `shallows-noon` with the sun at its highest, which is the top of the elevation ramp the net is scaled by, `shallows-winter` where the midwinter sun never clears the horizon at this latitude *and* the ice has shut the bank, and `shallows-far` at a 620 m view, which is the *guard*: the net is procedural and has no mipmap, so it measures its own footprint and hides rather than aliasing, and that pose has to come back `same` for the claim to hold. `coast/wash` is the closest any earlier pose comes to the water and it is still ninety metres out. reach for it whenever the change touches what the water is doing between its edge and its depth tint — `water.caustics` (the reach and the cell are the water's own constants in `water-floor.ts`), and anything on the bed (`scapeSeabed`). the `dry` tour pose frames a sunlit pond at 16 m and is the quickest look at the floor.

`beck` is the ninth set, and it is aimed at the one surface in the scape that is neither the sea nor the ground: the sheet of water standing in the channel. four frames on the home island's course — `beck` at the middle reach where the fall is steepest and the white water is, `beck-mouth` at the estuary, which is the only frame that shows the sheet meeting the sea rather than ending in the air above it, `beck-winter` at midwinter, where a beck that runs later than the sound freezes has to still be running when the bay beside it has shut, and `beck-far` at a 320 m view, the *guard*: the surface texture is a metre-scaled procedural pattern with no mipmap behind it. the course is sixty metres off the world origin every pose in `tour` is aimed at and three metres wide where it starts, so it is a hairline at `default` and off the bottom of the frame at `near`. reach for it whenever the change touches `beck.*`, `creek.*`, or the ground either of them is cut into.

`tide` is the tenth set, and the first whose subject is a *difference* rather than a place. a tide is only ever visible as two frames of one shore, and two frames taken at two hours of the day differ by the light as well — which is the larger signal and would drown the smaller one. so the hour is held and `tide.lag` is turned instead: `ebb` and `flood` are the identical frame of the harbour bank west of the landing, half a cycle of lag apart, and the only thing that can have moved between them is the water. `tide-slack` is the *guard* — the same frame at `tide.range=0`, which has to come back `same` as the tideless scape, or the range is not the switch the section says it is. reach for it whenever the change touches `tide.*`, the waterline, or anything floating on it.

`aspect` is aimed at the one subject the tour has never had in frame at a size worth measuring: an open hillside. four frames — `aspect` and `aspect-turned` are the fell from opposite headings, which is the claim in two pictures, since the face that is dark and green from one is pale from the other; `aspect-thaw` is the week the snow line's swing lives in, a *thaw* at `season: 0.16` rather than midwinter, because at full cover a line that has run off the top of the island cannot be seen to swing; `aspect-home` is the home island's own upland, where the effect has to survive being seen next to a farm. the fell is the subject because it is the steepest ground in the archipelago and the least built on. reach for it whenever the change touches `terrain.aspect*`, `season.snowSwing`, `palette.moss`, or anything else that repaints ground rather than adding a thing to it — and reach for `--tolerance 0.04` with it, because a wide, low-amplitude repaint is precisely what the default per-pixel tolerance of 0.1 is not built to see.

`wood` is the newest set, and it is aimed at the one subject in the scape whose scale is a *hillside*: the wood's edge. shore to summit on the home island is about seventy metres, and the tour is either the whole archipelago at better than half a metre to the pixel — where the entire wood is a texture — or `near` at ten metres, standing in the farmyard with no skyline in frame. three frames: `wood` is the home hill from the shore up over the summit at a 120 m view; `wood-lee` is the *identical* frame with `wind.bearing` turned right around, and it is the whole claim as a picture, because the treeline is mixed by upwind fetch and therefore has to climb on the side that was the weather side; `wood-shield` is the northern island at 240 m, whose 22.85 m peak stands two and a half times the sheltered line, so the bare ground there is most of it. there is no control frame and there cannot be one — every pose differs from a pre-treeline reference, because gating the conifer roll moves the shared rng stream and therefore every prop stamped after it. reach for it whenever the change touches `treeline.*`, `layout.forestBias`, the tree budgets, or anything else that decides which ground a plant stands on.

`dune` is the newest set, and it is aimed at a *coast*-scaled subject: 105 m of the home island's weather shore, twenty metres deep, on one bearing. every pose in `tour` is aimed at the middle of the archipelago — where a band that width is a few pixels — or at `near`, which is ten metres of open farmyard forty metres inland of it; the run that put the sand on the map moved `tour/default` by 0.14%, and that number is not about the belt. four frames: `dune` is the shore at a 110 m view, holding the ridge, the blowouts through it and the bare lee coast beyond; `dune-lee` is the *identical* frame with `wind.bearing` turned right around, and it is the whole claim as a picture, because a belt on the shore the weather arrives at has to move to the far side of the island when the weather does; `dune-near` is the ridge itself at 40 m, the only frame where a marram tussock is more than a pixel; `dune-winter` is the control the belt needs most, because lying snow whitens the whole island and a pale band that cannot be told from snow is not reading as sand. reach for it whenever the change touches `terrain.dunes.*`, `palette.dune`, the shore shelving, or anything else that repaints or re-levels a coastline.

`crag` is the newest set, and it is aimed at the other coast-scaled subject: 45 m of the home island's steepest shore, fifteen metres deep, at world (39, −30) — the opposite side of the island from the sand, which is the whole point of the siting rule. four frames: `crag` at a 110 m view holds the face, the platform at the bottom of it and the ordinary shelving coast either side, and the contrast between the three *is* the landform; `crag-near` at 38 m is the only frame where a talus block is more than a pixel and the one that shows the platform as a surface rather than as a line; `crag-sea` turns the camera to 135° so the cliff is seen *along* rather than square, which is the view that says whether the lip wanders or runs like masonry; `crag-bare` is the control — the identical frame with `terrain.crag.height=0`, which is the coast this island had before the crag existed. reach for it whenever the change touches `terrain.crag.*`, `palette.seaRock`, `dressing.talus`, the shore shelving, or anything else that re-levels a coastline.

`stack` is the crag set one step further out to sea, and it exists because the run that added the pillars moved every frame in `tour` by between 0.00% and 0.03%: ten metres of rock sixty-seven metres from the world origin is four pixels at the default zoom and nothing at all once the headland is between it and the camera. four frames on the home island's stack at world (57, −35): `stack` at a 90 m view holds the cliff, the gap and the rock as three things rather than one silhouette; `stack-near` at 26 m is the only frame where the taper of the sides and the blocks heaped round the foot are surfaces; `stack-sea` is the same subject from the far quarter, where the pillar comes up against open water instead of against its own headland; `stack-bare` is the control — the identical frame with `terrain.stack.stature=0`. expect the control to sit its whole frame somewhere else rather than merely lose a rock: the focus point is on the pillar, and without it the camera finds ten metres of water there. take it with `scape:shot` rather than `scape:diff`, which hangs on this set the way it does on `crag`. reach for it whenever the change touches `terrain.stack.*`, `terrain.crag.*`, the shore shelving, or anything else that re-levels a coastline.

`arch` is the same coast one stage *earlier* in the sequence, and it needs a set of its own for a reason the stack's does not cover. a pillar is at least a silhouette; an arch is the same silhouette as a lump of rock until the frame is close enough to resolve the opening, and the opening is the whole landform. four frames on the home island's arch at world (35, −40): `arch` at a 40 m view, where the legs, the hole and the cliff behind are three things; `arch-near` at 15 m, the only frame where the soffit curve and the courses of the legs are surfaces; `arch-reach` pulls back to 70 m and is the frame the landform was added for — the headland, the hole cut through its spur and the pillar left where an older hole already fell, all three in one picture; `arch-none` is the control at `terrain.arch.stature=0`, the coast this archipelago had before the run. unlike `stack` and `crag` the focus point is on ground that exists either way, so the control loses a landform rather than relocating its frame. **nothing in this set is turned off the default heading**, and that is deliberate: `rot` does not carry `camera.focusX`/`focusZ` with it, so a rotated frame on a subject fifty metres off the world origin photographs the farmyard instead. read the stills against the `arch` line of `scape:map --stats`, whose `headroom` and `floor ... wet` columns are the two no capture can measure. reach for it whenever the change touches `terrain.arch.*`, `terrain.crag.*`, `quality.archBlocks`, the shore shelving, or anything else that re-levels a coastline.

`saltings` is the newest set, and it is the `tide` set's argument applied to the ground that argument is about. four frames on the sound island's marsh at world (−373, −551): `marsh-low` and `marsh-high` are the identical frame half a cycle of `tide.lag` apart, so the only thing that can have moved between them is the sea — and on a flat whose whole surface stands inside the spring range that water crosses seventeen metres, where the same rise walks under two up the harbour beach `ebb` and `flood` are taken on. `marsh-near` at a 34 m view is the surface itself, and the only frame where the drainage gutters, the bare mud and the cordgrass on the turf are three things rather than one brown patch. `marsh-bare` is the control, the identical frame at `terrain.saltings.top=0`. the sound rather than the home island because the home island has no marsh: its beck comes out through the dune belt, on the one coast the silt is refused. reach for it whenever the change touches `terrain.saltings.*`, `palette.slob`, `palette.saltings`, `dressing.cordgrass`, `tide.*`, or anything else that re-levels a coastline.

`shoal` is the newest set, and it is the first one aimed at something that has no geometry in it. four frames on the home island's bank at world (103, −77): `shoal` at a 230 m view holds the whole spit and the coast it leaves; `shoal-low` and `shoal-high` are that identical frame half a cycle of `tide.lag` apart at `season: 0.93`, the week the moon makes springs in, which walks 0.8 m of water over a crest that has 0.9 m on it at mean — the tint, the caustics and the surf line all move together and the ground under them does not; and `shoal-none` is the same view at `shoals.reach=0`, which is both the control and the switch, because it is the sea this scape had before the banks and diffs `same` against `origin/main` to the pixel. nothing in `tour` can see any of it: a bank is not small, it is submerged, and at the 1400 m frame it shifts the water tint over two per cent of the sea by a few points of blue under the haze that frame already carries. reach for it whenever the change touches `shoals.*`, `water.waveHeight` or `water.state` (the surf band is `breakerDepth`), `MAX_DEPTH`, `tide.*`, `wind.bearing`, or anything else that decides what a depth looks like.

`wreck` is the `saltings` set's instrument turned on a *prop*. four frames on the home island's ring at world (−60, −56): `wreck` at a 24 m view reads the hull — the frames, the strakes still on the bedded side, the two broken posts; `wreck-ring` at 96 m holds her low rock and the croft's high one twenty metres along in the same frame, which is the siting's whole argument as a picture, because the search takes the rock nobody chose and the hut beside it is on the rock somebody did; and `wreck-low` / `wreck-high` are the identical frame half a cycle of `tide.lag` apart at `season: 0.93`, which is the week the moon makes springs in — an unqualified year lands on neaps as often as not, and a pair taken at neaps differs by half a metre of nothing. at springs the sea walks 0.8 m up her, and the rock she is on goes from a ledge with a hand's width of weed round it to five centimetres of rock showing. nothing in `tour` can see her: 7.5 m of hull 82 m out is three pixels at the default zoom and off the frame at `near`. reach for it whenever the change touches `wreck.*`, `terrain.isles`, `tide.*`, `palette.wrack`, `palette.driftwood`, or anything else that moves the waterline on the rocks.

`shore` is the newest set, and it is the only one whose subject is **outside the archipelago**. every pose in `tour` opens on the middle of the world; the far coast stands 808 to 1203 m out from it and the widest frame the camera has reaches about 800 m to an edge, so at the one tour pose that is both wide and dark the coast is two wedges in opposite corners and a lit window on it is six pixels. the first capture of the system ran at 3.4 px a light and `scape:diff` correctly reported `same` at all six poses — which is the finding, not a shortfall. four frames with the camera moved out to the north-western quarter of the ring at world (600, −700), where five of the fourteen places stand and the two largest of them are. `shore` is an 1100 m view late on a winter evening, which is the frame the run was for; `shore-near` is 420 m, where a place is a cluster of separate windows climbing off the water rather than a mark on a silhouette; `shore-none` is the switch, the identical frame at `shoreLights.glow=0`, which is the coast this scape had and must read `same` against any reference from before the system landed; and `shore-noon` is the second control, the same camera at midday, which must come out identical at **any** setting of the glow — the lamps are gated on `1 - day` squared, so a daylight frame that moves at all is a gate that has stopped working. the hour is 0.9 rather than the tour's 0.02 on purpose: `householdWake` banks every lamp in the scape down to `windows.banked` outside the household's day, so at four in the morning the whole coast burns at three tenths. read the stills against the `lights` line of `scape:map --stats`, whose `refused` and `over` columns are the two no capture can make. reach for it whenever the change touches `shoreLights.*`, `farShore.*`, `windows.rising`/`bedtime`/`banked`, or `palette.lampWarm`.

`nightsea` is the newest set, and it is the only one whose subject is the *water* after dark. five frames at a 110 m view over the home island's harbour and the open sound beyond it, at world (−34, −44), because the claim needs water with a coast in it — a track needs the sound and the fire needs the surf, and a frame holding only one of them tests half of it. `nightsea` is the tour's own night clock, a waning gibbous 80 % lit and 35° up, which is the moon that lays the track; `nightsea-none` is the identical frame at `water.moonTrack=0`, which is the sea this scape had and the control the track is read against; `nightsea-fire` is the same water three weeks on at a new moon, where the track has nothing to reflect and the glow is no longer quenched — it has to come out *brighter along the surf* than `nightsea`, not darker; `nightsea-dead` is that new-moon frame at `water.phosphor=0`, the picture of a night with neither; and `nightsea-noon` is the same frame at midday, which is the claim that none of this touched daylight and has to read `same` against any reference at any setting of either knob. read the stills against the `track` and `fire` fields of `moon` in `scape:map --stats`, which is the only thing that separates four different black rectangles. reach for it whenever the change touches `water.moonTrack`, `water.phosphor`, `palette.phosphor`, `water.surf`, `water.wakeStrength`, or anything reading `DaylightState.moon` or `DaylightState.dark`.

`shade` is the set for the shadow the cloud deck lays, and it is a 520 m frame over the home island and the sound around it because that is the framing the claim needs: the archipelago is 19 % land, so better than four fifths of a wide frame is water, and the water is the half the shadow never used to reach. `shade` is the scape as the clock has it. `shade-clear` (`atmosphere.cloudCover=0`) is the switch and the control — the authored darkness (`atmosphere.cloudShadow`) is retired, the shadow's strength is the beam's share (`shadeAmount`) — and `shade-dry` is the dry afternoon, where the cover's cut (`coverLift`) breaks the deck into separate cumulus each over its own dark column. `shade-low` is the projection: the same frame with the sun at the bottom of its arc, where the 150 m cloud base throws its shadow most of a kilometre downsun. `shade-night` is a moonless midnight, where the cover is up and the darkness is authored and there is no light for a cloud to take away. read the stills against the `shade` line of `scape:map --stats`, whose `beam`, `cover` and `light` columns are the only thing that separates three frames with no dapple on them, and whose `throw` column no capture can measure. **and read the diff at a tighter tolerance than the default**: the shadow is an albedo multiply worth about twenty levels of 255 at its worst pixel, which is well under `pixelmatch`'s perceptual cut at 0.1 — `--tolerance 0.03` is what makes the table say what the pixels already do. reach for it whenever the change touches `atmosphere.cloudCover`, `atmosphere.cloudScale`, `atmosphere.cloudHeight`, `CLOUD_DRAG`, `atmosphere.weatherBank`, the deck in [`clouds.ts`](src/scene/clouds.ts), or anything reading `DaylightState.direction`. the same line now carries the weather's **periods** — `bank 0.6 over 1216m  repeats 19.2x mist / 16.5x cloud / 1.25x bank` — which is how many times each tiled field repeats across `archipelago.worldSize`. it is the one thing a still cannot measure, because the eye reads a lattice long before it can count one: several repeats is wallpaper and one is where the weather happens to be. see [`weather-bank.ts`](src/scene/weather-bank.ts).

`blow` is the set for the white the open sea puts on, and it is the only set in this file whose subject the tour cannot reach *by construction rather than by framing*. `STILL` zeroes `wind.strength` by definition, so every capture this repository has ever taken was taken in a dead calm — the caps keep the wind their sea state was raised by (`SEA_WIND` × `water.state`) through it, but the wind's half of them is invisible to any pose that does not name a wind. these do, which is what `set` running after `STILL` in `shotUrl` is for. the coverage is Monahan's measured whitecap share (`whitecapFraction`, `U^3.41`), so `blow-light` (a breeze under the sea's own wind) reads the same as the still, `blow` adds the gust's percent, and `blow-hard` is a gale whitening about a tenth of the sound; the three have to come out monotone. `blow-lee` drops to a 260 m frame under the island's downwind shore, because a lee is a *local* thing and at the wide frames that band is four pixels. `blow-none` is the switch: the identical frame at `water.whitecap=0`, which is the sound this scape had before any of it and must read `same` against the reference. read the stills against the `caps` line of `scape:map --stats`, whose `rest` and `gust` columns are the two no capture can reach. reach for it whenever the change touches `water.whitecap`, `water.state`, `water.whitecapLee`, `water.surf`, `wind.strength`, `wind.gust`, or the bathymetry mask's bearing channels.

`pack` is the set for the ice with a thickness to it, and it is the tour's `winter` frame taken seriously. that frame *can* see the pack — the plates are dealt across the whole archipelago and it opens on the whole archipelago — but at a 1400 m view a fourteen-metre floe is fourteen pixels, and everything the system is actually about is at the edge of one: the rafted ridge, the wet course at the waterline, and the shadow one plate throws over the next. six frames over the sound east of the home island at world (52, −22), which is open water with the bank under it and therefore the first water near the camera's home pose to shut. `pack` at a 90 m view at midwinter is the frame the run was for; `pack-near` at 34 m is the only one in which a single plate is a shape rather than a mark; `pack-reach` at 300 m is the read from the zoom the tour actually uses. `pack-making` is the seasonal claim, at the week the freeze is about seven tenths up — a front rather than a state, with ice on the lobes that close first and open water on the rest. `pack-none` is the switch: the identical midwinter frame at `pack.cover=0`, which is the flat sheet this scape had before any of this and must read `same` against the reference — if it does not, something has moved the *sheet*, which belongs to the water surface and not to this system. `pack-summer` is the other control, the same camera in the week ice has no business existing. read the stills against the `pack` line of `scape:map --stats`, whose `sheet` column is the one thing no capture can check: it is the lowest cover the surface's own `scapeIce` has under any plate at the week that plate arrives, and under `pack.sheet` it means geometry has got out ahead of the shading. reach for it whenever the change touches `pack.*`, `water.iceReach`, `water.iceBreak`, `season.snow` (the winter, which sets the freeze), `palette.ice`, or anything in [`water-ice.ts`](src/scene/landscape/water-ice.ts).

`beacon` is the second set: the light itself, at night, from four headings 90° apart, aimed by `camera.focusX`/`focusZ` rather than by zoom. it exists because the beams' bug was a render-order tie broken by *projected depth*, and that flips with yaw — one heading can only ever photograph one side of the flip, and no pose in `tour` has the tower in frame at all. reach for it whenever the change touches the transparent stack.

```text
near   ok   6.2s  fps  11.4  draws   77  tris 0.47M  f  43  err 0  -> .scape/shots/near.png
```

three defaults are load-bearing:

- **the tier is pinned, not detected** (`--tier mobile` by default). two stills at two tiers are not a comparison. a pose whose subject does not exist on mobile — `birds`, whose `quality.birdCount` is 0 there — carries `tier` of its own, a floor the `--tier` flag still outranks. `skip` works the same way, and both ride `poseDigest` so a reference taken without the ask is never reused for a run that makes it.
- **it renders on swiftshader, not the gpu.** slower, exactly reproducible. `--gpu` trades that back when nobody will diff the result.
- **the shutter waits on a frame count** (`--frames 40`), not a clock. measured: a fixed 900 ms settle gave 50 draws on one run and 108 on the next, because the cloud deck and the mist fade in over *frames*.
- **a capture has 150 s to come ready**, and the shutter is given the same. it is a hang detector rather than a figure tuned to today's world, because `shoot` photographs whatever is on screen when it runs out and an overrun is a plate of the loading spinner. `SCAPE_READY_BUDGET=<ms>` moves it. `scape:diff` retakes a pose that did not come ready once and then prints `NEVER READY` rather than a percentage, and never writes such a plate into its reference cache.

`--set a.b=1` reaches any dotted config path — the same paths the overlay and the settings snapshot use — so a knob added to [`config.ts`](src/scene/config.ts) is reachable from a url the day it lands.

**aiming the camera.** every pose in `tour` looks at the middle of the world, and the middle of the world is open sea — so nothing on the ground can be captured by zoom alone. the farmyard is 17 m west of it and the cart track runs out to 44 m. `camera.focusX` and `camera.focusZ` move where the camera opens:

```sh
bun run scape:shot --set camera.focusX=-31 --set camera.focusZ=-1 --zoom 26   # the cart track, close
```

`--set runtime.effects=all` (or `?effects=all` in the browser) builds every effect the scape has on whatever tier is pinned — the only way to photograph the mobile tier with the optical chain, shadows and the aurora on it. expect it to be *slow* under swiftshader: the same pose went from 42 draws to 447 and from seconds to a minute, because the shadow depth pass alone multiplies the draw count. give it `--frames 8` and a small `--size` or the shutter's 30-second budget runs out before the frame count does.

reach for the focus knobs whenever the change is a *ground-level* one — a rut, a doorstep, a fence line, a cobble. at world zoom a sub-metre feature is smaller than a pixel and `scape:diff` will correctly report `same` at all six tour poses whether the feature is right, wrong or missing.

### `bun run scape:diff` — what the change did

```sh
bun run scape:diff --ref origin/main --poses tour
bun run scape:diff --ref-only       # build and photograph only the reference side
bun run scape:diff --clean          # drop the cached ref worktree
bun run scape:diff                  # no --ref: .scape/shots against .scape/baseline
bun run scape:diff --accept         # promote .scape/shots to .scape/baseline
```

| flag | default | does |
| --- | --- | --- |
| `--ref <ref>` | — | build that commit in a worktree and compare against it |
| `--ref-only` | — | the reference half only, then stop; `--ref` defaults to `origin/main` here |
| `--poses` | the single default pose; `tour` under `--ref-only` | as `scape:shot`. **pass `--poses tour` with `--ref`**, or the prewarmed tour goes unused and one default frame is compared |
| `--threshold` | `0.5` | per cent of the frame that counts as moved; a diff image and a failing exit above it |
| `--tolerance` | `0.1` | per-pixel colour tolerance, 0..1, handed to pixelmatch |
| `--port` | `4186` | the reference is served there, this tree on the next port up |
| every `scape:shot` knob | | `--tier` `--set` `--skip` `--size` `--frames` `--ratio` `--aa` `--post` `--gpu` `--no-still` — the same on both sides, and folded into the cache key |

the table has two numbers a pose, because one is not enough: `changed` is the share of the frame that moved and `maxblock` is the worst 32-pixel square, which is how a broken jetty in the corner of a wide frame is noticed at all. a pose that never came `ready` is retaken once and then reads `NEVER READY` rather than a ninety-per-cent change; a missing side reads `MISSING` and a different viewport `SIZE CHANGED`. **exits 1** when any pose moved past `--threshold` or carries one of those notes.

where it writes — all under the gitignored `.scape/`:

| path | holds |
| --- | --- |
| `.scape/ref/<sha12>/` | the reference worktree, `node_modules` symlinked, built into its own `dist/`. kept between runs; `--clean` removes them and runs `git worktree prune` |
| `.scape/ref-shots/` | the reference stills, with `.ref-sha` (the cache key) and `.ref-poses` (each pose's own digest) |
| `.scape/shots/` | this tree's stills — **the same directory `scape:shot` writes**, so a diff overwrites a still you meant to keep |
| `.scape/diff/<pose>.png` | the diff image, only for a pose past the threshold |
| `.scape/baseline/` | the stored-baseline mode's reference, written only by `--accept` |

and `--ref` runs `vite build` in the working tree, so `dist/` is this tree afterwards.

`--ref-only` is the head start, and `bun run setup` fires it in the background at the start of a run. the reference half — checking out another commit, building it,
and photographing six poses through a software rasteriser — depends on nothing the run is about to write, so it can finish while the change is still being authored.
a later `--ref` run reuses it and does only the half that depends on the change: **40 s against several minutes.**

it warms the **tour** by default rather than the single default pose, because that is what stage 5 asks for; a cache of the wrong six pictures is correctly rejected
and rebuilt, which is a head start that costs exactly as much as no head start.

the reuse is keyed on the commit **and on every knob that changes the picture** — tier, ratio, aa, post, skip, size, frames, stillness and `--set` — written to `.scape/ref-shots/.ref-sha` beside the images. shots on disk say nothing about what they are shots *of*, so without
that a run reuses whatever the last one happened to leave behind. a mismatched sha, or any missing pose, rebuilds.

the pose's *own* camera is keyed separately, in `.ref-poses` beside the sentinel, because a pose is named on the command line but *defined* in the working tree. retune one — move its focus, change its hour, add a `--set` to it — and the sentinel still matches while `chapel.png` has become a picture from somewhere else. a pose whose zoom, rotation, time, season or overrides have moved is rebuilt; the rest of the cache is kept, so retuning one frame does not throw the tour away.

builds the reference in a detached git worktree, serves both, captures the same poses through both, prints a table. an image is written **only** for a pose that moved past `--threshold`. the `structural:` line runs `scape:map --json` on both sides, tolerates the older single-island json shape, and compares landmasses, jetties, waterways and fleet safety when present.

noise floor, measured: two captures of the same commit differ in ~14% of pixels by 1–2 levels, and **0.00%** at the default tolerance. a zero means zero.

`.scape/` holds every artefact and is gitignored.

---

## the gate

```sh
bun run gate               # light: lint of the changed files + typecheck side by side, then the tests the diff reaches, vite build, prop audit
bun run gate --full        # what CI runs: every test, `bun run build`
bun run gate --only test   # a subset of lint, typecheck, test, build, prop:audit (comma-separated or repeated)
bun run gate --fix         # light, with `eslint --fix` on the changed files first
bun run gate --base HEAD~1 # what "changed" is measured against (default origin/main)
```

```text
gate · 113.5s · light, tests changed since origin/main

lint        ok      2.7s
typecheck   ok     11.3s
test        ok     99.9s
build       ok      1.8s
prop:audit  ok      0.4s
```

sized for a four-core cloud container: never more than two processes at once (five in parallel is what got the old gate killed for memory), tests picked by `bun test --changed=<base>` off the import graph (and run `--only-failures`, so a green stage is quiet), lint of only the `.ts`/`.js` files `git diff --name-only <base>` names — committed or not — cached in `node_modules/.cache/eslint/`, and widened to the whole repository when the diff touches `eslint.config`, `package.json`, `bun.lock` or `tsconfig`, and `vite build` without its second `tsc` (the typecheck stage already ran it). **only a failure prints its output.** a change to `config.ts` reaches nearly every test; a change to one prop reaches a handful. run `--full` before merging a change to generation — CI runs it either way.

the suite as a whole is ~2 min, down from ~12: one survey of the default archipelago is ~12 s, and `surveyArchipelago` is memoized on the config's content, so forty-odd test files share one instead of each paying for their own.

the scripts underneath:

```sh
bun run lint        # eslint --max-warnings 0 --cache; a warning is a failure
bun run typecheck   # tsc --noEmit
bun test            # every test
bun run build       # tsc --noEmit && vite build
```

`bunx eslint . --fix` first, then read the diff it produced. do not hand-format against [`@tuomashatakka/eslint-config`](https://www.npmjs.com/package/@tuomashatakka/eslint-config): no semicolons, single quotes, two-space indent, value-aligned object keys, stroustrup braces, spaces inside braces and brackets, two blank lines after the import block.

the size limits it enforces, as actual numbers rather than as a feeling: **40 statements** per function, **cyclomatic complexity 14**, **max depth 6**, and **666 lines per file** counted with comments and blank lines skipped. every one is a warning, and the gate is warning-clean, so in practice every one is an error. a file or a function past one of them is telling you to split it.

three more live in [`eslint.config.mjs`](eslint.config.mjs) rather than in the shared config, because they are this scape's rules and not style: **no `Math.random`, no `Date.now`, no `requestAnimationFrame`** anywhere in `src/`. each fails with the reason and with the thing to reach for instead.

other scripts: `bun run dev` (vite on 127.0.0.1:4174, `--strictPort`, so a second one fails rather than drifting to 4175 — which is the studio's) and `bun run preview` (the built `dist/` on the same port). `vite build` writes both entries, `index.html` and `props.html`, with relative asset paths (`base: './'`), which is what lets `scape:diff` serve a reference `dist/` from anywhere.

### ci

[`.github/workflows/`](.github/workflows/), both on the latest bun with `bun install --frozen-lockfile`:

| workflow | when | runs |
| --- | --- | --- |
| [`pr-checks.yml`](.github/workflows/pr-checks.yml) | every pull request into `main`, or by hand | lint, typecheck, `bun test`, `bun run build` — the same four as `gate --full`, minus the prop audit |
| [`deploy.yml`](.github/workflows/deploy.yml) | every push to `main`, or by hand | lint and build, then publishes `dist/` to github pages |

ci never takes a picture: no chromium, no `scape:shot`, no `scape:diff`. the pixel check is the run's own job, before the pull request.

---

## url overrides

on the running page — useful on a device you cannot attach a debugger to:

| param | does |
| --- | --- |
| `?debug` | adds calls and triangles to the always-visible fps, xyz and zoom readout, and opens the card whatever was last chosen |
| `?tier=minimal\|mobile\|desktop\|ultra` | forces a tier past detection *and* past tier memory, which it clears |
| `?post=0\|1` | forces the optical chain either way |
| `?ratio=<n>` | caps the pixel ratio at that, over the tier's |
| `?aa=0\|1` | forces antialiasing either way (`msaaSamples` 0, or at least 4) |
| `?effects=tier\|all` | `all` builds every effect on whatever tier is pinned — the drawer's switch, from the url |
| `?set=look.lens=0,daylight.time=0.5` | any dotted config path, comma separated, applied after local storage so the url wins |
| `?skip=water,mist,beacon,…` | leaves a whole family out — the list is `SCAPE_FAMILIES` in [`audit.ts`](src/scene/audit.ts) |
| `?camera=fresh` | opens on the default camera rather than the one the last session stored; every capture sends it |
| `?audit` | builds the scape, links and reports every program, never draws, and leaves no tier verdict behind |
| `?bridge` | installs `window.scape`, the remote the studio drives ([`src/bridge.ts`](src/bridge.ts)) |

every one is announced in the diagnostics log as it applies ([`url-overrides.ts`](src/url-overrides.ts), [`main.ts`](src/main.ts)). `scape:shot`'s `--tier`, `--ratio`, `--aa`, `--post`, `--skip` and `--set` are these, written for you. the prop viewer has its own two: `/props.html?prop=<name>&seed=<n>`.

---

## the codebase, by what you would be changing

### a prop

`src/scene/props/*.ts`. every builder is `(rng: SeededRng, palette: NordicPalette) => BufferGeometry` — no scene, no gl, no module state, base at `y = 0`. that purity is what makes `prop:map` and the headless tests possible; keep it.

register in [`props/index.ts`](src/scene/props/index.ts) and put the name in `HERO_PROPS` (merged into its island's steading draw) or `SCATTER_PROPS` (one `InstancedMesh`) deliberately.

the primitives themselves — `box`, `cyl`, `cone`, `ball`, `hedron`, `plank`, `blade`, plus `deg` and `spread` — come from `threejs-scene/modules/assets`. `hedron` is the flat-facetted polyhedron; `createRockGeometry` in the same barrel is the one with noise displaced into its surface.

| file | holds |
| --- | --- |
| `palette.ts` | the nordic colour vocabulary |
| `timber.ts` | cladding, gables, roofs, dormers, windows — **and the roof-plane rule** |
| `buildings.ts` | farmhouse, barn, sauna, aitta, woodshed |
| `structures.ts` | jetty, well, hay rack, gate, bridge, cart |
| `shore.ts` | boathouse and slipway, net rack, mooring stakes |
| `smokehouse.ts` | the smokehouse — log walls, turf roof, ridge cowl, and `SMOKEHOUSE_VENT` |
| `hjell.ts` | the drying rack as a parametric run of trestles on surveyed ground, and the split cod hung over its rails — the one prop in the roster that hangs from `y = 0` rather than standing on it |
| `kiln.ts` | the lime kiln — a battered drum of dry block, a draw arch with a soot recess in it, iron bands, a charging stage at the rim, and the quicklime heaped clear of the mouth, plus `KILN_MOUTH` and `KILN_SILL`. the one prop in the roster whose base is its *arch* rather than its axis, because the dressing merges it at the low end of its own site |
| `shieling.ts` | the shieling — drystone room, turf roof, smoke hole, and the half-circle fold walled onto its back |
| `howe.ts` | the howe — six frusta on a cosine slump, a kerb of set stones round the foot, and the hole the diggers left in the crown |
| `croft.ts` | the croft — boarded walls, turf roof, stone flue, oars at the blind gable, and `CROFT_VENT` / `CROFT_WINDOWS` / `CROFT_SINK` |
| `wreck.ts` | the wreck — keel, a sheered row of broken frames, the strakes the bedded side kept, two raked posts, and `WRECK_SINK`. **heeled, and based by measurement rather than by construction** |
| `upland.ts` | meadow barn, hay drying poles |
| `chapel.ts` | the chapel — nave, stepped chancel, open belfry, spire — and the grave markers. **fronted on `-x`, not `+z`** |
| `mill.ts` | the post mill and its trestle, plus the sail wheel — **the one geometry not based at `y = 0`** |
| `beacon.ts` | the lighthouse tower, and the optic — a halo plus two crossed, vertex-graded fans per panel |
| `vegetation.ts` | marram, cordgrass, reeds, flowers, dead wood, lily pads |
| `blades.ts` | `bladeTuft` and `cornClump`: what a stand stamps under the camera |
| `landscape/stand.ts` | the camera-following stand: give it a `Sower` (`grows`, `sow`) and a budget, get one draw. `turf.ts` and `corn.ts` are the two; add a third in `sown.ts` |
| `breakup.ts` | terrain-variant only: three octaves of relief and tone that follow the frame's width (`breakupWindow` is the cpu twin), frayed turf edges, rills down the fall line and marram on warm banks. at mid and wide zoom it is the ground's texture |
| `woodland.ts` | everything with a leafy crown: spruce, pine, birch, sapling, juniper, heather. a new tree is a `Whorled` or `Massed` spec; every builder takes a `Form` (`near`/`far`), and a new one goes in `FAR_FORMS` in `index.ts` |
| `spray.ts` | the leafy kite every crown is made of, and `SPRAY_FRAGMENT`, which cuts needles, tufts or leaves out of it at the frame's own grain (`PIECE_PIXELS`, `COARSEST`) as a coverage under msaa, sheds the leaves in winter (`SHED`) and says where snow stays (`scapePerch`). `uv.y` past 1.5 marks a spray, so never give a foliage prop's solid parts a uv over 1. under −0.5 it is bark, in metres up the bole (`BARK_BASE` in `trunk.ts`), which is lit as wood; everything between is lit as leaf |
| `trunk.ts` | the one bole (`trunk(rng, spec)`): bent, flared, its bark turning from one colour to another over `turn`. use it for anything that stands on a stem |
| `stone.ts` | erratics, field stones, cobbles, cairns; `stonePart`, the one way any prop makes a stone |
| `soften.ts` | smoothing groups over a `part()` soup: worn stones shade round, joints past the crease keep their edge |
| `slab.ts` | `slabOutline` + `slab`: a fractured outline (uneven corners, knocked sides, fitted to 2 × 2) and the prism on it — the one way a prop makes a flat broken plate (the floe) |
| `chisel.ts` | joint planes and inward pitting on every rock `stonePart` takes; subdivides only stones ≥ 1 m (cost) |
| `objects.ts` | hollow clinker rowboat, bales, firewood, barrel, mailbox, driftwood |
| `fence.ts` / `wall.ts` | ground-following runs — take a polyline, not an rng |
| `ploppable.ts` | 2d placement with a ground-following foundation |
| `material.ts` | the three shared materials (ground, foliage, loose), cloud shadow, wind, soil grain, wetness, snow |
| `weathering.ts` | moss and lichen on every neutral-grey albedo (stone, slate, old wood) — not the olive turf (`TURF_LEAN` / `TURF_COOL`), both tap paths; `weatherable` is its cpu twin |
| `strata.ts` | bedding (8.5 m beds, 0.9 m laminae, lit lips, pixel-faded) on every steep stone face, inside `weatheringFragment`'s stone block; `strataShade` / `parting` are its cpu twins |
| `upright.ts` | the upright grain (bark tint, pit relief) on every face past the flat gate, **biplanar** on the world zy/xy planes (`planeWeights`, `PLANE_SHARPNESS` 4), tinting by `BARK_TINT` about a mean of one; `FACE_PLANE_GLSL` gives one-read terms (lichen, moss) the dominant plane's run (`faceRun`). Replaced the `(x + z, y)` diagonal read that smeared every face turned to the 45° eye |
| `cut.ts` | terrain-variant only (`USE_COLOR_ALPHA`): a face past `CUT_GATE` (world normal y 0.4→0.2, 66°→78°) leans to `CUT_ROCK`, keeping `CUT_KEEP` of its lightness, before the weathering block — so strata, joints and lichen take it as stone; `cutShare` / `cutAlbedo` are its cpu twins |
| `fissure.ts` | two joint sets (lit, t-junctioned fractures) and crystal grain in every stone, inside the stone block after the strata; `fissureAt` / `jointCoord` / `jointHash` are its cpu twins |
| `boards.ts` | board-and-batten and weatherboard seams, tone and relief on every upright painted / whitewashed face, both tap paths; `boardShare` / `lapShare` are its cpu twins |
| `courses.ts` | shingle courses on every pitched roof of the shingle family: butt shadows, staggered joints, silvered shingles, moss in the lines, both tap paths, never the terrain; leaves `scapeRoof` for the stone term; `courseShare` / `courseAt` are its cpu twins |
| `landscape/instance-tone.ts` | the scatter's per-instance tint: grey shade × a warm/cool lean hashed from position, scaled by `familyChroma` — every stamped family, no rng draw, no program |
| `../sky-light.ts` | `scapeKeyPass`: how much of the key gets through the deck, a global in every lit program (1 by default). write it before the lights; anything new that is *sunlight* multiplies by it, anything that is skylight does not. it is declared in `lights_pars_begin`, after `common`, so only `main` and later chunks can read it |
| `diffuse.ts` | the scape's one diffuse brdf: `diffuseLighting(foliage)` replaces `lights_physical_pars_fragment` in every scape program. three's `RE_Direct` lambert line goes through `scapeDiffuseGain` — a canopy (Lommel–Seeliger, `CANOPY_REF`, times Hapke's hotspot `HOTSPOT_AMPLITUDE`/`HOTSPOT_WIDTH`) by the albedo's leaf share (`LEAF_KEY`, the terrain's rough-ground share, 1 on foliage), lambert by the snow share (`SNOW_KEY`, the least linear channel), and a rough solid otherwise (Oren–Nayar back-scatter `ROUGH_LIFT` at `ROUGH_SIGMA`, times a soil's narrow surge `SURGE_AMPLITUDE`/`SURGE_WIDTH`); `RE_IndirectDiffuse`'s lambert line goes through `scapeSkyGain` (a canopy under a uniform dome, `canopySky`). `TRANSMIT_FRAGMENT` (foliage only) lights the far side of a crown; `canopyGain` / `roughGain` / `canopySky` / `hotspot` / `transmitted` are the cpu twins. every light, already shadowed, every tier |

**the roof-plane rule**: a gabled roof is a *plane*, and every other part of the building either lands on it or stays under it. `roofUnderside(roof, across)` is that plane and it is exported so a building asks rather than re-derives. two descriptions of one plane is one description too many — that is exactly the bug that put dark red blocks across every roof in the scape.

### the composition

`src/scene/landscape/*.ts`. **the local resolution order is load-bearing and lives in [`survey.ts`](src/scene/landscape/survey.ts)** — layout → height → steading → landings → network → footpaths. [`archipelago.ts`](src/scene/landscape/archipelago.ts) then projects the three finished local surveys into one world before planning ports and waterways. paths answer to the *levelled* yard and the *carved* beck, not to raw fBm; routes answer to the composite seabed, not to one island's local field.

| file | holds |
| --- | --- |
| `archipelago.ts` | local surveys projected into one field, path set and port set — **the tools' entry point** |
| `survey.ts` | one island's pure local composition, before anything is drawn |
| `layout.ts` | yard, cart track, field plots, ridges, pasture, mill, chapel, `sinkToIsland`, `yawAlong` |
| `height.ts` | authored ground, islets, beck, fbm underneath |
| `steading.ts` | where the buildings stand, `faceToward`, `doorstepOf` |
| `landing.ts` | one local shoreline, with an open-sea jetty and harbour, and where the harbour's own furniture stands |
| `path.ts` | polyline smoothing and queries — reuse these, do not re-derive them |
| `network.ts` | the farm's street plan: waypoints, spanning tree, shortcuts |
| `footpath.ts` | tracing a planned leg into a worn line, and the wear query |
| `waterway.ts` | world ports, water-only route search and hull clearance |
| `boat-motion.ts` | synchronized legs, early jetty waits, seven-second dwell and bounded turns |
| `boats.ts` | one dynamic `InstancedMesh`, plus stable live pose and wake records |
| `creek.ts` | the beck: descent trace, channel, tidal mouth |
| `beacon.ts` | the outermost rock broad and dry enough to carry a light, and the footing probe that proves it |
| `colony.ts` | the open water off a harbour, an outer rock or a bird cliff that a flock can wheel over without crossing land, plus `anchorsOf` and the band a cliff ring is pinned to |
| `grazing.ts` | the rough ground each farm turns stock out onto, and the one predicate that both sites a flock and accepts a sheep |
| `hearths.ts` | every chimney, flue and ridge cowl in the archipelago, carried from the prop's own frame out to the mouth |
| `windows.ts` | every glazed pane, carried out the same way and turned to its wall's outward bearing |
| `fixtures.ts` | the transform both of those share: a point in a raised building's own frame, in world metres — plus the two floor rules, `floorUnder` for a plopped building and `mergedFloor` for a merged one |
| `chapel.ts` | the knoll a chapel stands on, its doorstep, and `chapelYaw` — the one yaw `yawAlong` cannot give |
| `smokehouse.ts` | the patch of bank above the harbour a smokehouse is built on |
| `hjell.ts` | the line of ground above the harbour the catch dries on — laid along `wind.bearing` rather than searched for a heading, gated on an upwind fetch walk, plus `HJELL_CLEARING` / `HJELL_LOWER_RAIL` / `hjellHung` / `fishHung` / `planHjellCatch` |
| `kiln.ts` | the brae above the harbour a lime kiln is cut into — the one search in the survey that refuses ground for being *flat*, with freeboard asked at the draw sill rather than at the axis, plus `downhillYaw` / `kilnBurn` / `KILN_FOOTING` |
| `shieling.ts` | the patch of hill above the head dyke a summer hut is built on — scored on rise, level sill and nearness to the burn, and `SHIELING_FOOTING` |
| `howe.ts` | the top a barrow stands on — the one search here scored on a *sightline* rather than on ground, swept as a grid rather than as rings, plus `skylineClearance` / `kerbFall` / `HOWE_FOOTING` / `HOWE_RADIUS` / `HOWE_HEIGHT` |
| `croft.ts` | the free islet a croft is built on — scored on the row home from the harbour, and never the rock the light is already on |
| `farshore.ts` | the coast on the other side of the water: the ring survey, the periodic `ringNoise` the three fields are read from, and `patchReach` — the support function that is the whole guarantee the far coast never stands inside the archipelago |
| `skyline.ts` | that coast as one static mesh — fifteen rings a bearing, carved by relief and bays through `sectionAt` (which the shore lights stand on), collapsed to the seabed where the sounds are, with the sides of a sound cut into arms by `inletAt` |
| `shore-lights.ts` | the places on that coast and the windows they have lit — a search over the same ring, scored on shelter, nearness to a sound and whether the crest can carry the village's own roofline, plus `ROOFLINE` / `SCATTER` / `roomFor` |
| `holm.ts` | the wild islands between the holdings, off `archipelago.holms` in world metres: `createHolms` folds them into the composite field, `assertHolmsClear` throws where one would touch an island or leave the world. add one by adding a row to `config-holms.ts` |
| `shoal.ts` | the drowned banks trailing off the islands' downdrift flanks — one per island the sound leaves room for, folded into the composite field after the bar and the guard, and drawn by nothing |
| `wreck.ts` | the *lowest* rock in the ring — the beacon's search inverted — the line a hull came to rest on it along, and `WRECK_FOOTING` / `WRECK_BEARING` |
| `mill.ts` | the exposed shoulder a windmill stands on, and the doorstep at the foot of its stair |
| `mill-sails.ts` | every mill's wheel in one dynamic `InstancedMesh`, geared off `wind.strength` |
| `terrain.ts` | shared archipelago geometry, height/slope banded colour, path wear painted in |
| `aspect.ts` | which way a slope is turned, and the moss, the bleach and the snow line that follow from it |
| `drift.ts` | the snow line's second swing — scoured off the weather face, banked in the lee — and the cover measured with it and without |
| `snowfence.ts` | the stretch of cart track that drifts — a lee face times how squarely the road lies across the weather — the line set back upwind of it, and `driftRisk` / `SNOW_FENCE_CLAIM`. the one search here that reports a *measurement* beside its site, because a road that never drifts and a road with nowhere to put a fence are opposite facts behind one `NONE` |
| `carter.ts` | the round up the cart track from the yard to the top of the beach, and where the two clocks put a cart on it — `carterSpan` / `carterWindow` / `carterLoads` / `carterJourney` / `planCarterRound`. free of `three`, so `scape:map` reports the day without building a vertex |
| `carters.ts` | every cart being worked in one dynamic `InstancedMesh`, told the time rather than a delta |
| `water.ts` | the lake: its plane, its uniforms and what drives them each frame |
| `water-shader.ts` | the lake's vertex and fragment stages, one generator for both tiers (`waterColorFragment`); chunk order matters: the floor's noise, then the lace, then what uses them |
| `water-chop.ts` | the wind sea: three octaves of waves that follow the frame (`chopWindow`, `scapeChop`), on every tier |
| `water-mirror.ts` | the deck's image in the sea (`CLOUD_MIRROR_GLSL`, `mirrorReach`, `mirrorSmear`); reads the shadow's field, lake only |
| `water-surf.ts` | breakers as waves (`surfTrain`, `surfFoam`, `surfSlope`), and `scapeLace`, the one tear all foam at a bank goes through (surf and roost) |
| `swell.ts` | the shape of the sea — the deep-water dispersion, the fan of three trains the wind turns, green's law on the mask's own depth, the integrated clock `water.waveSpeed` drives, and the glsl both stages share |
| `coastline.ts` | the far coast's waterline per bearing (`farCoastline`), baked as a 720×1 half-float strip (`bakeCoastline`), read by `scapeShore` via `COASTLINE_GLSL` beyond `uCoastNear`; the lesser bed of it and the mask wins. water behind the waterline is an inlet, and deepens inward |
| `shelf.ts` | the shelf every island stands on: an exact euclidean distance (`distanceField`) from the shallows on the shore mask's depth grid, a width field 30–210 m; only ever shallower (`shelveDepth`) |
| `water-body.ts` | the water's own colour: the wet bed seen through beer–lambert absorption, against `deepWater`; water's 2 % reflectance |
| `water-floor.ts` | the floor of the shallows: the bed (sand ripples along the shore, wrack, shingle), the lens that bends it, the cellular net the sun draws on it, and how bright it is today |
| `water-caps.ts` | the white the open sound puts on when it blows, the wind curve under it, and the lee that is spared |
| `shelter.ts` | how much of the weather the land upwind has already taken: sixteen rays out of every texel of the depth grid, kept as a mean and a first harmonic so the shader can resolve any wind bearing with one dot product, plus the swell's own shorter shadow in the fourth channel |
| `water-wake.ts` | the water a hull leaves behind it — the chunk, lifted out of `water.ts` whole when the shelter map took that file past its line ceiling |
| `beck.ts` | the sheet of water standing in every island's channel, its fall, its white water and the week it locks |
| `tarn.ts` | the search for upland flat enough to hold standing water, the basin carved into it, and the reach it holds |
| `tarn-water.ts` | every island's pool in one still draw, its depth tint, and the winter it gets weeks before the sea |
| `peat.ts` | the search for low ground level enough to cut turf out of, the bearing the face stands on, and the step the carve leaves |
| `samplers.ts` | where the dressing throws its darts — island, disc, tread, skerry |
| `treeline.ts` | where the wood stops: upwind fetch, the two lines it mixes, the margin band, and the salt on the weather shores |
| `dressing-sampling.ts` | the samplers and per-feature quotas, in the one fixed order the shared rng depends on |
| `dressing-zones.ts` | world-space keep-outs, pure scatter acceptance rules, and the treeline they are gated on |
| `dressing-helpers.ts` | hand-placed runs and helpers shared by each holding |
| `dressing-enclosures.ts` | the walled ground: the pasture wall, the churchyard wall and its graves, the plot fences |
| `dressing.ts` | placement, hero merge, instanced scatter |
| `littoral.test.ts` | the tidal band on the guard: the sampler lands on rock, the two zones do not overlap, and both reach every rock |
| `shelf.test.ts` | the shelf only makes water shallower and never dry, rings the islands (shallow share of the sea from under 3 % to over twice that), varies in width, and is deterministic |
| `water-body.test.ts` | the shallows lose red first, the body is monotonic in depth, water's f0 is 2 %, and three still spells the view direction the eye replaces |
| `water-floor.test.ts` | the reach is the water's absorption, the net is cellular, and it is a daylight effect: nothing under the horizon, nothing in the polar night, a ramp rather than a step, and rain dims it without putting it out |
| `beck.test.ts` | the sheet never runs uphill, lies flat across the channel, opens out with it, stops at the tideline, and locks after the sea does |
| `tarn.test.ts` | no rim point stands below the water, the carve only goes down and only inside its radius, water actually stands in every basin, the pool is off the farm, and it locks ahead of the sea |
| `treeline.test.ts` | the farm is sheltered and the outer islet is not, vigour never rises with height, nothing woody is accepted above its own line, and the archipelago keeps closed wood, a margin *and* bare ground |
| `peat.test.ts` | the face is level along its length, the working is worked downhill from it, the floor is exactly one cut below the moor it replaced, a bulge inside it is taken off rather than followed, and nothing outside the rectangle moves |
| `index.ts` | the scene module, and what raycasts |
| `tide.test.ts` (in `src/scene/`) | two highs a lunar day, springs on new *and* full, a mean of zero over a cycle, a flat sea at range zero — and the shipped range fits under the router's clearance and inside the wrack band |

**a yaw is not a bearing.** `rotateY(θ)` carries a prop's front (local `+z`) to `(sin θ, cos θ)`; a compass bearing points at `(cos a, sin a)`. they are reflections and agree on exactly one diagonal, which is why getting it wrong survives for months. use `faceToward(from, to)` for props and `yawAlong(bearing)` for anything laid along a line.

the runtime fleet does not use the survey's old fixed offsets as an animation clock. `boat-motion.ts` advances one shared leg schedule: short crossings wait for the final arrival, then all three boats share a seven-second dwell. its separation audit includes those stationary intervals. `boats.ts` owns the authoritative damped bearing and stable pose/wake records; camera and water consumers read them rather than resampling the route and quietly disagreeing.

### interaction and live diagnostics

the pointer bookkeeping — capture, live pointers, the pinch frame, tap detection — is `attachPointerGesture` from the runtime. what stays here is only what this scape *means* by a gesture: pan, orbit on a modifier latched at the press, pinch to zoom and pan at once, tap to open somewhere. the press is where the latch is taken and where the canvas takes focus, because a press is intent before it is a drag.

`camera-controls.ts` raycasts the fleet before the terrain. selecting an instance hands its stable pose to `camera-follow.ts`, which resolves one allocation-free orthographic third-person target at a 22-metre view; escape, terrain or empty-space selection, and pan or rotation drags clear it. **do not put a second boat simulation in the camera.** manual direct manipulation must also remain an explicit exit from any future follow mode.

`vitals.ts` is the only frame measurement. `ui/fps-meter.ts` shows fps, milliseconds, camera xyz and orthographic `viewSize` in metres on every sample; `?debug` adds calls and triangles. extend that sample if another always-visible diagnostic is needed rather than adding another timer or polling the camera elsewhere.

### an atmospheric system

`src/scene/*.ts` — `atmosphere.ts`, `clouds.ts`, `aurora.ts`, `nightsky.ts`, `rain.ts`, `birds.ts`, `beacon.ts`, `hearth.ts`, `windows.ts`, `post.ts` (the chain), `lens.ts` (its one optical pass), `film.ts` (the grade as one glsl function: called by the lens where there is a chain, installed as the renderer's custom tone mapping where there is not — a per-pixel colour term goes here and reaches every tier) and `sky-light.ts` (the hemisphere term every lit program evaluates, replaced once in `lights_pars_begin`: a horizon band and an aspect toward the key light — an ambient term that is a function of the normal goes here and reaches every tier), `cloud-volume.ts` (light through the deck: a sunward march of the heap, and the scattering octaves a volume term reuses), `phase.ts` (how every scattering medium throws light by angle — the deck's lining, the air's lean and its brightness (`airLift`, written once a frame to `DaylightState.airLift`, which the shafts read) share it; a direction-dependent term for air, haze or cloud goes here), `ground-bounce.ts` (the hemisphere's floor colour, solved per frame on the cpu from the ground's albedo and the light on it — a bounce that is a function of the frame, not the fragment, goes here and costs no shader) (there is no depth of field: the defocus and `focal.ts` are deleted, and contact shade is `contact.ts`, in the materials, not a screen-space read), the four clocks `daylight.ts` / `season.ts` / `weather.ts` / `wind.ts`, and `tide.ts`, which is not a fifth — it is the first two read against each other. composed in [`create-isometric-scape.ts`](src/scene/create-isometric-scape.ts). the hung sheets share [`sky-deck.ts`](src/scene/sky-deck.ts) — the zoom reveal and the focus they follow — so two decks cannot fade in at two different zooms.

anything mounted *after* `atmosphere.module` sees this frame's day; anything before it sees the last one's. that is the whole reason the coastal light is a layer here rather than part of the landscape that surveys it — `beacon.ts` reads `daylight.day` and the landscape publishes `lanternHubs` for it.

**the wind is the fourth clock and it is mounted before the landscape**, not after the atmosphere — everything that answers it is either a material uniform or a sheet offset, and both are resolved inside the landscape's own update. it publishes a bearing, a gust and one integrated `travel`; a consumer keeps a *response* and never a rate of its own, which is what makes one gust one wave across the whole scape. differencing against `wind.travel` rather than integrating a delta is the pattern to copy: a response moved on the overlay should change where a sheet goes *next*, not teleport it to where it would have been had the new value always applied. `aurora.ts` is the one deliberate abstainer.

the clocks are coupled, and in one direction each: the weather takes the year and decides how hard this week's precipitation falls, and the day takes the year and solves the sun's arc for it — `daylight.sample(time, year)`. so **the day's sky is a function of the week**, and `daylight.latitude` at 68°N means midwinter has no daylight in it and midsummer no night. anything reading the darkness of the sky reads `daylight.dark` (astronomical twilight, geometry) rather than a curve of the year.

the storm is the newest system with a scale audit to state, and it spans three of the four classes at once: the lit cloud's reach is **world-sized** (a share of `archipelago.worldSize`, because a storm cell is a fact about the islands it stands over), the two reveal curves are **frame-sized** (fractions of the zoom range, because whether a flash or a fork is readable is a question about the picture), and the channel's height is **metres** — it runs from the drawn deck (`drawnDeck` of `atmosphere.cloudHeight`) to the ground it struck, and nothing else would be honest.

shared atmosphere has four scale measures and they are not interchangeable: sheet/deck reach follows `archipelago.worldSize`, cloud and aurora composition follows `camera.maxViewSize`, rain and the night sky follow the live `viewSize`, and genuine metre features such as the gulls' 26-metre ceiling stay in metres. the birds are the one system that is *both*: they hang at world-surveyed colonies in metres, and their wingspan carries a floor at 1.8% of the live `viewSize` so a bird pulled fully out is a legible mark rather than a pixel and a half of grain. audit all four when the world or camera grows; swapping `terrain.size` for `worldSize` everywhere is how one fixed bug becomes four fresh ones, uwu.

**a sky is at infinity, and that decides its scale class before anything else does.** the night sky was written world-sized first, like the aurora beside it, and 520 metres of archipelago spread one night's stars over eight frames of open sea — a dozen on screen, and `scape:diff` correctly reported `same` at every pose. anything that should not slide past as the eye pans, and should not gain detail as the eye pulls back, is pinned to the camera's focus and scaled by the live `viewSize`. its count is then already a screen density and a run that grows the world never has to come back to it.

### a knob

[`config.ts`](src/scene/config.ts) is the public tuning surface. **if it is visual and read per frame**, add a dotted path to [`ui/scape-controls.ts`](src/ui/scape-controls.ts) and it persists, resets and becomes url-addressable for free. **if it needs a rebuild to be seen** (`archipelago.*`, `layout.*`, `creek.*`, `footpath.*`, `dressing.*`, `birds.spread`, and every `boats.*` field except `speed`) leave it out of the overlay — a slider that lies about what it does is worse than no slider.

there is **no `enabled` flag anywhere**: an effect is off when its strength is zero.

**and prefer folding a knob into one that already means it.** two numbers describing one physical quantity is two numbers to keep in step: the gust front has no fronts-per-minute of its own because a harder wind brings its squalls through faster, and the ground's parallax relief has no depth of its own because the relief and `terrain.detailGrain` are the same field. a `LandmassSpec` states only what its island does *differently* from the top-level `terrain` and `layout`, so the home island's eleven numbers exist once. before adding a field, check whether an existing one already implies it — and if it does, derive it and say so at the knob.

---

## house rules that are not style

- **draw calls are the budget, vertices are not.** a prop with four hundred parts and one with forty cost the same draw. a *new material*, or a *new mesh that is neither merged nor instanced*, is what costs.
- **everything generated is deterministic.** no `Math.random`, no `Date.now`, no iteration-order dependence. fork the seeded rng (`rng.fork(name)`) so adding a prop does not reshuffle every prop built after it.
- **anything that moves needs a speed that can reach zero**, and that speed goes in `STILL` in [`scripts/scape-poses.ts`](scripts/scape-poses.ts). a hard-coded animation rate cannot be stopped, so it cannot be captured, so it silently poisons every visual diff taken after it lands. [`scape-shot.test.ts`](scripts/scape-shot.test.ts) checks this rather than trusting it: the candidates are read off the *overlay*, which is the authoritative "visual and read per frame" set, and a rate-named knob missing from `STILL` fails by name. it checks the quieter direction too — that every `STILL` entry still addresses a live config path — because a rename turns an entry into a no-op that still reads as coverage.
- **moving state has one owner.** expose stable allocation-free pose records to cameras, wakes and diagnostics; never let each consumer resample the same route with its own turn or dwell rules.
- **every tier still has to run.** new cost is gated on `AtmosphereQuality` in [`quality.ts`](src/scene/quality.ts); `mobile` is the one to defend. if a system cannot be made cheap, give it a tier gate and a graceful *absence*, not a broken-looking cheap version.
- **lifecycle discipline.** generation in `build`, animation in `update`, viewport work in `resize`, teardown in `dispose`. `createApp` owns the only render loop — never add a `requestAnimationFrame`. everything allocated on the gpu is released in `dispose`.
- **tests come with the change.** new pure builders and new pure maths get a determinism test in the neighbouring `*.test.ts`. rendering code is not unit-tested here, so keep the logic that *can* be tested out of the parts that cannot.

---

## threejs-scene

the runtime. an imperative app shell — `createApp(canvas, options)` plus a module contract — with a deterministic clock, a seeded rng, unidirectional state flow and a strict dispose chain. [npm](https://www.npmjs.com/package/threejs-scene).

```ts
import { createApp, defineModule } from 'threejs-scene'

const module = defineModule<State>({
  name: 'thing',
  build (ctx)                { /* create objects once, add to ctx.scene */ },
  update (state, frame, ctx) { /* project state onto them, every sim tick */ },
  resize (size, ctx)         { /* optional */ },
  render (frame, ctx)        { /* optional — the last mounted one owns the draw */ },
  dispose ()                 { /* optional */ },
})
```

state flows down (`store → module.update → scene`), input flows back through `setState`/`dispatch` — never straight into scene objects. same seed + same tick sequence reproduces the same world, headless included.

**in this repo the state *is* `SCAPE_CONFIG`.** `createApp<ScapeConfig>(canvas, { state: config })`, so the scape's tuning surface and the store's state are the same object, and there is exactly one of it. two rules follow, and both are enforced by the compiler rather than by remembering them:

- **anything that outlives a tick takes `LiveConfig`, never a `ScapeConfig`.** `LiveConfig` is `() => ScapeConfig`. the store commits a *new* object on every write, so a section destructured at build time and read every frame is a section frozen at whatever it held before the reader touched a slider. a factory that reads per frame takes the reader and calls it; a pure builder called once takes the config and is handed `config()`. getting this backwards is a type error, not a bug.
- **every write goes through [`config-access.ts`](src/scene/config-access.ts).** it knows whether the scape has mounted — before that a write is the next version of a plain object, after it the app's store is the single writer. [`state-path.ts`](src/scene/state-path.ts)'s `withPath` is `writePath` with structural sharing, so setting `look.lens` copies two objects and keeps the other eighteen.

**a capture cannot check either of these.** `?set=` is applied before the scape mounts and nothing in the harness drives the overlay, so a module that stopped answering after build would photograph identically at every pose. the liveness tests in [`config-access.test.ts`](src/scene/config-access.test.ts) are what actually check it: move a knob *after* the thing was built, and assert the thing noticed.

### what this repo imports

| entry | used for |
| --- | --- |
| `threejs-scene` | `createApp`, `defineModule`, `createSeededRng`, `createRenderer`, `createIsoCamera`/`resizeIsoCamera`, `createStore`, `createLUT`, `createSeamlessNoiseTexture`, `smoothstep`, `hash2`, `valueNoise1d`, `readPath`/`writePath`/`readNumberPath`/`readTextPath` |
| `threejs-scene/modules/lighting` | `standardLighting()` |
| `threejs-scene/modules/post` | `postProcessing()`, `createAo`, `createSsr`, `createTraa` |
| `threejs-scene/modules/post/webgl` | the individual effect passes |
| `threejs-scene/modules/assets` | `part`, `mergeParts`, `mergeGeometryList`, `kitMaterial`, `markShared`, `scatterInstances`, `createPlacementField`, `applyBend`/`applyTaper`, `createRockGeometry`, the primitives (`box`, `cyl`, `cone`, `ball`, `hedron`, `plank`, `blade`, `deg`, `spread`), `createSurfaceRibbon`, `rasterizeAscii`/`auditPalette`/`ASCII_VIEWS`/`ASCII_SHADES`, `createNoiseTexture`/`createSeamlessNoiseTexture`, `bakeAlphaField`, `Prop` |

**this repo is where several of those came from.** the ascii rasteriser, the surface ribbon, the primitives, `valueNoise1d`, the dotted-path readers and `disposeMesh` were all written here first and pushed up in `0.5.0`. generic machinery belongs in the runtime; if a helper has to know about *this* archipelago, it stays in `src/`.

### `modules/assets`, the parts this scene lives on

- **`part(geometry, { at, rotate, scale, color, jitter, rng })`** transforms a primitive and bakes one jittered shade per triangle. transform order is **scale → rotateX → rotateY → rotateZ → translate**.
- **`mergeParts(parts, { grime })`** collapses them through three's own `BufferGeometryUtils` into one non-indexed vertex-coloured geometry, and darkens toward the base. that darkening is free baked ambient occlusion and most of what makes a prop feel placed rather than floating.
- **`kitMaterial(options)`** is the one material the whole kit shares. one material, one program, no state change between props.
- **`scatterInstances({ geometry, material, count, place })`** stamps one `InstancedMesh`. `place()` returns `{ at, rotate, scale, tint }` or `null`.
- **`createPlacementField({ rng, extent, heightAt, minHeight })`** is the keep-out solver. **test your own rules first and only `reserve()` an accepted spot** — `place()` claims the moment its own query passes, so a caller that then rejects on a slope test leaves a claim blocking everyone else, and a few hundred of those saturate the field with nothing in it.
- **`markShared(resource)`** exempts a pooled resource from a `Prop`'s ownership, so `dispose()` does not blank a neighbour's material.
- **`createSurfaceRibbon({ path, across, step, heightAt, centreAt, colorAt })`** lays an open strip along a polyline and drapes it on a surface. the cart ruts are two of these off one centreline, merged. sample the surface *as drawn*, not the height field — see the note in [`cart-ruts.ts`](src/scene/landscape/cart-ruts.ts).
- **`rasterizeAscii(geometry, { view, cols, cell })`** and **`auditPalette(geometry, palette)`** are what `prop:map` is built on. both read `position` as a triangle soup, which is exactly what `mergeParts` emits.

the module also carries an llm prop-authoring dialect (`buildProp`, `validatePropSpec`, `reviewProp`, `createPropTool`, `generateProp`), procedural materials and textures, and an `ASSET_MANIFEST`. this scene does not use them — it builds its props from primitives on purpose — but they are there.

### also available, unused here

[`threejs-scene-api.md`](threejs-scene-api.md) lists every export and whether this scape uses it. most of the unused surface is simply unused. these are the ones that
look like obvious wins and are **not** — each was tried or measured, and each would cost more than it returns. do not re-open one without a reason that is not on
this list.

| export | why not |
| --- | --- |
| `modules/physics` | an optional `cannon-es` peer. a real dependency decision, not a convenience |
| `createFollowCamera` | a damped *perspective* chase rig; this scape is orthographic and has its own follow in [`camera-follow.ts`](src/scene/camera-follow.ts) |
| `attachResizeObserver` | watches the canvas's *parent*, and syncs perspective cameras. the quad view watches the canvas and has four orthographic frustums |
| `disposeScene` / `disposeMaterial` | dispose indiscriminately. this scape pools materials through `markShared`, so per-module teardown is the correct instrument |
| `createInfiniteGround` | an endless tile grid. the scape is a bounded archipelago with an authored heightfield |
| `reviewProp` | three of its five checks need more than one mesh, and this kit merges every prop into one geometry. the two that do work — base height and scale — are already asserted in [`props.test.ts`](src/scene/props/props.test.ts) with thresholds tuned to this scape, not to a generic prop. so it is never a test: its one caller is the advisory [`prop:audit`](#bun-run-propaudit--every-prop-reviewed), whose notes are read and never fail anything |
| `createDof` | any depth of field: at this camera's distance the right defocus is none, and the lens's own disc was deleted for reading as a miniature. three's `BokehPass` is also written for a perspective camera |
| `createLensflare` | not a post pass at all — a scene object needing caller-supplied sprite textures. this scape is procedural and DOM-free on purpose |
| `createChromaticAberration` | the grade pass already carries chromatic aberration |
| `createFXAA` / `createSMAA` / `createSsaa` | antialiasing is chosen per tier and overridden by `?aa=` |
| the hand-built props, `kitProp`, `defineProp` | this scene builds from primitives on purpose |
| `createMotionBlur` | ortho-safe, and the depth texture it needs already exists on `desktop`/`ultra` — but pan is the *primary* gesture on a map-like camera and the rig auto-revolves at rest, so it would blur exactly the frames that have to stay legible, and blur a tableau meant to read as still |
| `createOutline` | its only job here would be marking the boat `camera-follow.ts` tracks, and **the threshold is the instrument** — a followed hull can be overdriven past 0.94 the way `beacon.glow` is, for no new pass and no new render target. an extra masked render plus a separable blur to draw a game-HUD affordance in a scene that has none |
| `createRadialBlur` | its own source says it "ignores 3D depth… not physically correct lighting". the depth-aware `createGodRaysPass` is already wired on the tiers that have a post chain, and `mobile` has none at all — so there is no tier where this is the right tool for a job nothing else does |
| `createAfterimage` | whole-frame feedback. smears boats, mill sails, aurora and rain into arcade echo trails |
| `createLensingPass` | a gravitational-lens warp with an optional dark core. no naturalistic reading on a nordic coastline |
| `createStereoRenderer` | "both anaglyph and stereo modes bypass EffectComposer" — it cannot coexist with AO, SSR, bloom, grade or the LUT at all. a hard incompatibility, not a taste call |
| `createHudBeamTransition` | a transient UI reveal-wipe, not an atmosphere pass. there is no `look.*` strength for it to be |
| `createCrtPass`, `createRetroPass`, `createPixel`, `createSobel`, `createBurnInPass`, the glitch trio | retro and synthetic by design. this scape is naturalistic and painterly; they fight the look categorically |
| `createBloom` (the standalone) | redundant — `postProcessing()`'s own `bloom` option already builds the `UnrealBloomPass` this scape tunes at 0.94 |

| `createSelectiveBloom` / `createEmissiveBloom` | a two-composer technique that renders the scene **twice** per frame, and its bloom buffer is not reachable without its own final composer. the whole-frame bloom here already has a **0.94 threshold** tuned above the fog, so a light only has to be bright enough to cross it — see `beacon.glow`, which is that idea and costs no extra draw |

**the threshold is the instrument.** the camera row's glare (`look.lens`) blooms whatever exceeds 0.94 in linear luminance and nothing else, which is why the night sky stays dark while
the beacon's lamp glows. anything that should glow should be *made bright enough to cross it*, not given a pass of its own. a vertex colour cannot do that —
`bakeFacetColors` clamps to 0..1 — so overdrive the material colour, as `scene/beacon.ts` does.

---

## traps that have already cost time

1. **`setViewport`/`setScissor` apply the renderer's pixel ratio themselves.** scaling again squares it, and on retina every pane becomes the full canvas.
2. **the baked `color` attribute is linear.** palette matching must convert swatches out of srgb first or the power curve swaps rust iron and falu red.
3. **an id selector beats any number of classes.** `#preview-canvas` (1-0-0) outranks `body[data-mode='index'] .single-only`, so a "hidden" element stays laid out and pushes content off screen — dom correct, nothing visible. debug layout by reading `getBoundingClientRect().top`, not by staring at the screenshot.
4. **the favicon 404 logs as a console error.** filter it or every capture reads as broken.
5. **`page.clock.install` breaks screenshots.** freezing rAF freezes the compositor and the shutter waits for a frame that never arrives. the capture tools zero every speed in the config instead.
6. **one webgl context per page, and browsers cap you near 16.** `dispose()` frees resources but leaves the context *attached*; `forceContextLoss()` is what actually returns it.
7. **a budget is a count, not a density.** growing the island without growing the budgets thins everything standing on it.
8. **things sized in metres do not survive a change of scale.** express constants against `terrain.size` unless they are genuinely metres.
9. **`scape:shot` and `scape:diff` default to `--tier mobile`, and mobile draws the ground with the one-tap lite path.** the parallax relief, the macro octave and the puddles all live on the six-tap path (the soil's grain and its relief normal are one read of `ground.normal` on *every* tier — `SOIL_FRAGMENT`), so a change to any of those three photographs as **exactly 0.00% on every pose** at the default tier — not a subtle difference, an identical file. that is the gate working, measured on the tier the gate turns it off on. it cost a full round of "the effect is not visible" debugging, up to painting the branch bright red and watching nothing happen. **any change to the detail injection in `props/material.ts` has to be captured with `--tier desktop`**, and a diff table quoted without one proves only that mobile still links.
10. **a cached `scape:diff` reference was keyed on the commit and nothing else.** the prewarm sentinel stamped the sha, so a reference warmed at the default `--tier mobile` was happily reused for a `--tier desktop` head side — and the tiers do not merely look different, they build different programs. the table read `near 44.67% CHANGED / default 28.61% CHANGED` for a change whose actual subject moved a few pixels, and nothing in the output admitted the two halves were different tiers. fixed twice, independently and on the same day: `refStamp(rev, args)` now folds tier, ratio, aa, post, skip, size, frames, `--set` and the still flag into the sentinel, and `scape-diff.test.ts` asserts each of those moves the key while the port and the pose list do not. fixed, but worth knowing that a diff table is only ever as honest as what it thinks it is comparing.
11. **`scape:diff --ref` writes over `.scape/shots/` and `dist/`.** its head side is captured into the directory `scape:shot` uses and built into the working tree's `dist/`. copy a still you meant to keep before diffing.
12. **a misspelt pose is not an error.** `--poses` looks a comma list up in `tour` only; any other name becomes the default frame saved under that name. check the name against `TOURS` in [`scape-poses.ts`](scripts/scape-poses.ts), not against `--help`, which lists only some of the sets.
13. **one software-rendered browser at a time on a four-core box.** the studio, `scape:shot` and `scape:diff` all rasterise on the cpu. run two at once and captures start missing their budgets — `scape:diff` measured about one pose in six under load — so a diff reads `NEVER READY` and a shot `BOOTING`. stop the studio or wait before a diff, and never run the full suite beside one.
14. **`scene.fog.near` is not a distance.** the aerial chunk (`aerial.ts`) reads `fogNear` as the ground fog's optical depth (`groundFogAmount`), and there is no clear radius (the haze is the air column to the eye, `airColumn`). a module that sets `fog.near` to metres fogs the low ground solid. the ground mist has no mesh: `--hide mist` removes only the upright slices (the sea smoke is in the chunk too, packed into `fogFar`'s fraction — `packFogFar`); zero `atmosphere.mistAmount` **and** `weather.time=0` (a dry front) to take the fog out of a frame — the mist rides the wet the front leaves (`dampAir`), so a soaked frame keeps `DAMP_AIR` of a full mist at a dry-day mist of zero. `vAerial` is a `vec4` (air column to the eye in metres of sea-level air, spare, world height, bank).
15. **the terrain is its own program, and the switch is its vertex colour's width.** the terrain and every prop share `materials.ground`, but `markRoughGround` (`terrain.ts`) gives the terrain a four-component colour, and three compiles that as a separate variant (`USE_COLOR_ALPHA`). only that variant evaluates the hummocks (`props/hummock.ts`), the stones and the tread (`props/gravel.ts`, `props/tread.ts`), the margin at the foot of what stands (`props/margin.ts`, off the contact slots' `scapeNearest`) and the grass (`props/sward.ts`) — both reuse the hummock's hash and octave, so they are spliced after them. a terrain piece rebuilt with a three-component colour silently loses them, and a prop given an rgba colour silently gains them. `studio eval "scape.find('terrain').geometry.attributes.color.itemSize"` should print 4.
16. **the frame's centre is not the camera's focus.** `camera.userData.target` is where the view axis meets the *focus height*, and the orthographic ray from a camera 20–35° up meets a raised yard first: on `near` the visible farmyard is about ten metres nearer the lens than `(0, 0)`. anything keyed on "what is in the frame" (contact bins, a scatter window, a probe by world position) has to cover several view heights round the focus (`CONTACT_WINDOW` is 4.5), not one. it cost a run three rounds of "the uniform is not reaching the shader" before a quadrant test (`p.x > 0`, `p.z > 0` as four shades) put the origin behind the cairn.
17. **a debug multiplier on the sky term is invisible in sun.** `INTERREFLECTION_FRAGMENT` (`interreflection.ts`) gives the sky's visibility to the indirect light only, so a test that paints `scapeSkySeen` black over sunlit ground barely moves it. debug a ground term by scaling *both* halves (the `scapeTouch` pair there), or under `weather.time` overcast. and it combines its three visibilities with `min`: a new occluder joins the `min`, never a product, or one wall is counted twice. an upright face reads the sky map and the ground's colour out in front of itself (`scapeAhead`, `place-light.ts`): anything new that asks what surrounds a wall asks there too. the cpu half is `height-raster.ts` (solids into grids) and `sky-bake.ts`.
18. **`studio shot --poses <name> --name x` ignores `--name`.** a pose set writes each pose under its own name, so an A/B of `--poses noon` with two `--set`s overwrites `noon.png` twice. shoot a bare pose (`--time 0.5 --name x`) for a named A/B, or copy the file between shots.
19. **the named poses predate the ground.** the islands were resurveyed with the ice-sheet landform, so a set that aims at a site by coordinates (`--poses crag`, `chapel`, `tide` and most others outside `tour`) frames where it *used* to be. read the site off `scape:map --stats` and pass `--set camera.focusX=` and `--set camera.focusZ=`, and fix the pose in the same commit.
20. **`survey.found` is not `survey.field`.** sites are searched on `found`; the benches are cut afterwards and `field` is what is drawn. a test that replays a search reads `found`; anything that stands something on the ground reads `field`.
