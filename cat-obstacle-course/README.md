# Complicated Course

It is dinner time, and the bowl is on the other side of the house. Get the cat
there: over the bed, past the robot vacuums, across the flooded kitchen, over
the bath on rubber ducks, over a wall of toy bricks, up the stairs, along the
roof beams above a very friendly puppy, through the TV room, between the
sprinklers in the candle room, round a maze with a cucumber after it, through
the gym on the fourth floor, and out of a library by a secret door on the fifth.

A touch-native 3D web game. TypeScript + Three.js + Vite, built to one
self-contained `index.html` and published by the gallery in the repo root.
Everything in it — the cat, the house, the textures and the sounds — is made in
code, but for the family's own: the pictures on the walls (`src/assets/pictures`)
and the voices of the cat and the dog (`src/assets/sounds`).

## Playing it

- **Thumbstick** (or arrows / WASD) — run. Push it a little to walk. Nearly
  straight counts as straight, and a thumb that slides off the ring can still turn round
  at once (`core/thumb.ts`).
- **Jump** (or space).
- **Drag** anywhere else to look round the cat. Up on the stick is always away
  from you, whichever way that is.
- **Curtain** — jump at it and keep pushing to climb.

A cat has nine lives. Being knocked by something, sprayed, landing in water or treading
on something hot or spiky costs one; water puts you back at the edge you fell from.
If the puppy gets you, it licks you (and the first time in a game, does a wee on you), and that is one gone and back to the toy room. Lose all nine and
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
seen, with only its eyes looking out of the washing, and any other is caught, which is a life and back to the door.

Then comes the lava room, where the floor is lava. Jump onto the table and run at the
cups and jugs of water: the cat swipes them off, and where the water lands the lava turns to
rock. A cup makes one step of the way across, a jug makes two, and all of them together reach
the far side. Keep away from the lamp: if that goes in, the lava comes up
and the way across gets thinner. The rock only
floats, so a step sinks under a cat that stops on it, sooner if the lava is high, and comes up
again after. Three blobs of lava leap across by turns, and bubble first to say where from;
being hit by one is a life. A cat that touches the lava leaps
back onto whatever it was last standing on, with its tail smoking and one life down. The lava rolls on the same swell as the sea in the whale's game.

After that is the storage room: wait between the swinging sacks, go up the boxes
and the dust sheet onto the shelves, and jump from stack to stack over the holly (they wobble, more so with a cat on them). Go
round the spiders' webs: one of those holds on to a cat for five seconds, and then
breaks, and the spider runs for it; the cat has web in its eyes for a bit after. Jump over the red strings: each is a tripwire, and what hangs above it
comes down on the cat, which is a life. A
cat that falls off can walk round the holly to the two boxes in the far corner.

Then the midnight maze, seen from above, which is Pac-Man with a cat in it. Eat every
biscuit and all four lots of catnip and the gate at the far end opens. The stick works as an
arcade one did: push the way you want to go next and the cat takes the turning when it gets there.
There is no jumping. Four things live in the pen, and each has the mind of one of the arcade's four:

- the vacuum cleaner always comes straight for the cat, and hurries near the end (Blinky)
- the puppy heads for where the cat is about to be, to get in front of it (Pinky)
- the garden hose goes by where both the cat and the vacuum are, so nobody can tell (Inky)
- the cucumber comes boldly up, loses its nerve and runs home (Clyde)

Every so often they all give up and go to their corners, and all turn round at once when they
do. Catnip makes the cat brave for a few seconds: they go blue and run, and can be booped for 200,
400, 800 and 1600 points, after which there is only a pair of eyes, which goes home and stays there: once eaten,
one is out of the game until the next one. A snack turns up under
the pen twice, and gives a life back; so does every 300 points. The tunnel goes out at one side of
the room and in at the other, and slows down everything but the cat. Being caught is a life,
and back to the doormat, but what is eaten stays eaten,
and they all go a little slower after it.

Up one more flight, on the fourth floor, is the gym. Jump the barbells: two lie still and one
rolls to and fro, and being rolled into is a life. The three running machines go backwards;
green is slow enough to run along, and red is not, unless the cat jumps. Nobody has mopped the
floor after them: running over a wet patch ends flat out on it, and going round or tiptoeing
does not. Then three rows of prickly towels, with a gap in each to go round by. Treading
on one costs a life, and has the cat hopping from foot to foot on bright red paws.
Last is the climbing wall. The holds going up are low on the left and then high in
the middle, so climb and shuffle across; at the top keep going, and the cat turns round and
climbs down the back of it. Jump off instead and it lands on its tummy. After it, two machines blow up great bouncy
balls and send them at wherever the cat is: keep moving, and watch their shadows.

Then Teatime!, a room so full of steam that a cat cannot see much past its own nose. Mugs of tea
and coffee as big as it is stand all about, the colour of the fog and half see-through, so it is
the dark drink in them to look out for. Bump into one, or come down
in one, and it costs a life, and the paws it slopped over go on steaming. Nobody has
cleared up, so the mugs are all over the place and there are spoons, tea bags and biscuits on
the floor. There is always a way between; the mugs steam a little, and the fishy treats are on the way.

Then comes the nursery. Milk has been spilt all over the first part of it, which is as slippery
as the gym floor and leaves white paw prints behind the cat, and two bottles are still rolling
about: being rolled into is a life. The saucer by the wall is for the cat, and gives a life back.
Then there is a baby, who crawls after the cat to give it a cuddle. That only costs three seconds,
and it is slow to turn round, and stays on its mat. Walk on all eight bars of the xylophone
first and it falls asleep for a bit. Behind it a whale blows bubbles, and popping all of them
gives a life back too; and standing on the box in the corner winds it up, until the mouse in it
throws the cat as high as the mobile. Otherwise, at the far end, go up the blocks, along
the moon and the cloud that hang from the mobile, and over the chest of drawers.

Up on the fifth floor there are three rooms before the feeder.

The library has a bottle of ink tipped over in it, too wide to jump. Magic books flap about over
it: ride on one, and jump to the next. Falling in is a life, and inky paw prints for a while. There
looks to be no way out at the other end, but the bookcase is a door. Climb the piles of big
books to the golden one and it swings open.

The log room keeps the wood for the fires. Logs come rolling down it, one on the left and then one
on the right: jump them or go round. Climb over the pile they come from, creep through the hollow
log in the stack behind, and cross the hot coals on the tree stumps. The fire roars, and a second
later spits a spark across the middle of the coals. Coals and sparks each cost a life, and a smoking
bottom, and put the cat back on the stump it was on.

In the music room a big metronome ticks its arm along the floor, to be jumped over. A
drum throws the cat up on top of the loudspeakers. Behind them are four big keys: watch which light
up and step on the same ones in the same order, two of them, then three, then four, and the curtain
opens. A wrong one costs nothing. It just plays again, as it does if nobody has done anything for a
while. On the stage behind it is a grand piano, which the cat plays as it does the other one.

There are secret passages, and nothing to show where. Push at one (jump, for a
picture, a window or anything on the top floor) and the cat pops out somewhere
else. Turning round and going back in is mostly the way on, not the way back:

- the bedroom cupboard leads to the drawing of two people in the kitchen
- the drawing, and the spotty dog in the bathroom, lead to the toy train's tunnel in
  the playroom, whichever end the train is not in
- the tunnel leads to the picture of a person in the puppy's room, short of the gate
- that leads to the curly dog in the TV room
- the big television, from up on its stand, leads to the small cupboard by the piano
- the small cupboard leads to the left-hand window at the bottom of the purple stairs
- the right-hand window, further up them, leads to the first window in the laundry
  room, past the quiet room
- the first tall clock in the storage room leads back to that same window
- the bottom washing machines, from the front or either side, lead to the lava room
- the near left corner of the lava room leads to the last room of all
- the near left corner of the maze leads to the shelf of weights on the right in the gym
- that shelf leads to the big teapot in Teatime!, and the teapot to a window in the nursery
- the globe in the library leads to the near right corner of the log room

## Commands

```bash
npm --prefix cat-obstacle-course run dev         # dev server, hot reload
npm --prefix cat-obstacle-course run typecheck   # tsc --noEmit
npm --prefix cat-obstacle-course run build       # typechecks, then one dist/index.html
```

It is published: `game.json` says `"published"`, which has it in the gallery's
main list. `"development"` would move it back among the unfinished ones.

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
                   feeder, whoever is asleep, the maze, and the four
                   (chasers.ts) that live in it
  world/
    house.ts         the rooms, the furniture, and what is solid
    books.ts         the bookcase, and what a cat reads
    maze.ts          the plan of the maze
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
- **There is only one dog.** The attic, the laundry room and the maze take turns with
  its body, and the maze gives it back the size and colour it was (`Pup.release`).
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
