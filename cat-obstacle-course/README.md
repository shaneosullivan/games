# Cat Obstacle Course

It is dinner time, and the bowl is on the other side of the house. Get the cat
there: over the bed, past the robot vacuums, across the flooded kitchen, over
the bath on rubber ducks, through the playroom and up the blocks.

A touch-native 3D web game. TypeScript + Three.js + Vite, built to one
self-contained `index.html` and published by the gallery in the repo root.
Everything in it — the cat, the house, the textures and the sounds — is made in
code; there are no model, picture or sound files.

## Playing it

- **Thumbstick** (or arrows / WASD) — run. Push it a little to walk.
- **Jump** (or space).

Bumping into something that moves shoves you. Falling in water puts you back on
the last dry floor. There are twenty treats, one of them somewhere you have to
think about. Leave the cat alone and it sits down, and then it has a wash.

## Commands

```bash
npm --prefix cat-obstacle-course run dev         # dev server, hot reload
npm --prefix cat-obstacle-course run typecheck   # tsc --noEmit
npm --prefix cat-obstacle-course run build       # typechecks, then one dist/index.html
```

`game.json` has it as `"development"`. Change that to `"published"` to move it
into the gallery's main list.

## Layout

```
src/
  config.ts        every tunable number
  game.ts          owns everything, and says what happens when
  cat/             what the cat looks like and how it moves its body
    bones.ts         the skeleton
    sculpt.ts        the body, as soft shapes with one skin drawn round them
    coat.ts          colours, stripes, and the fur
    face.ts          eyes, lids, nose, whiskers, collar
    rig.ts           every pose, and the legs worked back from the paws
  entities/        the cat as a thing that collides; the treats; the feeder
  world/
    house.ts         the rooms, the furniture, and what is solid
    books.ts         the bookcase, and what a cat reads
    movers.ts        vacuums, tray, ducks, wool, train
    ground.ts        soft shading where furniture meets the floor
    kit.ts           collects painted shapes into one mesh
  render/          the stage, and what things are made of
  core/, ui/       loop, sounds, zoom lock; readouts and cards
```

## Architecture

Things that have to stay true, most of them because they once were not:

- **Distances through the house are `d`, and z is always `-d`.** Everything in
  `world/` is placed by x and d, with y its _underside_.
- **What you see and what you hit are separate.** A piece of furniture is drawn
  with `k.box(...)` and made solid with `this.block(...)`, next to each other.
  Move one and move the other.
- **Heights and gaps are set against `CAT.jump`.** A jump clears 1.96 units and
  the cat pulls itself up another 0.35, so 2.3 is a wall. The playroom blocks
  and the worktops rely on that.
- **The paws lead and the legs follow.** A pose says where each paw is; the
  joints are solved from it. On the ground a paw moves back exactly as fast as
  the cat moves forward, so it does not slide — which is why speed is divided
  by `CAT.size` before the rig sees it.
- **Fur is layers of skin** with more missing the further out they are. Hairs
  finer than a pixel sparkle, so the shader drops them with distance.
- **`fadeInFront` replaces a material's `onBeforeCompile`**, so `texture()` has
  to go on after it. The other way round, everything loses its grain.
- **A door wall vanishes once the cat is through it**, since the camera is
  still on the far side. A hole just around the cat would hide the next room.
- **The first frame can be stamped before the loop started.** `loop.ts` never
  passes on a negative frame.

## Checking a change

`window.game` is the live game. Stop the loop and step it by hand:

```js
const g = window.game;
g.loop.stop();
g.begin();
g.cat.place(0, 0, 43); // x, height, d
for (let i = 0; i < 60; i++) {
  g.stick.y = -1;
  g.update(1 / 60);
  g.render(1, 1 / 60);
}
```
