# Complicated Course

It is dinner time, and the bowl is on the other side of the house. Get the cat
there: over the bed, past the robot vacuums, across the flooded kitchen, over
the bath on rubber ducks, over a wall of toy bricks, up the stairs, along the
roof beams above a very friendly puppy, through the TV room, and between the
sprinklers in the candle room.

A touch-native 3D web game. TypeScript + Three.js + Vite, built to one
self-contained `index.html` and published by the gallery in the repo root.
Everything in it — the cat, the house, the textures and the sounds — is made in
code, but for the family's own: the pictures on the walls (`src/assets/pictures`)
and the voices of the cat and the dog (`src/assets/sounds`).

## Playing it

- **Thumbstick** (or arrows / WASD) — run. Push it a little to walk.
- **Jump** (or space).
- **Drag** anywhere else to look round the cat. Up on the stick is always away
  from you, whichever way that is.
- **Curtain** — jump at it and keep pushing to climb.

A cat has nine lives. Being knocked by something, sprayed, landing in water or treading
on something hot or spiky costs one; water puts you back at the edge you fell from.
If the puppy gets you, that is one gone and back to the toy room. Lose all nine and
it is back to the beginning.

There are fishy treats and mice to catch along the way, and a cake in the
kitchen and popcorn in the TV room that are there to be eaten. None of them are needed to finish. Leave the
cat alone and it sits down, and then it has a wash. Put it on the piano, or the stool, and it
sits itself down and plays "The Entertainer" (Scott Joplin, 1902, so out of copyright).

On the top floor somebody is asleep. Running, landing on bare boards, loose
boards (look for the gaps and the nails) and rubber mice all make noise; rugs and the bed do not. Go
slowly, or in short dashes. Fill the bar and they wake up: that is a life, and back
to the door of the room.

Next to that is the laundry room, and the dog is loose in it. It digs in a heap of
washing for a while, barks, and then comes looking: a cat down in a basket is not
seen, with only its eyes looking out of the washing, and any other is caught, which is a life and back to the door. The way out is
shut until the cat has caught the red dot of a laser pointer, which darts away six times and then lets itself be caught.

After that is the storage room: wait between the swinging sacks, go up the boxes
and the dust sheet onto the shelves, and jump from stack to stack over the holly. Go
round the spiders' webs: one of those holds on to a cat for five seconds, and then
breaks, and the spider runs for it; the cat has web in its eyes for a bit after. Jump over the red strings: each is a tripwire, and what hangs above it
comes down on the cat, which is a life. A
cat that falls off can walk round the holly to the box in the far corner.

There are five secret passages, and nothing to show where. Push at one end (jump,
for a picture) and the cat pops out of the other, which is in the next
room; go back in and it comes back:

- the bedroom cupboard, and a fish picture half way along the living room
- the kitchen drawing of two people, and a fish picture at the start of the bathroom
- the spotty dog in the bathroom, and the holes the toy train goes in and out of in the
  playroom, whichever the train is not in
- the big television, from up on its stand, and a fish picture in the candle room,
  beyond the last of the sprinklers
- the small cupboard in the candle room, and a fish picture behind the bed in the
  quiet room, past whoever is asleep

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
    breeds.ts        the cats to choose from, and how each is coloured
    figure.ts        the shape of each, out of the one sculpted body
    coat.ts          colours, stripes, and the fur
    face.ts          eyes, lids, nose, whiskers, collar
    strap.ts         cuts a collar to fit the neck it is for (the dog's too)
    legs.ts          joints worked back from where a paw is (the dog's too)
    rig.ts           every pose
  dog/             the same for the dog: body, face, rig
  entities/        the cat and the dog as things that move; mice, treats, cake,
                   popcorn, the television, the sprinklers, the piano, the
                   feeder, and whoever is asleep
  world/
    house.ts         the rooms, the furniture, and what is solid
    books.ts         the bookcase, and what a cat reads
    pictures.ts      the family's pictures, and how one is hung
    movers.ts        vacuums, tray, ducks, wool, train, balls, cars
    ground.ts        soft shading where furniture meets the floor
    kit.ts           collects painted shapes into one mesh
  render/          the stage, what things are made of, and the plain way of
                   drawing it all
  core/, ui/       loop, sounds, zoom lock, tune.ts (what the piano plays, as
                   MIDI notes), and pace.ts, which gives up
                   looks for speed; readouts, cards, the cat picker
```

## Architecture

Things that have to stay true, most of them because they once were not:

- **There are two ways of drawing everything.** `render/plain.ts` is for old
  iPads: light worked out at the corners of things and not at every pixel, no
  shadows, one small picture for all the grain. `Pace` picks. It swaps the
  shader under each `MeshStandardMaterial` it has been shown, so a material made
  after the game has started needs `learn()`, and a new look added in
  `onBeforeCompile` needs a plain version too. Anything that moves over the floor
  needs a `softSpot`, or it floats. Look at both before saying it is done:
  `game.pace.set(0)` and `game.pace.set(4)`.
- **The house is drawn for an old iPad.** A room no doorway shows is left out
  (`House.look`), which holds only while the walls between rooms are too tall to
  see over and have one opening each. Furniture is see-through only between the
  camera and the cat. New things in a room belong in that room's group, or ask
  `house.sees` whether to show.
- **Distances through the house are `d`, and z is always `-d`.** Everything in
  `world/` is placed by x and d, with y its _underside_.
- **What you see and what you hit are separate.** A piece of furniture is drawn
  with `k.box(...)` and made solid with `this.block(...)`, next to each other.
  Move one and move the other. Nothing may be drawn that can be walked
  through; only bubbles, rugs and spilt popcorn are left out on purpose.
- **There are three floors.** The upper two are `UPSTAIRS` and `TOP` high. A room gives its own
  height (`floor0`), and both the kit and `block` count from it; `TREATS`,
  `MICE` and movers are given in heights from the ground.
- **A room added later says so** (`late`). Windows and pictures take turns along
  the house, and without that every one after it would change places.
- **A solid can be more than solid**: `climbs` (a curtain), `springs` (a
  mattress), `hurts` (a hob, a plug, small bricks), `shoves` (a vacuum).
- **Heights and gaps are set against `CAT.jump`.** A jump clears 1.96 units and
  the cat pulls itself up another 0.35, so 2.3 is a wall. The playroom bricks,
  the worktops and the stair gates rely on that.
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
- **`LookAround` is made after the stick**, because a finger the stick has taken
  is one whose default it has prevented, and it can only see that second.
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
