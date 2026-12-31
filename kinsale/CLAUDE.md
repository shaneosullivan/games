# Working on Kinsale

A self-contained 3D web game in this repo of games. TypeScript + Three.js +
Vite, built to one `index.html` that the gallery in the repo root publishes.
This file is how to work on it; see the root `README.md` and the `bee` game for
the wider patterns.

## Commands

```bash
npm --prefix kinsale run dev         # dev server, hot reload
npm --prefix kinsale run typecheck   # tsc --noEmit
npm --prefix kinsale run build       # typechecks, then one self-contained dist/index.html
```

Formatting and linting are the repo's, run from the root:

```bash
npm run format                       # prettier --write .
npm run lint                         # eslint .
```

**Run `npm run format` before every commit**, not as a follow-up — an
unformatted commit makes the next format a diff about nothing.

Always typecheck before calling a change done; `npm --prefix kinsale run build`
does it for you.

**Before pushing, build the whole repo** — `npm run format && npm run lint &&
npm --prefix site run build` from the root. Building this game alone is not the
same thing: the gallery build is what stages what actually gets published, and
it is what a push puts in front of somebody. Fix whatever it finds before
pushing, not after.

## Korean and English

The flags on the gallery's front page choose the language for every game. Say
everything a child can read through `t()` from `src/core/words.ts`, and give it a
line of Korean in `src/core/korean.ts`. The game's title and description for the
gallery go in `game.json`, as `"korean": {"title": …, "description": …}`.

## House style

Copied from the rest of the repo, so code moves between games unchanged: double
quotes, no bracket spacing, no parens on single-arg arrows, trailing commas, 80
columns, braces on every `if`, and `Array<T>` over `T[]`. The configs
(`.prettierrc.cjs`, `eslint.config.js`) live at the repo root and cover this
folder automatically.

- **Prefer generating 3D assets in code** — merged primitives with vertex
  colours, toon-shaded, one draw call per assembly — the way the bee game does.
  Model files are the exception, for the few things worth them.
- **Comments explain why, not what.** Record a constraint or a decision that
  isn't visible from the code.
- Keep tunable numbers together and named, not as magic numbers at the call
  site.

## Layout

See [README.md](README.md) for the full list and where the data comes from.
The short of it:

- `tools/` fetches real map and elevation data and boils it down to
  `src/assets/kinsale-map.bin`. **Never edit the `.bin`**: change
  `tools/build-map.mjs` and run it.
- `src/assets/kinsale-town.bin` is what the game loads: that map with the slow
  sums already done, by the game's own code (`src/bake.ts`). The pre-commit hook
  and the build remake it when the code it came from changes, going by
  `kinsale-town.made`; nothing that only touches the rest of the game does. If a merge
  conflicts in it, take either and run `node tools/bake.mjs`.
- Anything slow to work out with a short answer belongs in the bake; shapes
  don't, as they are far quicker made than downloaded. In code run a million
  times, `Math.hypot` and `**` are several times slower than writing it out.
- `src/world/` turns that file into meshes when the game starts. How things
  look is decided there and in `src/config.ts`, not in the map file.
- The world is metres, **+x east, +z south**, origin in the middle of town.
- The camera is kept out of buildings by `world/solids.ts`: each one's outline,
  and its roof as read off the meshes when they are made. A building on the map
  is in it already; masonry drawn with `thickWall()` is too. Anything else big
  enough to fly into needs a `solids.add()`.
- Anything laid on the ground uses `heightAt()` from `world/mapData.ts`, which
  reads the same two triangles per square that the ground is drawn with.
- `.cache/` is gitignored: raw downloads, reference photos and the lists of
  their URLs. Nothing in it is published.
- The lists of building, road and area kinds are numbered by position, and are
  written twice: in `tools/build-map.mjs` and `src/world/mapData.ts`. Add to
  the end of one, in both, never the middle.

## Publishing

`game.json` has a `status`:

- `"development"` (the default) lists the game in the gallery's **In
  Development** section, marked as unfinished and buggy.
- `"published"` moves it into the main list of games.

Change it only when the game is actually ready to be played.

## Verifying a change

**On localhost, load only the spot you are checking**, by putting its latitude,
longitude and a radius in metres after the address:

    http://localhost:5175/#near=51.7021,-8.5213,150

That takes about 6 seconds, where the whole town takes about 20. Load the whole
town only when the check cannot be done without it: `kinsale.audit()`, how fast
it draws or loads, views from far off or high up, tours and the way in from space,
or anything that goes across the town. It only works in a dev build, so a built
copy always loads everything. What is left out is in
[README.md](README.md#loading-only-one-spot).

There is no test suite; verify by running the game and driving it. In a dev
build `window.kinsale` holds the scene, the camera, the map and `fly`;
`kinsale.fly.lookFrom(x, y, z, atX, atY, atZ)` puts the camera anywhere. Measure anything
numeric in the running game rather than eyeballing it.

When testing a **built** copy served by the gallery, a service worker may hand
you the previous build — hard-reload or clear the caches, or you will be
debugging a page that no longer exists.
