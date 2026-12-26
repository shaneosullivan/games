# Chofter Games

Little web games, and the site that publishes them: **games.chofter.com**.

Everything here is static. There is no server-side code anywhere in the repo —
each game builds to plain files, the gallery is generated HTML, and the whole
thing deploys as a folder.

```
.
├── bee/               Bee Quest — a 3D bee game for iPad (TypeScript + Three.js)
├── cat-obstacle-course/  Complicated Course — a cat crossing a house to its dinner
├── eat-em-up/         Eat em up — a 3D caterpillar game for iPad (TypeScript + Three.js)
├── froggy-jumping/    Froggy jumping — hop across a lake as a frog (TypeScript + Three.js)
├── penguin/           Penguin — slide down a snowy mountain on your tummy
├── pets/              Pets — a dog groomer's shop, painted like a film (in development)
├── squirrel-glider/   Squirrel Glider — glide the length of a mountain valley
├── the-chase/         The Chase — a hare running home ahead of three wolfhounds
├── vroom/             Vroom — race a lap, then draw your own track (in development)
├── whale/             Whale — swim a coral reef as a beluga
├── scripts/           the new-game scaffold and the .glb model tools
├── shared/            the few widgets the games have in common
├── site/              the gallery that lists the games and publishes them
└── README.md          you are here
```

## The games

| Game                                                    | What it is                                                                                                                                                                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [**Bee Quest**](bee/README.md)                          | Fly a bee, found a hive, feed the brood, see off a wasp, get the honey home past a bear, hop a river of frogs and net the ants. Built for a child on an iPad.                                                                  |
| [**Eat em up**](eat-em-up/README.md)                    | Be a caterpillar in a friendly wood. Eat leaves, flowers, berries, fruit, mushrooms and grass; climb the trees and the rocks for the ones out of reach; grow as you go, and turn into a butterfly. Nothing in it can hurt you. |
| [**Froggy jumping**](froggy-jumping/README.md)          | Be a frog and hop from island to island across a lake. Hold to jump further, leap through the hoops and the flies for points, and bounce off the red toadstools.                                                               |
| [**Penguin**](penguin/README.md)                        | Slide down a snowy mountain on your tummy. Scoop up the fish, go round the trees, burst through the snowmen, and shoot off the ice at the bottom into the sea.                                                                 |
| [**Squirrel Glider**](squirrel-glider/README.md)        | Jump off a cliff as a flying squirrel and glide a whole mountain valley. Follow the acorns through the glowing arches, ride the rising air by the walls, and land in the big red net.                                          |
| [**The Chase**](the-chase/README.md)                    | Be a hare with three Irish wolfhounds after you. Jump the logs and boulders, run through the hollow ones, go round the trees, and get home to the burrow.                                                                      |
| [**Whale**](whale/README.md)                            | Swim a coral reef as a beluga. Eat the fish, dodge the plastic, come up for air and breach. Find the shipwreck, and the black hole where you hunt by sonar.                                                                    |
| [**Complicated Course**](cat-obstacle-course/README.md) | Be a cat, and get across the house to your dinner: over the bed, past the robot vacuums, through a flooded kitchen, over the bath on rubber ducks and along the beams above the dog.                                           |
| [**Pets**](pets/README.md)                              | You run a little dog groomer's: wash, cut, fluff, dye and dress up fifteen kinds of dog. _In development._                                                                                                                     |
| [**Vroom**](vroom/README.md)                            | Race a lap, hold it sideways through the corners, then draw a track of your own. _In development._                                                                                                                             |

The gallery also links out to native apps on the App Store (Mazers, Super
Bubbly, Kidz Fun Art). Those aren't in this repo — they're listed by hand in
`site/build.mjs`.

## Building the whole site

```bash
npm --prefix site run build
```

That builds every game, then the gallery, into `site/dist/` — which is entirely
self-contained. Deploy that folder and nothing else.

```bash
npm --prefix site run serve      # preview it at http://localhost:4173
```

`site/dist` is gitignored, so this is meant to run in CI. On Vercel:

| Field            | Value                                                             |
| ---------------- | ----------------------------------------------------------------- |
| Build Command    | `node site/build.mjs`                                             |
| Output Directory | `site/dist`                                                       |
| Install Command  | _(leave empty — the build installs each game's own dependencies)_ |

## Formatting and lint

Prettier and ESLint are configured once at the root and cover every project:

```bash
npm install        # once
npm run format     # prettier --write .
npm run lint       # eslint .
```

The settings are copied from the syncawesome repo, so code moves between the
two without reformatting.

## Working on one game

Each game is a self-contained npm project with its own dependencies and its own
dev server. Nothing is shared between them, and the gallery discovers them by
looking for top-level folders with a `build` script.

```bash
npm --prefix bee run dev         # http://localhost:5173, hot reload
npm --prefix bee run build       # one self-contained dist/index.html
```

See [bee/README.md](bee/README.md) for how to play it, what's built, and how
the game itself is put together.

## Adding a game

The quick way is the scaffold:

```bash
npm run new-game -- "My Game"
```

It makes a `my-game/` folder that works like the bee: a `game.json`, the same
TypeScript / Vite / formatting setup, a starter 3D scene (a red ball on a green
field you move with a finger, WASD/arrows and space to jump), a `card.png`, a
README and a CLAUDE.md — with its node modules installed. It starts life in the
gallery's **In Development** section (`"status": "development"` in `game.json`);
change that to `"published"` when it's ready and it moves to the main list.

By hand, any top-level folder with a `package.json` whose `build` script writes
to `dist/` will do. The gallery finds it, builds it, stages it at
`/games/<folder>/`, and gives it a card. A `card.png` and a `game.json` with a
title, description and status make the card look deliberate rather than
generated.

The details — card sizes, the `base: './'` requirement, the PWA and offline
plumbing — are in [site/README.md](site/README.md).

## Installing it

The gallery is a PWA. Add it to a home screen and it runs full-screen under the
Chofter icon; games open inside it rather than in a browser. Each game also has
its own manifest, so a game can be installed on its own.

A running copy checks for new builds once a minute and offers a reload when the
site has been deployed over the top of it. That's in
[site/README.md](site/README.md#telling-a-running-app-its-out-of-date).

## Licence

MIT — see [LICENSE](LICENSE).

## Working on this with Claude Code

[CLAUDE.md](CLAUDE.md) is the orientation doc: layout, conventions, how to
verify a change in a real browser, and the mistakes that have already been made
here once.
