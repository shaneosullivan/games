# Froggy jumping

Hop from lily pad to lily pad across the pond.

A touch-native 3D web game. TypeScript + Three.js + Vite, built to one
self-contained `index.html` and published by the gallery in the repo root.

## Running it

```bash
npm --prefix froggy-jumping run dev
```

Then open the URL Vite prints. On a tablet on the same Wi-Fi, use this Mac's LAN
address (`ipconfig getifaddr en0`) with the same port.

For the installed-app feel, **Share → Add to Home Screen** and launch from the
icon.

## Controls

The starter scene is a red ball on a green field:

- **Finger / mouse** — hold and the ball heads for where you are pointing.
- **Arrow keys or WASD** — move.
- **Space** — jump.

Replace all of this with the real game — it exists only so a fresh project runs
and shows something.

## Commands

```bash
npm --prefix froggy-jumping run dev         # dev server, hot reload
npm --prefix froggy-jumping run typecheck   # tsc --noEmit
npm --prefix froggy-jumping run build       # typechecks, then one dist/index.html
```

Formatting and linting come from the repo root (`npm run format`, `npm run
lint`), so this game is covered without any config of its own.

## Publishing

`game.json` carries a `status`. It starts as `"development"`, which lists the
game in the gallery's **In Development** section — flagged as unfinished. When
it is ready, change it to `"published"` and it moves to the main list of games.

## Layout

```
docs/
  plan-for-app.md  write the initial description of the game here, first
src/
  main.ts        the game (the starter scene, for now)
  assets/        images and models (empty to start)
index.html       the entry point
card.png         the gallery's thumbnail — replace the solid colour
game.json        title, description and status, for the gallery
```

Start in [docs/plan-for-app.md](docs/plan-for-app.md): write up what the game is
before you build it.

Everything is generated in code where it can be; see the bee game in the repo
for how far that goes and the patterns to follow.

## The lake

Laid out from a seed in `world/lake.ts`, the same lake every game, every
island in reach of a full jump from the worst spot on the one before.

Eight islands in, a little over a quarter of the way, the way across divides
in two, and the frog turns to face between them so both are in sight. The
left way is all mossy islands: the frog slides on the way it was jumping
when it lands, up to a metre and a half, off the edge if it landed near the
far side. The right way is all wobbly ones: floating islands that tip and bob
when the frog lands — harder the nearer the edge — and throw a jump off
course until they settle, which takes about two seconds. Both look nearly
like any other island, on purpose: a few darker patches of moss with a
faint sheen, and a sway you have to look for, so what an island is comes as
a surprise when you land.
The landing ring shows where the jump will go. The two ways are as long as
each other and meet again on one big island; after that a few of each kind
turn up on the one way to the far bank.

Every island has a `step`, how many jumps from the near bank it is, and the
islands after it in `next`. The progress bar and the otter go by the step,
so either way is the same distance across and an otter waiting four jumps on
is waiting on whichever way the frog takes.

## The frog model

The frog is `models/bullfrog_swim.glb` — an animated bullfrog with three
animations, `IdleCroak`, `Hop` and `Swim` — which is 27 MB and half a million
triangles, so it is not shipped as it is and is kept out of git. (It is
`models/bullfrog_animated.glb`, the first one, with `Swim` added.) The game uses
two slimmed copies of it in `src/assets`, made with gltf-transform:

```bash
npx @gltf-transform/cli@4 optimize models/bullfrog_swim.glb src/assets/frog.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --simplify true --simplify-ratio 0.07 --simplify-error 0.002 \
  --join false --flatten false

npx @gltf-transform/cli@4 optimize models/bullfrog_swim.glb src/assets/frog-crowd.glb \
  --compress meshopt --texture-compress webp --texture-size 512 \
  --simplify true --simplify-ratio 0.012 --simplify-error 0.01 \
  --join false --flatten false
```

`frog.glb` (about 1 MB, 31,000 triangles) is the frog you play.
`frog-crowd.glb` (about 400 KB, a sixth of that) is the crowd on the far bank:
eighteen of the full one took a frame from 9 ms to 41 ms on a laptop, and at
their size on the screen the light one looks the same. Both are meshopt
compressed, which three's GLTFLoader reads with the MeshoptDecoder that
`entities/frogModel.ts` gives it.

Run them again if the model changes. If its animations change, check the
times in `HOP` in `src/config.ts` — they were measured from the `Hop`
animation's bones, and the game shows the part of it that matches what the
frog is doing rather than playing it through.

## The music

`src/audio/splash-and-pluck.m4a` is "Splash and Pluck", the background music,
played on a loop by `src/core/music.ts`. It arrived as Opus inside an `.m4a`,
which an iPad will not play, so it was decoded in the browser to a WAV and
converted to AAC, 96 kbps stereo, with macOS's own `afconvert`:

```bash
afconvert -f m4af -d aac -b 96000 music.wav src/audio/splash-and-pluck.m4a
```

It starts on the first touch, fades in, loops without a gap, goes quiet while
the page is hidden, and the sound switch in the top right mutes it.

The frog's own noises go through the same audio, so the switch mutes them
too: a plop and a splash when it lands in the water, and a snap and a gulp
when it eats flies. Both are made in code in `music.ts`, from a few notes and
some filtered noise, with no sound files.

## The otter

The otter is `models/otter_animated.glb` (15 MB, kept out of git like the
frog's), slimmed the same way into `src/assets/otter.glb`, about 500 KB:

```bash
npx @gltf-transform/cli@4 optimize models/otter_animated.glb src/assets/otter.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --simplify true --simplify-ratio 0.07 --simplify-error 0.002 \
  --join false --flatten false
```

It is about 3.8 metres long, nose to tail, so that the frog
fits in its mouth at its own size.

It turns up four to nine times a game, on islands picked at random each game, and
on any island the frog sits on for too long — four to ten seconds, a new
random time every landing, never on a bank or a toadstool. Either way it
swims in (`Swim`), leaps out of the water and back in short of the island as a
warning (`Leap`), then leaps again onto the island and pounces and eats the
frog (`Leap` cut short as it lands, then `PounceBite`) — and the game starts
again from the near bank. Jump before the bite and it turns and dives away
— and stalks you: it swims along beside you, diving off the island into the
water first if it was up on it, and comes for the island you land on —
diving under to the other side of it if there is no room on this side to land
in front of the frog — until
you are two islands on from where it first came for you, when it dives
(`Dive`) and goes. One jump is not enough to get away. A frog that jumps off its island before it has turned up meets it a
little further on, so even one that never stops still meets it. The times in its
animations are in `OTTER` in `src/config.ts`, measured from its bones —
check them if the animations change. Its fur's white sheen is switched off in
`entities/otter.ts`: three drew it as a pale glow over the whole animal.
