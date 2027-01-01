# Pets

You run a little dog groomer's. Open the shop, choose who is next, and do
whatever you like to them. There is nothing to win and nothing can go wrong:
when you are pleased with a dog you take its photograph, which goes up on the
wall, and there is always another one waiting.

TypeScript + Three.js + Vite, built to one `index.html` and published by the
gallery in the repo root.

## Playing it

- **Sixteen breeds**: Hungarian sheepdog, Korean Jindo, poodle, pug, Pomeranian, Maltese, cockapoo, corgi,
  bulldog, sheepdog, blue heeler, dachshund, border collie, Labrador, chow chow
  and Irish wolfhound. They all come in muddy.
- **Four stations**, on the buttons beside the tools. The bath has shampoo, a
  scrubber, bubble bath, a big bucket of water and a shower, and soap makes the water foam. Dry and brush has a hairdryer and a brush. Dye and cut has a shaver,
  scissors, a spray that makes hair grow, thirteen colours of dye and four patterned cans, which spray whatever colour you
  picked last. Dressing up has twenty-two things to wear.
- **Rub a tool on the dog** to use it. Dyes mix where they meet, as paint does:
  blue over yellow is green, and the brush blends them. The
  hand smudges them, like finger painting. The shower
  washes dye out again, and shampoo makes it quicker.
- **The can with a paw on** is the dog's own colour. It takes dye off again,
  and brings back any patches just as they were.
- **The shaver** goes straight down to pink skin. Scissors take a while to get
  there. The growing spray brings it back, and past its own length it goes long
  and shaggy.
- **The challenge of the day** is behind the star. It is a creature to turn a dog
  into or a set of colours to stick to, the same one all day, and you can ask for
  another. Nobody checks: the star just turns into a picture of it.
- **Bubble bath** fills the tub with foam. Keep pouring, and it comes over the
  side and away across the floor.
- **Drag right down** to look up from underneath. The table turns to glass, so
  tummies can be reached.
- **The Hungarian sheepdog** comes in real ropes. A stroke of the scissors takes
  them off and leaves it fluffy, curly and silver, with its ears up; the growing
  spray brings them back.
- **The bucket** hangs over the bath. Tap, and it tips the lot over the dog and
  gets nearly all of it clean in one go. Once there are only a few specks of mud
  left, washing anywhere gets rid of them.
- **Bubble bath** can be poured on the dog or straight into the water.
- **The brush** catches the hair and pulls it, until it slips out and springs
  back.
- **Treats** are behind the biscuit button: six of them, all things a real dog
  may have. Tap one and it is thrown, caught and crunched up, and the dog jumps
  for joy. Nobody has to: a dog here is never hungry.
- **Tap a thing to wear** and it goes on where it belongs. **Drag it** and it
  goes wherever you drop it: a crown on a tail, a collar round a leg. Drag it
  off the dog to take it off. The dots change its colour.
- **Drag beside the dog** to turn it round and look from higher or lower, all the
  way up to straight down on its back. Pinch to go closer, or use the round
  buttons.
- **Share**, under a photograph, puts the picture and the dog itself where a link
  can find them, and shows the page the link goes to: the dog going round on a
  table, the photograph, and a button that copies the link. The dog can be given
  a name first, which goes on that page.
- **Download 3D dog**, on that page, saves the dog as a `.glb` for other apps, with
  its fur, its dye and its clothes. The page opens from **Shared** in the gallery as
  well.
- **한글** turns all the writing into Korean, and **ABC** turns it back. It starts
  in whichever the tablet is in, and remembers what was chosen.
- **The two little dogs**, by the round buttons, choose how big it is, from tiny
  to giant. The next dog comes in its own size.
- **The camera** takes a photograph. **The picture frame** by the sound button
  is the gallery, where they all hang: tap one to see it big, go through them,
  save it or throw it away. **My dogs** on the street goes there too. Its second
  tab has the dogs that were shared from this tablet, each of which opens its
  page, with a bin to take it down again. Thirty can be shared at once.
- **A calm tune** plays in the shop. The sound button turns it off with the rest.
- The arrow pointing back undoes the last thing; the one going round starts the
  dog again.

## The writing

Is in English in the code, and `core/korean.ts` has the Korean for each piece of
it. Anything new to read goes on the screen with `write`, `written`, `name` or
`wordButton` instead of `textContent`, and gets a line in there.

## Running it

```bash
npm --prefix pets run dev         # dev server, hot reload
npm --prefix pets run typecheck   # tsc --noEmit
npm --prefix pets run build       # typechecks, then one dist/index.html
```

## Layout

```
src/
  config.ts          every number worth turning
  challenges.ts      what the challenge of the day can be
  tools.ts           what each tool is called and which station it is at
  game.ts            the shop as a whole: camera, fingers, tools, photographs
  dog/
    shapes.ts        the lumps a dog is made of
    breeds.ts        what is different about each breed
    carve.ts         joins the lumps into one skin, with bones in it
    carver.ts        has that done by a worker, ahead of time
    sculpt.ts        makes what was carved into something `three` can draw
    fur.ts           the shader that draws the coat
    ropes.ts         the ropes of a Hungarian sheepdog, which has those as well
    groom.ts         how long, wet, soapy, muddy and dyed each bit of it is
    face.ts          eyes, eyelids, nose and tongue
    dog.ts           one whole dog, and what it does while it waits
    wear.ts          things to wear, made to measure
  render/
    brush.ts         paints the finished picture over again, in strokes
    painted.ts       three paints for light, and the marks of a brush
    kit.ts           collects coloured shapes into as few meshes as it can
    motes.ts         spray, bubbles, clippings, sparkles and hearts
    stage.ts         renderer, lights and camera
  shop/shop.ts       the building, inside and out
  shop/bucket.ts     the bucket, and what comes out of it
  shop/suds.ts       the foam on the bath
  shop/treats.ts     things to eat, and the eating of them
  share/             sharing a dog: see below
  ui/                the purple board, its paper-cut icons and the stylesheet
  core/              sounds, the tune, the writing, the photograph album, and the zoom lock
  assets/dogs/       a portrait of each breed, for choosing from
```

## Inside Kinsale

The grooming salon in [Kinsale](../kinsale/README.md#jennys-grooming-salon) is this
game, in a frame, at `index.html?in=kinsale`. Then there is a green button in the
corner to go back out to the town, and it starts at choosing a dog, as they have
come in off the street already, with the name of the salon over the dogs. There is no button
for the language, as it is in whichever the town is in. By itself it has none of that,
and the Chofter mark in the corner instead, which goes back to all of the games. All that it knows about
that is in `src/core/host.ts`. Kinsale has a copy of its own, made by its build, so
a change here gets to kinsale.app when that is next built.

## How it works

**The look** is meant to be a painting. `painted.ts` sorts the light on
everything into shade, plain and sun, and `brush.ts` then goes over the whole
picture with an anisotropic Kuwahara filter: every dot takes the colour of the
plainest of four dabs around it, stretched along whichever way the picture runs
there. It is what turns hair into brush strokes, so judge fur with it on.

**A dog** is sculpted from a list of lumps. That is the slowest thing in the
game, so a worker does it (`dog/carver.ts`), and carves the rest of the breeds
while nobody is waiting. The card that was picked wags until its dog is ready.
Without a worker it is done when the dog is chosen. Nothing is loaded. All of its coat is kept per point of its skin, in
`groom.ts`, which is why every tool works anywhere on every breed.

**A shared dog** is stored as a recipe, not a model (`share/recipe.ts`): the
numbers its breed is built from, and what has been done to the hair at each point
of its skin, and what it has on. That is 40 to 110 KB, where the model of it was one
to six megabytes. `share/remake.ts` carves the dog again on the page, puts all that
back, and makes the model there (`share/pack.ts`), which is what `dog.html` grows
fur on (`share/show.ts`). Dogs shared before there were recipes are stored as those
models, and still open.

Nothing in it says "as the breed is", so **changing a breed is always safe**.
**Changing how a dog is carved is not**: one point more or less, and every haircut
is on the wrong bit of dog. `check-carving.mjs` is part of the build and stops it if
that happens; `CARVING` in `dog/carve.ts` says what to do. Sines and cosines are
rounded there, since browsers do not quite agree on them. The number of
`ROPES.knots` is stuck as well.

The page is a second build (`vite build --mode dog`), since a single file can only
hold one. Whoever shares is a random id kept in `localStorage` under `chofter.user`,
with a secret one beside it, `chofter.key`, that proves a dog is theirs to throw
away. The only name that goes with it is the dog's, if it was given one. The server
half is in `/api`: see [site/README.md](../site/README.md#sharing).

**The one that is downloaded is not the one that is stored.** Fur is not something
a file can hold, so even as a model the dog would be bald in any other app. `share/bake.ts` has
the page's own shaders grow the hair once more, and keeps what they make: the skin
over again in `BAKE.layers`, all wearing one picture of the coat, and every rope of
a Hungarian Sheepdog as a tube. It uses nothing in the file that only some apps can
read. It is done on the page when asked for and never stored, and dogs shared long ago
can be downloaded too. Another app lights it in its own way: only the
colours of the coat itself are in the file.

**Hair swings.** Each point's hair is a weight on a spring (`Groom.swing`),
stiff if it is short and floppy if it is long, so it lags when the dog moves. A
brush holds what it touches and drags it (`Groom.pull`) until it has leaned as
far as `SWING.slip`. The lean turns the light and the painted strokes as well as
the hair: without that it moved and nobody could see it. Hair at rest is skipped.

**Clothes** are measured against the dog as it is just then, hair and all, and
are made again whenever the hair changes. Rings such as collars look for
whatever they were dropped on and go round that.

**Photographs** are kept on the device, in IndexedDB (`album.ts`), up to
`ALBUM.most` of them; then the oldest goes. The six newest hang in the shop.

**Old tablets**: when frames run slow, `game.ts` steps down `FUR.layers` and
`FUR.sharp`, drawing less hair, fewer dots and a coarser brush.

The portraits are pictures of the game's own dogs. If a breed changes to look
at, its portrait wants taking again.

**The tune** is our own. `music/calm.py` plays it into `src/assets/calm.mp3`; the
command is at the top of it. It needs numpy and ffmpeg.
