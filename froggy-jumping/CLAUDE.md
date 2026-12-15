# Working on Froggy jumping

A self-contained 3D web game in this repo of games. TypeScript + Three.js +
Vite, built to one `index.html` that the gallery in the repo root publishes.
This file is how to work on it; see the root `README.md` and the `bee` game for
the wider patterns.

## Commands

```bash
npm --prefix froggy-jumping run dev         # dev server, hot reload
npm --prefix froggy-jumping run typecheck   # tsc --noEmit
npm --prefix froggy-jumping run build       # typechecks, then one self-contained dist/index.html
```

Formatting and linting are the repo's, run from the root:

```bash
npm run format                       # prettier --write .
npm run lint                         # eslint .
```

**Run `npm run format` before every commit**, not as a follow-up — an
unformatted commit makes the next format a diff about nothing.

Always typecheck before calling a change done; `npm --prefix froggy-jumping run build`
does it for you.

**Before pushing, build the whole repo** — `npm run format && npm run lint &&
npm --prefix site run build` from the root. Building this game alone is not the
same thing: the gallery build is what stages what actually gets published, and
it is what a push puts in front of somebody. Fix whatever it finds before
pushing, not after.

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

```
src/
  main.ts        the way in
  game.ts        the frog's jumping, landing, swimming back, the camera
  config.ts      every tunable number, grouped, with the reason beside it
  entities/      the frog — the animated bullfrog, shown by the part of
                 each animation that matches what it is doing — and the
                 otter that comes for a frog sitting too long
  render/        the sky, the sun and the water (three's Water, with its
                 ripples made in code), and the V of the wake the frog
                 leaves swimming
  world/         lake.ts lays out the islands, hoops and flies from a
                 seed, every island inside a full jump of the one before
                 from the worst spot on it — dividing into a mossy way and
                 a wobbly way a quarter across, which meet again — and the
                 shore round them, an uneven circle with the two banks on
                 it; islands.ts, pickups.ts and shore.ts make them into
                 meshes
  ui/            the HUD: the bar, the points, the hold-to-jump ring
  assets/        images and models (imported by Vite; empty to start)
index.html       the entry point; the app mounts into #app
vite.config.ts   single-file build, relative base, .glb treated as an asset
card.png         the gallery thumbnail: the frog face on, sitting on a
                 toadstool, drawn by the game itself at 1280×800
game.json        title, description and status, read by site/build.mjs
```

## Publishing

`game.json` has a `status`:

- `"development"` (the default) lists the game in the gallery's **In
  Development** section, marked as unfinished and buggy.
- `"published"` moves it into the main list of games.

Change it only when the game is actually ready to be played.

## Verifying a change

There is no test suite; verify by running the game and driving it. In a dev
build you can reach the live scene from the browser console. Measure anything
numeric in the running game rather than eyeballing it.

When testing a **built** copy served by the gallery, a service worker may hand
you the previous build — hard-reload or clear the caches, or you will be
debugging a page that no longer exists.
