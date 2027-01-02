# Kinsale

The town of Kinsale, Co. Cork, and its harbour, in 3D: the painted streets, the
quays and marinas, Scilly and Summercove, Charles Fort, James Fort and its
blockhouse, the Dock beach, the bridge over the Bandon, and Sandycove with its
island and slip. About 5 km across and 6 km down in full detail, with the hills beyond it out to the horizon.

This is the first step of a Kinsale game — the place itself. For now you fly
round it: the stick moves, a drag anywhere off it turns your head (or, with Shift
held on a keyboard, slides you sideways and up), a pinch brings
the camera nearer or further (or, with a body of "None", takes you to what is
between your fingers, or away from it), ▲ and ▼ go up and down, and the buttons along the top jump to
the sights. On a phone those are behind the pin in the corner.

```bash
npm --prefix kinsale run dev     # look at it
npm --prefix kinsale run build   # typecheck, then build
```

## Where it comes from

Nothing in the town is placed by hand. What is where comes from real data:

| What                                                                                 | From                                                                                                                  | Asks for                                                                                                                                                                          |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3,700 building outlines, every road and path, hedges, walls, woods, piers, the coast | [OpenStreetMap](https://www.openstreetmap.org/copyright), through the Overpass API                                    | © OpenStreetMap contributors, ODbL                                                                                                                                                |
| The shape of the hills                                                               | [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) on AWS open data                               | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved                                  |
| The ground of the town front, Scilly, Ardbrack, some of Summercove, and Belgooly     | [Open topographic LiDAR](https://data.gov.ie/en_GB/dataset/open-topographic-lidar-data), the OPW's 2 m survey of 2006 | "Contains Irish Public Sector Data (Geological Survey Ireland & the Office of Public Works) licensed under a Creative Commons Attribution 4.0 International (CC BY 4.0) licence." |
| The far hills on the horizon                                                         | [Terrain tiles](https://registry.opendata.aws/terrain-tiles/) on AWS open data (Mapzen/Tilezen)                       | credits in the data set's own listing                                                                                                                                             |

The credit to OpenStreetMap is on screen, as its licence asks. The two for
the ground are at the foot of the dialog behind the two hands.

Three scripts turn that into the one file the game loads:

```bash
node kinsale/tools/fetch.mjs       # downloads into kinsale/.cache (gitignored)
node kinsale/tools/fetch.mjs grow  # or only what CORE_BBOX has grown by, northward
node kinsale/tools/build-map.mjs   # writes src/assets/kinsale-map.bin, ~1.8 MB
node kinsale/tools/bake.mjs        # writes src/assets/kinsale-town.bin, the one loaded
```

The last one is run by the commit hook and the build, but only when the code that
shapes the town has changed (`kinsale-town.made` says what it was made from), and
it leaves the file alone if it comes out the same: it is 1.5 MB more in git each
time it does not.

`build-map.mjs` decides what is **where**: it traces the coast to 2 m, writes
the ground so that it crosses sea level exactly on that line, and packs every
outline as plain points in metres. The game decides how things **look**, when it
starts: `src/world/` raises walls and roofs from the outlines, lays roads on the
ground, plants the woods and the hedges, moors the boats. So a house's colour or
a hedge's height is tuned in `src/config.ts` without rebuilding the map.

`bake.mjs` runs the part of the game's own code that takes long to work out and
little to write down, so that nobody waits for it: the ground levelled for the
roads and pitches, the sea walls, the way to each front door, and where there is
a hedge. It needs no downloads and never has to be run by hand. A pre-commit hook
(`.githooks/pre-commit`, turned on by `npm install` at the top of the repo) runs
it when the game's code has changed, and so do the build and the dev server if
the file is not what the code would make.

What the map cannot say — how tall, what roof, what colour — is worked out by
rule (`src/world/buildings.ts`) and set right by name for the buildings
somebody would look for. The two forts are built by hand in
`src/world/landmarks.ts`, on the lines the map gives for their ramparts.

### Looking at the real buildings

The map knows where a building's walls are and nothing about what it looks
like. For the old streets that comes from looking: `tools/survey-plan.mjs`
works out, for every building near a street, the spot on the road square-on to
its front and the bearing to face it, and writes lists of street-level viewer
links into `.cache/survey/`. Each is looked at and what is there written down
in `tools/survey/*.json` — floors, wall colour and finish, roof, whether the
ground floor is a house or a shop or a pub, the shopfront's colour and the
name over the door.

`build-map.mjs` folds those records into the map file, and
`src/world/buildings.ts` builds each surveyed building to match. Nothing is
copied from any imagery: no pixels, no textures. The walls, windows, doors and
shop signs are all drawn by the game from those written facts.

`tools/survey/schools.json` and `hotels.json` are written by hand in the same
form, from published photographs: each block's height, walls and roof. The
`z-` files were written later from Street View, photographs from the air and
the satellite picture — the Mill Wheel, the pier, High Road, Scilly, the
schools, Ballinacubby — and win where they and an earlier file disagree. Where
the map draws as one outline what is really several blocks of different
heights — the community school, the Trident, Actons — `SPLITS` in
`build-map.mjs` cuts the outline into them first.

What the map has not got at all goes in `build-map.mjs` too: `EXTRA_BUILDINGS`,
`EXTRA_AREAS` for woods, scrub and lawns, and `EXTRA_LINES` for garden walls and
hedges.

Records are keyed by the building's number on the map, so they survive the
map being fetched again. Buildings nobody has looked at yet are built by rule.

```bash
node kinsale/tools/survey-plan.mjs   # writes .cache/survey/batch-NN.json
node kinsale/tools/build-map.mjs     # picks up tools/survey/*.json
```

`tools/fetch-photos.mjs` can also download openly licensed, location-tagged
photos from Wikimedia Commons into `.cache/photos/` for reference, with a
`sources.json` of their URLs. The photos are deleted once looked at; the URL
lists stay (locally, not checked in) so they can be fetched again.

## What is not in it

**No cars, vans or buses.** Which vehicles there are, and whether they move, is
for the game that uses the town to decide. The painted parking bays are there
(`src/world/parking.ts`) for one to fill. Boats on their moorings are part of
the harbour and stay.

## While it loads

`src/arrival/`. Building the town takes several seconds, so there is something to
watch: the Earth from far out in space, with Kinsale in the middle, coming nearer
as the work gets done. When the town is ready it goes down through a cloud until
there is only grey, and the camera comes out of it over the harbour mouth and
swoops round to its first look at the town (`comeIn` in `core/flyCamera.ts`).

On a phone or a tablet it is only a picture of the Earth that grows, with a bar
under it. Nothing there may stick out past the edge of the screen: Android then
takes the page to be that much wider, and the town was drawn sixteen times too big.

Whatever takes long to build stops every so often for the screen to be drawn:
`await breathe()` between one house and the next (`core/breathe.ts`, `PACE`).
**Put one in any new long loop**, or a cheap phone locks up in it.

At the top are two cards, for the Places button and the settings, going through
what they do (`arrival/tips.ts`). It is all CSS that only changes `opacity` and `transform`,
which the browser carries on with while the page is too busy to. Something new in
`EXPERIENCES` needs a line in it, and will not compile without one.

On a computer the Earth is drawn by a worker, which carries on regardless. It is plain WebGL, not three.js,
to keep the worker small. `main.ts` calls `arrival.step()` before each piece of
work with how far along the way it will be at the end of it; `ARRIVAL.done` in
`src/config.ts` holds those shares, and wants looking at again if a piece gets
much slower. For anybody whose device asks for less motion, there is no flight and
no swoop: the grey fades in and out.

The pictures of the Earth are NASA's (Blue Marble, and Landsat closer in), from its
[Global Imagery Browse Services](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api),
and in the public domain. `node kinsale/tools/fetch-globe.mjs` fetches them again.
`globe.webp` is the globe as the game first draws it, and `globe-stars.webp` the
sky all round it. They are shown until the moving one is ready and, on a phone or
tablet, instead of it. If the look of the globe changes, draw each again, square,
with `ARRIVAL.fov` changed to take in `ARRIVAL.still.globe` or `still.stars` times
as much, and save them over these.
We acknowledge the use of imagery provided by services from NASA's Global Imagery
Browse Services (GIBS), part of NASA's Earth Science Data and Information System
(ESDIS).

## On the home screen

On an iPhone the game goes under the clock (`black-translucent` in `index.html`).
Put below it, as the gallery's games are, it stayed 62 points down when the phone
was turned on its side: a black strip along the top, and the sticks off the
bottom. The page is told nothing of that, so it cannot be put right from inside.
Under the clock, iOS can say that the page is shorter than the screen, so `html`
is made taller by as much. It has to be that and not `#app`, or the bottom of the
game is cut off.

iOS 26 also blurs what is under the clock, and a little below it. Nothing fixed
there puts a stop to that: a strip was tried faint, black, hidden and masked. So
whatever is along the top stands 12px below the clock, out of the way of it, and the
page is kept the colour of the sky (`render/page.ts`), which iOS tints it with.
An iPad is left below its clock. iOS only looks at this
when the game is added, so **a copy from before has to be removed and added
again**.

## Where the land meets the water

`src/world/shore.ts`. Where a road or a house stands by the tide line there is
a vertical wall; the ground is carried out level behind it and cut off along
its line, because a sheet of heights cannot stand on end. `SHORE.walled` names
roads that are walled whatever the elevation data says, `SHORE.natural` the few
with only a bank below them, and `SHORE.banks` the steep wooded slopes with a
path along the foot, from Scilly round to Summercove.

From far off, whatever is made of small parts is left out (`thinOut` in
`render/builder.ts`). The face of the shore is all small parts, and without it
there is surf to be seen under the fields: so it is built `whole`, as anything
else should be that there is nothing behind.

For fifteen metres out from a wall no sea bed is drawn, and the water hides that
by being as good as solid there. Past the end of the wall there is a bottom to be
seen again, and the picture of the shore says how near that is (`besideWalls` in
`world/shore.ts`), so that one goes into the other and does not stop at a line.

## Where the ground was measured

`measured` in `tools/build-map.mjs` puts the LiDAR into the ground, which is a
post every 5 m, and moves what is round it to meet it over `LIDAR.fade` metres.
It leaves a mark on every post it is sure of (`map.sure`, only there while the
town is baked), and the shore and the roads leave those nearly alone.

- **Where the survey has nothing it says 0**, not "no data".
- **There is no more of it to be had.** Geological Survey Ireland's index of all
  the open surveys has eight squares here, and all eight are in. Overture Maps
  has no heights of the ground (looked in December 2026).
- **The map has some roads a few metres out**, which on the edge of a cliff is
  the shore. So a road's height is not what is under its line, but the most even
  way along near it: `evenWay` and `alongRoads` in `tools/build-map.mjs`.
- **It is of 2006.** What was built since stands on ground as it was then.
- **A shore road under trees** that was not measured comes out ten metres up,
  at the tops of them. Those are in `SHORE_ROADS`, with their heights.
- **The ground by a wall is as it was measured**, and is put back so after the
  roads are in (`settleWalls` in `world/grading.ts`). No shelf is made there.
- **A drop from one post to the next** comes out as a row of peaks if it runs at
  a slant. Make it a slope that goes by how far it is from the edge.
- **A yard at the foot of a street's wall** cannot be right while the posts under
  the street are: let those sink, as nobody sees them, and fit the yard to the
  survey's own 2 m readings (`world/actonsYard.ts`).
- **A height set by hand** (`floor`, `foot`, `stands`) does not move with the
  ground. After any change to the ground they all want looking at again.

## Layout

```
tools/
  geo.mjs            where the model is on the Earth; degrees to metres
  fetch.mjs          downloads map data and terrain tiles into .cache
  front.mjs          which wall of a building faces its street
  survey-plan.mjs    where to stand to look at each building
  survey/*.json      what each building was seen to look like
  survey-todo.mjs    lists the buildings nobody has looked at yet
  build-map.mjs      .cache + survey -> src/assets/kinsale-map.bin
  bake.mjs           map + the game's code -> src/assets/kinsale-town.bin
  fetch-photos.mjs   reference photos into .cache/photos
  fetch-globe.mjs    NASA's pictures of the Earth -> src/assets/globe-*.webp
src/
  config.ts          every tunable number, colour and viewpoint
  main.ts            puts the scene together and runs it
  arrival/           the Earth from space, and the way down, while it loads
  core/flyCamera.ts  steers the person, and keeps the camera behind them
  core/climber.ts    climbing, for when there is gravity
  core/gravity.ts    remembers whether there is
  core/clock.ts      remembers the day and the time that were chosen
  together/          other people's games, near or far, and them in this one
  render/solar.ts    where the sun really is over Kinsale, at any time
  render/beams.ts    what headlights light up
  render/daylight.ts what colour that makes the light and the sky
  person/person.ts   the person: their joints, and how they walk, swim and fly
  person/body.ts     their clothes and limbs
  person/head.ts     their head, the face drawn on it, and the hair
  person/shapes.ts   the tubes and balls all of that is made of
  person/look.ts     everything about them that can be chosen, and keeping it
  person/figure.ts   their shadow
  person/cape.ts     the cape: a sheet that hangs, flaps and streams out behind
  person/reach.ts    putting a hand or a foot just where it is wanted
  person/rush.ts     the wind in a dive, and what flies up from the ground
  core/device.ts     what it is running on, and so how much to begin with
  core/careful.ts    remembers what was too much for it
  core/detail.ts     remembers how much was asked for by hand, in the settings
  core/gauge.ts      how hard it is working, and why a picture was late
  core/breathe.ts    lets the screen be drawn in the middle of long work
  render/ease.ts     gives things up, a step at a time, where it is still slow
  render/warm.ts     gets a model that came late ready before it is seen
  render/distant.ts  the far town and ground, joined into one cheap piece
  render/plain.ts    how that is lit: by its corners, with no pictures
  render/unseen.ts   does not draw what is behind the houses and hills
  render/peephole.ts the round hole in whatever is in front of the person
  ui/trouble.ts      says so when the town cannot be shown
  core/noBubble.ts   stops the bubble an iPad puts round a finger tapping quickly
  core/turned.ts     notices an iPad that was turned and never told the page
  core/route.ts      finds the way somewhere on foot, for a double tap
  core/placeLink.ts  a link to a spot in the town, after a #, and back again
  core/address.ts    puts that in the page's own address, a second after they stop
  core/roadGraph.ts  every junction and the roads between, for going far
  play/drops.ts      anything thrown up that comes down: water, mist, fluff
  play/spray.ts      wake, spray, cannonballs, and being wet
  play/beacon.ts     the red light over where they are going
  play/skid.ts       what flies up when they stop from full speed
  play/gulls.ts      the seagulls
  play/burst.ts      holes in the clouds
  play/race.ts       a lap of the school's track, against the clock
  core/sound.ts      every sound, made as it is wanted; none is recorded
  ui/carSounds.ts    in a rally car: the engine and the co-driver, on or off
  ui/driving.ts      what is put away in the kart or a car, and what goes where
  ui/hud.ts          things to do and places to go, up and down, the map credit
  ui/previews.ts     what there is to do, going along on its button
  ui/dressing.ts     the settings button, and the panel for choosing their looks
                     and, on its other tab, how the world is
  ui/dialog.ts       the card in the middle of the screen that the next two are on
  ui/ownKeys.ts      letters to tap, when an iPad's own keyboard does not come
  ui/slideRows.ts    the rest of a card moving over for them
  ui/plaque.ts       what a plaque says once it is tapped
  ui/thanks.ts       the hands along the top, and the logos of who is thanked
  ui/debug.ts        a card of how well it is running, to copy and send
  ui/edges.ts        lines round the page and the game, to take a picture of
  core/blackBox.ts   how the last visit went, for when it stopped
  render/page.ts     the page behind the game, the same colour as the sky
  render/hung.ts     notices that the graphics card has stopped
  core/screenLog.ts  how big the page has said it is, each time that changed
  ui/readout.ts      frames a second, where you are, which way you face and where
                     a double tap is taking you, for whoever is making it:
                     five quick taps on the word "Settings" bring out the switches
  ui/meeting.ts      what to do on a horse, and the clock and places for it
  ui/outfits.ts      the clothes to pick from on a horse
  ui/riding.ts       the button for getting on a horse or into the kart
  ui/speed.ts        slow, medium or fast, while they are on or in one: not
                     there until it is asked for in the settings
  kart/physics.ts    how the go-kart goes: its tyres, weight, engine and brakes
  kart/kart.ts       what it runs into and over, what it looks like, driving it
  kart/lamps.ts      the headlights on all of them
  kart/marks.ts      the black lines it leaves on the road
  kart/garage.ts     the four karts and the three rally cars, and which one they are in
  core/carSound.ts   what the engine of a rally car sounds like
  person/gloves.ts   the driver's arms, seen from the driver's seat
  racing/track.ts    a track: the way round, the room each side, what is there
  racing/course.ts   cones, tape, bales, tyres, barriers, the line and bunting
  racing/guideLine.ts blue light through corners and round bales, not for bicycles
  racing/rival.ts    the three to race against, and how fast each bend is taken
  racing/kartRace.ts a race or a time trial from the grid to the skid at the end
  racing/times.ts    the best times, kept on the device
  racing/picture.ts  the picture of a time, for sharing
  pub/visit.ts       a visit to Sam's Bar: about the room, behind the counter,
                     and what happens to the stout
  pub/room.ts        the inside of it; pub/joinery.ts is what that is made with
  pub/barman.ts      the taps, and the arms of whoever is at them
  pub/stout.ts       how stout pours, froths, settles and swings, and the marks
  pub/pint.ts        a glass of it to look at
  pub/spill.ts       what misses the glass: drops, puddles and drips
  pub/drink.ts       the whole screen as a glass, to tip up and drink
  pub/joe.ts         the pint on the bar that is kept for Joe
  pub/picture.ts     the picture of a pint and its score, for sharing
  ui/sharing.ts      copies a picture, or shows it to be held down
  pub/pubSound.ts    pouring, splashing and swallowing
  ui/pub.ts          Go In, Pour a Pint, the two sliders and the score
  ui/karting.ts      Drive, Race or Time Trial; the line across the top; times
  indoors.ts         the page with only a room in it, and no town
  core/trip.ts       how that page is gone to, and come back from
  core/fitted.ts     keeps the picture and the page the size of the screen
  render/renderer.ts what draws it all, in the town or indoors
  bakery/            cooking in the Lemon Leaf: see Going indoors
  salon/visit.ts     a visit to Jenny's Grooming Salon, which is all of Pets in a
                     frame
  salon/waiting.ts   the dog in the bath, until that has come
  horses/breeds.ts   takes each breed out of the model, with its gaits
  horses/coat.ts     colours and marks, worked out for each dot
  horses/wings.ts    the wings and the horn of the unicorn
  horses/horse.ts    how one stands, walks, trots, gallops and jumps
  meeting/           the racecourse and the show jumping: see The horses
  horses/herd.ts     the horses at the stables: where they go, and riding them
  horses/cat.ts      the stable cat, and what it does all day; catShape.ts is
                     what it is made of
  horses/shy.ts      where they run to when somebody gets into a rally car
  ui/race.ts         the race button, the countdown and the clock
  bake.ts            what is worked out before publishing; not in the game
  world/town.ts      reads and writes the file the game loads
  world/pack.ts      lists of numbers, written small
  world/land.ts      the ground, shaped for what stands on it
  world/mapData.ts   reads the map; heightAt()
  world/solids.ts    what you cannot fly through, and how you slide round it
  world/decks.ts     what can be walked on over water: bridge, piers, pontoons
  world/grading.ts   levels the ground under the roads, before anything else
  world/terrain.ts   the ground, and the picture painted on it
  world/buildings.ts every building: walls with windows cut in, shopfronts, roofs
  world/stepped.ts   Ardbrack Heights: side walls, a long roof, balconies
  world/facades.ts   the finishes and the window and door pictures
  world/signs.ts     the names over the shops, lettered
  world/street.ts    zebra crossings, traffic lights, road signs, lamps
  world/landmarks.ts Charles Fort, James Fort, the blockhouse, the harbour light
  world/corkStreet.ts the top of Cork Street: the high garden, poles and wires
  world/patsysCorner.ts Patsy's Corner, the café on the bend at Market Square
  world/pearseStreet.ts Pearse Street, the Long Quay, Market Square: what is painted
                     on the road, and what stands along the kerb
  world/layBy.ts     the top of Saint John's Hill: grass, lay-by and garden wall
  world/masonry.ts   thick stone walls with openings through them, for the ruins
  world/school.ts    the community school's track and pitch, the schools' roofs
  world/parking.ts   painted parking bays, empty
  world/carParks.ts  car parks laid flat, and the lanes into them level with that
  world/pavements.ts brings the ground behind a pavement up to it
  world/wallToWall.ts  streets measured from their walls inwards: The Glen
  world/yellowLines.ts  the yellow lines, laid along the true line of the kerb
  world/streets.ts   roads, kerbs and pavements as one surface
  world/roads.ts     paths, steps, bridges
  world/dugganBridge.ts the Archdeacon Duggan Bridge, on the way to the Dock
  world/shore.ts     quay walls, promenade, rocks: where land meets water
  world/scillyWalk.ts the low wall and railings along the Scilly Walk
  world/scilly.ts    Scilly's houses and bars, its dock and boathouse
  world/spaniard.ts  The Spaniard, with the painting on its gable
  world/emmetPlace.ts Emmet Place: Moloney's, FatFace, the bank, the lane
  world/manFriday.ts Man Friday, in its hollow below the road
  world/dockBar.ts   The Dock bar, the marina's gables, April Cottage
  world/jamesFort.ts the star of banks, and the stone fort inside it
  world/dockBeach.ts the Dock beach: its sand, bank, and the rock either side
  world/blacks.ts    Blacks Distillery: the shed, its terrace and car park
  world/marsh.ts     the bird sanctuary beside it, and the causeway
  world/backGardens.ts  fences, sheds and decks behind two of the estates
  world/havenHill.ts 1, 2 and 3 Haven Hill, and their clipped hedges
  world/stems.ts     tree trunks, posts and bushes, for going round
  world/lowWalls.ts  garden walls, fences and hedges, for jumping over
  world/bars.ts      the rails beside steps, which have to be jumped on purpose
  world/forceField.ts  the edge of the map: a wall of light seen from close to
  world/ruined.ts    what is left of Ringrone Castle and its church
  world/hamlets.ts   Hamlets: the black shed gone into, its yard and its garden
  world/ringrone.ts  the double gate into the stables at Ringrone
  world/stables.ts   the stables: rooms with hay and a tub of dinner in, and doors that swing
  world/creekHead.ts the slip at the top of the creek, and the signs beside
                     the road down to it
  world/whiteHouseYard.ts the White House's back door, and the rusty shed by it
  world/tennisClub.ts the tennis club, and the rugby club's pitches
  world/hedgerows.ts hedges and field gates along the country roads
  world/dropWalls.ts a stone wall wherever a pavement has a drop behind it
  world/easternKerb.ts the Eastern Road from the fork to Featherbed Lane:
                     gates, posts, signs, poles and what is painted on it
  world/fillingStation.ts the filling station there, and the Spar behind it
  world/newRoad.ts       SuperValu, its car park and walls, and the fire station
  world/newRoadPlan.ts   where all that is, its level ground and its trees
  world/farmLane.ts      Farm Lane: the Co-op's shop, the mill, the old farm, the
                         lines and lamps; its trees are in FARM_LANE.trees
  world/roadFences.ts    the fences among the stretches in ROAD_WALLS
  world/summercove.ts    the name, crest and tall windows of the national school
  world/saintEltins.ts   St Eltin's Cemetery: its gates, its graves, its cross
  world/saintEltinsPlan.ts   where that is, and its trees
  world/marbleGrave.ts   one grave there, in white marble, as it really is
  world/headstones.ts    stones for there and for St Multose's
  world/remembrance.ts   the 9/11 Garden of Remembrance: gates, crosses, flags
                         and memorials
  world/remembrancePlan.ts   where that is, and its 343 trees
  world/plaques.ts       what can be tapped to read more; ui/plaque.ts says it
  world/plot.ts          banks, strips and tapering stones for those two
  world/roses.ts         a bowl of roses
  world/ringcurran.ts the old church on Ardbrack road, and its graveyard
  world/roadWalls.ts the stone walls along Compass Hill, Winter's Hill,
                     the Low Road and Ardbrack road
  world/farmGate.ts  the farm gate on Compass Hill, and the barn behind it
  world/steps.ts     flights of steps, wherever the map has one
  world/glenHouse.ts the stone and slate house by the steps to Cork Street
  world/friaryCourt.ts the sunken tennis court by the Friary, as in the 1980s
  world/friaryChurch.ts the Friary, its forecourt, bell, grotto and limes
  world/parishChurch.ts St John the Baptist's, with its court and railings
  world/multose.ts   St Multose's: church, ruin, churchyard wall and tombs
  world/hopper.ts    the grain hopper and crane on the Town Pier, and round it
  world/harbourOffice.ts  the harbour master's on the pier
  world/touristOffice.ts  the tourist office on Emmet Place

  world/rathbeg.ts   the six houses in Rathbeg, and the corner of Ardcarrig
  world/ballinacubby.ts the yards, sheds, gardens and kerbs of Ballinacubby
                     Estate. Its houses are in tools/survey
  world/watersland.ts the new estate at the top of Barrack Hill
  world/holidayVillage.ts Kinsale Holiday Village, across the road from it
  world/oldStation.ts the old railway station beside that, and its walls
  world/commercialPark.ts Kinsale Commercial Park and its gate
  world/multoseSchool.ts St Multose's National School, its walls and court
  world/yardWalls.ts the walls with copings, and windows, those five share
  world/sandycove.ts the slip, beach, rocks and four modern houses at Sandycove
  world/ledges.ts    the ribs of slate along the shore, there and at the Dock
                     beach, and what is laid over them to be walked on
  world/maddenPark.ts Kinsale AFC's ground and car park, over Charles Fort
  world/robinRise.ts Robin Rise at Knocknahilan, its sheds and its fence
  world/gnomes.ts    the garden gnomes there
  world/gaaGrounds.ts the new GAA grounds, as they will be when finished
  world/schoolGrounds.ts fences, lights and walls round the two schools
  world/ponds.ts     still water up on the hills
  world/courthouse.ts the Old Courthouse on Market Square, now the museum
  world/greyhound.ts the Greyhound, and the Market Bar on the square behind it
  world/milkMarket.ts the painted houses round it, their brick, chairs, flowers
  world/openings.ts  windows, doors, arches, hipped roofs for all of those
  world/outside.ts   what stands in the street: tables, planters, kegs, lamps
  world/houseKit.ts  the parts those and the next few share: a house, its letters
  world/chairmansLane.ts Chairman's Lane, with the Giant's Cottage
  world/desmondCastle.ts Desmond Castle on Cork Street
  world/townHalls.ts Methodist church, Temperance and Commercial Halls, the convent
  world/municipalHall.ts the Municipal Hall and its terrace
  world/townHotels.ts Perryville House, Long Quay House, the Blue Haven
  world/bowlingGreen.ts the level garden in front of the Municipal Hall
  world/townPark.ts  Pier Road by the Town Car Park: the coach bay, the wide
                     footpath and its three stone sails; and the Town Park,
                     with its wall, flagpoles, fountain and playground
  world/pierRoad.ts  the rest of it, past Actons to Denis Quay: its walls,
                     hedges, gates and lamps, and the quay across from them
                     with its mast
  world/frame.ts     walls, roofs and windows for buildings built by hand
  world/frontGardens.ts gardens of Cork Street and Barrack Street, and the lane
  world/planting.ts  garden walls, railings and clipped bushes for all of those
  world/greenery.ts  where trees, hedges and garden walls go
  world/trees.ts     what a tree is made of
  world/grass.ts     blades of grass near the camera
  world/harbour.ts   piers, pontoons
  world/boats.ts     the boats
  fair/              the fun fair at Belgooly, and every ride at it
  sheep/             the sheep in the fields, and shearing them
  sailing/           going off in one of them
  world/sky.ts       the sky and the light it gives
  world/water.ts     the sea (the frog game's reflecting water)
  render/picture.ts  the finished picture: sun, moving clouds, haze, bloom
  render/lit.ts      the material nearly everything is made of
```

The world is flat and metric: **+x is east, +z is south**, and the origin is the
middle of town, where Pearse Street meets the Long Quay.

## The person

There is somebody in front of the camera, and it is them you steer. They walk
and run on the ground, on roofs and on the piers, swim in the harbour, and fly
once the up button has lifted them off, until the down button brings them back.
The settings button at the top right turns them round to be looked at while you
choose their features, under **Me**; the time, gravity and the speed buttons
are under **World**. What was chosen is kept on the device. On a horse or in
the kart they get down for it, and are put back on when it is shut: `hold` in
`horses/herd.ts` and `kart/kart.ts` keeps it waiting for them.
Picking a place takes the horse or the kart there too (`visit`), down on the
ground whether or not they can fly: that is theirs to choose again once off it.

- **There need not be anybody**: the settings have a body of "None", for only
  looking round. `Person.bare` then makes, moves and draws nothing of them, and
  they have no shadow and do not drip. Everything else goes by where they would
  be (`Doing`), so anything new that asks after a part of them has to manage
  without.
- **They are made in code**, of a dozen solid pieces on joints, with no skeleton
  and no recorded movements: a way of moving is a pose worked out from the time,
  and they are always on their way to the latest one. To add one, write another
  like `swimming()` in `person/person.ts`.
- **Their shadow is a picture of its own.** The town's shadows are only redrawn
  when the camera has moved, so nothing that moves can be in them. Anything else
  that moves and wants a shadow needs the same. It goes as they get high up
  (`PERSON.shadow.aloft`), and in a kart or a car only that has one.
  Only the outline counts, so it is drawn of the same thing with far fewer
  triangles (`render/rough.ts`), all but a bicycle, which is thin enough to be lost.
- **Up high they are drawn bigger and further off**, which looks the same,
  because nothing close to the camera can be drawn from there: `FOLLOW.grow`.
- **Whatever is laid over the ground has to be put in `decks`** (`world/decks.ts`)
  if it stands clear of it, or people sink into it, as they did into the running
  track. On that they sprint: `onTrack` in `world/school.ts`, `PERSON.sprint`.
- **Down, held from high up, is a dive** (`DIVE`): faster and faster, seen from
  above, on to one knee with a puff of whatever is there. **Down on the ground is
  one knee, and up from that a launch**, with no
  waiting: the up button lights up at once (`LAUNCH.charge`). For as long as they stay down **the ground
  trembles** (`TREMOR`): every lit material ripples near `quake`, in
  `render/air.ts`, and grit or grass jumps about on it, and the bang is bigger.
  **Held while they swim**, rings and bubbles go out from them instead
  (`SWIM.stir`, `play/spray.ts`), and up is the same launch: the water is blown
  outwards and pressed down into a bowl under them (`BLAST`). What it sounds like
  is by what they go up from: `LIFTS` in `core/sound.ts`, `liftsFrom` in `main.ts`.
  Coming down fast is heard by what they land on, in the same way (`LANDS`).
  **Up, tapped twice, is the same launch** (`LAUNCH.twice`), from the ground or
  the air.
- **The camera swings round behind them as they go** (`FOLLOW.swing`). While the
  stick is held they keep to the way they set off, whatever the camera does: if
  the stick went by the view as it turned, they would circle for ever.
- **A double tap goes there** (`ERRAND`). From the ground they sprint, by a way
  found in `core/route.ts` a few milliseconds a frame; if there is none, or it
  is absurdly far round, or it has not been found in `patience` seconds, they
  fly there low and the camera draws back. From the air it is a high arc,
  that ends right over the place (`swoopOver`).
  Going far, the roads to take come first, off a graph of every junction
  (`core/roadGraph.ts`, a fraction of a millisecond), with short cuts over open
  ground added to it in the bake (`world/shortCuts.ts`). Then the ground is felt
  out 45 m at a time as they run, and a road that turns out to be shut is left
  out and the way found again. If it is a long way round by road, the whole way
  is felt out instead.
  Whoever cannot fly there, on a horse or with gravity on, goes however far round
  it is. **Horses swim, and so do people**: `shortCuts.ts` finds the narrow
  crossings too, and one is taken if it is quicker than the ride (`SWIMS`).
  The way goes round houses, trees and posts (`world/stems.ts`), and by a gate
  if one is handy.
- **A tap while they are flying somewhere stops them** (`HALT`): legs swung out in
  front, chest back, then upright. A second tap in that time is a new place to go,
  and they set off for it once they have stopped.
- **A red light stands over where a double tap is taking them** until they are
  there (`BEACON`, `play/beacon.ts`). `FlyCamera.goal()` says where that is.
- **"I'm feeling lucky"**, over the list of places, puts them down anywhere at all
  that has room and a view (`LUCKY`, `FlyCamera.lucky()`), on whatever they ride.
- **The map in the corner** (`MINI_MAP`, `ui/miniMap.ts`) is drawn from the map
  file the first time it is opened, and never again: only the dot is.
  Tapped twice it flies them there; on a horse it gallops
  there by `runTo`, and the kart is put there with them.
- **Boats are solid**, and can be stood on: `solidify` in `world/boats.ts`.
- **The fun fair at Belgooly** (`FAIR`, `fair/`) is on the GAA pitch there, as the
  one at the village's summer festival is. No list of what was at that has been
  published, so the rides are those that the travelling fairs round here bring.
  Each is a `Ride` (`fair/ride.ts`): it moves its `perch`, which is where they sit,
  and the seat, the pose and the camera are all worked out from that. Nobody on it,
  `Fair.update` moves it along; with them on it, `FlyCamera.stepRide` does. Bulbs
  are in two sets that go on and off by turns (`fair/kit.ts`), and the organ's tune
  is its own (`fair/organ.ts`).
- **There are sheep in six of the fields** (`SHEEP`, `sheep/`), and a pair of
  shears stuck in a stump in the middle of each. With those in hand they can kneel
  down to any sheep that has its wool, and each press of **Snip!** takes one of the
  `LUMPS` off. Half way through it turns its other side. It grows again after a
  couple of minutes, and the shears are back in their stump once they have been
  taken too far from it.
- **Any boat can be sailed** (`SAILING`, `sailing/`): walk, swim or fly up to one
  and press the button. Across the stick is the wheel, forward is faster, and
  let go it glides to a stop. The one being sailed is taken out of the many that
  are drawn at once and drawn by itself (`fleet.ts`), with its sails up if it has
  a mast (`rig.ts`). It slides along quays and other boats and never goes into
  them or aground (`vessel.ts`), and a mast does not go under a bridge. A tap on
  the map takes it to the water there. Left somewhere, it is back on its mooring
  once it is out of sight. Every berth has a lane of open water ahead of it
  (`HARBOUR.fairway`), or the boat there could not get out.
  The steering wheel and the rudder turn (`Fleet.helmed()`), and going ahead is
  what fills the sails (`SAILING.fills`). A boat that is hit is knocked off its
  mooring (`Vessel.hit()`): a push through where they touch, by what each weighs
  (`weighs`), which shoves it, swings it round and rocks it until the water has
  stopped it. So boats do not stop each other as walls do: `afloat` in
  `world/solids.ts`.
  A kind of boat is a function in `KINDS` in `world/boats.ts` and its numbers in
  `SAILING.kinds`, in the same order. One that `throws` has water fly up behind
  it (`sailing/plume.ts`). The one Titanic is at `HARBOUR.liner`, in sight of
  where **Ride a boat** puts them down (`SAILING.stand`).
- **There are flags across the streets on a celebration** (`CELEBRATIONS`,
  `world/celebrations.ts`), by the day in the settings or by the real one: the day
  before it, the day, and the day after (`CELEBRATIONS.around`). They
  hang wherever there is a house high enough on each side, which is worked out the
  first time there is one. A new one is a line in `CELEBRATIONS.all`, and what it
  says in `core/korean.ts`.
- **Hair that hangs is kept out of their back** by `person/hang.ts`, which goes
  by the rings of the torso in `person/body.ts`: change one, change the other.
- **Swimming sends out rings** (`SWIM`), one to a stroke, weaker than the wake of
  somebody skimming.
- **Nobody leaves the map** (`BARRIER`). Everything that moves them ends in
  `FlyCamera.place()`, which keeps them inside, so a new way of moving needs
  nothing of its own.
- **One build, two homes.** At `/games/kinsale/` it has the Chofter mark, back
  to the other games; at the root of a domain it has not. `core/home.ts` goes by
  the address, so nothing is built differently. Its own icon, the fort in
  `public/`, is only for the second: the gallery's build puts Chofter's instead.
- **They jump low walls** (`HOP`), steered or by themselves. `world/lowWalls.ts`
  finds those in the meshes as they are sent off to be drawn, so a new wall or
  fence needs nothing said about it. A builder with none in it can say
  `low: false`.
- **The bars beside steps are not low walls**, though they are in that list,
  marked. Nobody hops one by running at it: they go along it, and only the up
  button takes them over (`BARS`). `stair()` puts its own in; a flight drawn any
  other way needs `bars.add()` for each of its rails.
- **A sprint builds up** from `PERSON.sprint` to `PERSON.fastest`, with the
  dive's wind round them at the top of it. Let go from there and they slide to
  a stop on both feet, wide apart, and stand up tall out of it
  (`SKID`), which `play/skid.ts` throws the ground up for.
- **Anything laid over the ground goes in `decks`**, footpaths too, or people
  sink into it.
- **Going fast just over the water they skim it** (`SKIM`), and the down button
  will not put them in it until they stop. **Off a pier into the water is a
  cannonball** (`CANNON`). Out of the air, or leaping out of the water and back
  in, they go in head first (`SWIM.dive`, `flyCamera.headFirst`). `splash` in
  `render/air.ts` is the last one: the water draws its rings, and the boats rock
  as they arrive. **Near it the water is bent**, for a few seconds, by a round
  piece cut fine enough (`HOLLOW_GLSL`), which the flat sea leaves a gap for:
  a hollow that takes them down, then the spout that brings them up. `hollowAt`
  is the same sum for the person, so change both together.
- **Seagulls** (`GULLS`) stand about on whatever roofs and piers are near, and
  are moved on when those are far behind. `gulls.scare()` sends them up.
- **A cloud flown into bursts** (`BURST`). The clouds are only worked out by the
  graphics card, so `paintCover` hands back a rough copy of their map to ask.
- **The race** (`RACE`) starts from a button that is there when they stand on the
  school's track. How far round they are only counts on the track itself.
- To add a hairstyle, give it a name in `HAIR` and a line in `STYLES`. **Add to
  the end of a list**, as what is kept is its place in it.

## The time of day

The settings have a clock and a calendar (`askWhen()` in `ui/dressing.ts`), and
the sun goes where it really is over Kinsale then (`render/solar.ts`), by Irish
time with its summer time. `daylight()` in `render/daylight.ts` turns how high it
is into the colours in `air`, which everything lit looks at: `DAYLIGHT.sky` is a
list of skies from high sun to deep night, and it is a mixture of the nearest
two. Sunlight goes red by how much air it has come through.

- It stands still at the time that was chosen, and is kept in the browser. Until
  somebody chooses, it is `CLOCK.first`, when the sun is just where `SKY` has it.
- With the sun 12 degrees down a moon comes up, always full and across from it.
  Nothing real is claimed for that: it is there to see by.
- The light the sky gives (`skyLight()`) is slow to make, so it waits until the
  slider has stopped.
- Something that is not lit should be multiplied by `skyPower * DAY`, or it
  glows at night; and something that shines by itself divided by `exposure`, or
  it is white.
- The windows of the pub show the same street at any hour.
- **Whatever is being driven has headlights** once the sun is down
  (`HEADLIGHTS`): six on the Stratos, six on the Fulvia and ten on the Delta, just
  where the models have them, two on a kart and one on a bicycle. Each is a beam
  of its own on the town (`render/beams.ts`), but for the others in a race, who
  have one each. They throw no shadows. `kart/lamps.ts` lights the glass, and says
  where the beams are.

## Tours

Anybody can make a tour: up to `TOURS.most` places, each with a name, a note,
where they stood and which way they looked, and if they like what day and time
it is to be there. It is saved under a code, and `kinsale.app/#tour-K7RM2X`
flies whoever opens it from one place to the next.

- `ui/tours.ts` is the two buttons on the glass and all the dialogs, for making
  one and for going on one. `core/tours.ts` is what a tour is, the keeping of a
  half-made one in the browser, and the talking to the server.
  `play/scrolls.ts` draws the notes as scrolls in the air.
- On a tour the address stays the tour's (`Tours.addressed`). Otherwise
  `core/address.ts` changes it to wherever they have stopped. It goes round
  `history.replaceState()`, which the script that counts visits listens to: each
  stop would be counted as a page, and where it was sent along with it.
- A place is kept as a link to it has it (`core/placeLink.ts`), so whatever a
  link learns to say, a tour can too.
- The codes of the tours that were saved from a tablet are kept in its browser
  (`madeTours()`), and are listed from the first dialog. So is the name that
  somebody last put to one (`keptAuthor()`), to be filled in on the next.
- **A saved tour is never changed.** Changing one saves a new one with a new
  code. There are no accounts, and nobody looks notes over first: whoever has the
  code can read it. Notes are only ever put on the page as text.
- Each has the moment it was saved in `saved_at`, as ISO 8601 by the server's
  clock, and one made by changing another has that one's code in `parent_tour`.
  Tours from before 2027 may have neither.
- The day and time of a place are on the button with its name, on its scroll
  and in the list. The date can go back to `TOURS.since`, further than the settings' own, for
  things that happened here. It moves the sun, and not the buildings; and the
  day is by today's calendar. A tour never changes the time kept in the settings.
- `api/kinsale/tours/` are two Vercel functions that keep them in R2, as
  `kinsale-tours/<code>.json`. `api/_tours.js` checks what is sent, and its
  `MOST` has to match `TOURS`. The Vercel project for Kinsale needs
  `R2_ENDPOINT`, `R2_ACCESS_KEY_ID` and `R2_SECRET`, and `R2_BUCKET` if it is not
  `chofter-games`.
- Inside Chofter Games the same address is passed on to Kinsale's own site, by
  `rewrites` in the root `vercel.json`.
- With none of those set, the dev server keeps tours in `.cache/r2/`
  (`tools/devApi.mjs`).

## Gravity

A choice in the settings, off to begin with (`gravity` in `core/flyCamera.ts`,
`CLIMB` in `config.ts`). With it nobody flies. The up button jumps, they fall off
what they walk off, and let go of the stick on a steep roof they slide down it.

- **They slide down banks too** (`CLIMB.slip.ground`): a steep one by itself
  when the stick is let go of, and one not so steep with down held. It has to be
  a big slope either way. The streets and the small bumps are not, as the town
  is on a hill and there would be no standing still. Down anywhere else is still
  to kneel for the hero's jump.
- **Pushed straight up against something they climb it**: anything in `solids`,
  garden walls too high to jump, and whatever `stems` knows the top of. A new
  lamp post or mast can be climbed once it is added there with its height.
  At a slant they still slide along a wall, as they do when flying.
  A ladder goes in `ladders` (`world/ladders.ts`): the hopper's is there.
  Where something juts out over them they go out round the edge of it
  (`CLIMB.round`), if that is not too far.
- **The hero's jump is a leap** there (`CLIMB.hero`): down to kneel
  (`LAUNCH.charge`) and then up, or up twice. It ends on one knee. **Or a double tap
  on a place, in place of up**, and they come down there (`leapTo()`).
- **The top of a garden wall is walked along** (`HOP.top`, `lowWalls.topAt()`) by
  whoever comes down on it.
- **Whoever stops by a bench or a chair sits down on it** (`BENCH`), until they
  move. One made by `bench()` or `foldingChair()` is a seat already; anything else to sit on has to be
  put in `seats` (`world/seats.ts`).
- **Four hot air balloons stand in a field to the north-west** (`BALLOON`,
  `balloon/`): walk up to one to get in. The stick is the wind, up is the burner
  and down lets it sink. It goes up over roofs by itself (`lowest()`), so nobody
  can hit anything but the other balloons, which bounce (`BALLOON.bumps`,
  `Balloons.meet()`) and float back to their places. **Look out** is through
  their own eyes (`lookOver()`), leaning over the side to look down. A tap on
  the map takes it there, the settings and the shortcuts leave them in it, and
  one that was left comes down and is back in the field once it is out of sight.
  On the ground it crumples and lies in folds (`balloon/cloth.ts`), and up fills
  it again; the strings are tied to its edge every
  frame. It is solid: they are kept out of it (`meets()`), it dents where they
  push and ripples as it goes, and lying down it can be walked on. At night the
  burner lights what is under it (`burnAt` in `render/beams.ts`), less from
  higher up.
  A new one is a picture in `looks.ts`.
- **A sign that can be tapped glows round its edge** for whoever is near
  (`BECKONS`, `world/plaques.ts`). The shortcut to the 9/11 Garden stands them in
  front of the one on its gate (`stand` in `PLACES`), with the camera in close.
  A photograph of one that is ours to show is in `src/assets/plaque-*.webp`.
- **The stone sails on the Pier Road are slides** (`world/slides.ts`), with gravity
  or without: run up one and let go.
- **The low sail is a ramp** (`RAMP`, `world/slides.ts`), from either end, for a kart,
  a car, a bicycle, a horse and somebody on foot. Going up it costs speed, and with
  enough left at the top they are shot off it and come down as anything thrown
  does, at 9.8 and not at the brisker `HOP.gravity`. Too slow, they roll back or go
  over. On wheels that is in `kart/physics.ts`, and otherwise `shoot` in
  `core/flyCamera.ts`. Its sides are still a wall. The other two sails are too steep.
- **The seat under the pergola at Robin Rise swings** (`world/gardenSwing.ts`). A
  seat with `hung` set takes whoever is on it along with it.
- **They sink in the grain in the hopper** (`GRAIN`, and `soft` in
  `world/slides.ts`), slowly and then quicker, until
  they wade or jump out. Once it is over their head they come out of the bottom
  (`dropOut`), where the lorry would be, and some of the grain with them
  (`world/grainFall.ts`).
- **Down lets them slide, and up while pulling away jumps off.**
- **The place buttons put them on the ground** near the place, and a double tap
  that cannot be run to does nothing.
- **Leaves near the camera are not drawn** while they climb (`leafGap`), or there
  would be nothing else to see up a tree.

## The go-kart

There are four, in a row across the road from Perryville: `KARTS` has where each
is parked and its colour, and all of them are the one model. They, the rally
cars, the horses and the cat are the only things that are models: `models/kart.py` makes `src/assets/kart.glb` with
`npm --prefix kinsale run models`, which needs Blender. Change the Python and
never the `.glb`. The sizes are in both it and `KART` in `src/config.ts`.

- **A rally car is helped to turn; the kart is not.** By its tyres alone
  something six times the weight answers a thumb half as fast, and goes on
  turning after it is let go. `steer.sure` turns it as its front wheels say.
  Change either and drive a lap with a driver who is a fifth of a second late:
  one who is perfect gets round in anything.
- **Nothing in `physics.ts` says "drift".** Each tyre is pushed by how fast it is
  dragged over the ground, and has only so much grip for its weight, between
  speeding up, slowing down and cornering. The handbrake stops the back wheels
  dead, and the skid is what comes of that. The help there is for a child is
  small and has a name: `steer.trails`, `steer.catches`, `lever.steady`, and
  `KART.gentle`, which makes the stick softer the faster it goes.
- **It cannot get into the water**, as it is put back if any of it is over some,
  to where it was a moment before, which was dry. That holds only for as long as
  it starts somewhere dry.
- **Got out of and out of sight, it is back where it was parked**
  (`KART.returns`): off the screen, behind a house or over a hill, and not right
  beside them.
- **It can be wedged**, on a steep bank mostly. When it has tried going forwards
  and back and got nowhere it is put where it last had room (`KART.trail`).
- **There are three speeds to pick from** (`KART.speeds`), and it is remembered
  which, apart from the horses' (`HORSES.speeds`). A slower one than it is doing
  holds it back, so it is kept to downhill as well.
- **Racing it** is in `src/racing`, with its numbers in `RACING`. A track is a
  name and a list of places to go by (`RACING.tracks`): the roads between them,
  the room at each side and where the barriers go are all worked out from the
  town, the first time that it is raced on. To add one, add it there, and its
  name to `korean.ts`, and it is offered with the others in the kart and in the
  rally cars. `RACING.usual` and `RALLY.usual` are the ones picked to begin with.
  Never change an `id`, as the times are kept under it.
- **The barriers stop nothing.** What does is `Track.fence`, a line all the way
  round, so there are no gaps to find. They are only put where the town has
  nothing of its own at the edge.
- **The other karts do not use `physics.ts`.** They go along the track, as fast
  as each bend allows, easing off when they are well ahead and hurrying a little
  when they are behind. They do bump.
- To try it out without waiting, in a dev build: `kinsale.kart.move(turn, go,
false, 1 / 60, handbrake)` is one frame.

## Sam's Bar and pulling a pint

Hamlets is next door to Sam's on The Glen, in `world/hamlets.ts`: a room with a
bar in the black shed, tables under a roof of slats inside the gate, a row of
painted cottages, and a garden with a bar of its own. The map has it all as one
building, so `SPLITS` in `tools/build-map.mjs` leaves only the cottages there.
Its open roofs are made apart from the houses (`houseKit(…, false)`), or the
game would take them for something to hide what is behind.

Sam's Bar is on The Glen. `world/samsBar.ts` is the front of it, off
photographs, and building 882981242 is `byHand` in the survey so that the map
does not draw it too. Within `SAMS.asks` of the door there is Go In, and inside
the town is neither drawn nor moved on, or is not there at all: see Going in
without the town. All the numbers are `PUB` in `config.ts`.

- **The stout** (`pub/stout.ts`) goes by what is known of it. Stout holds
  nitrogen, which makes small bubbles that last. A stream that falls straight in
  churns: more gas comes out as froth, and air goes in with it as big bubbles.
  Gas leaks from small bubbles into big ones, so that head turns lumpy
  (`Stout.coarse`). Down a side at 45 degrees it slides in quietly. As it settles
  the bubbles rise in the middle and the stout they push up comes down the
  sides, and takes the small ones there with it. That takes about two minutes
  in a pub, and never more than `PUB.stout.longest` here.
- **The marks** are `PUB.marks`, and each that is lost says why. Spilling some
  takes marks off the rest as well: a fifth of a glass gone is half of them.
- **Drinking it** (`pub/drink.ts`) goes by how the device is tilted, or by a
  finger, or both. On its side, they are asked to stand it up first. However it is held to begin with counts as upright. Which way
  round the screen is comes from `window.orientation`: an iPad's
  `screen.orientation.angle` is a quarter turn out from what its tilt is
  measured from.
- **It swings** when the glass is moved (`Slosh`), and goes over the lip if that
  is quick and it is nearly full. A head on it stills it.
- **The arms** are `models/barman.py`, and the hands are `models/hand.py`: bones
  as long as measured ones (Buryanov and Kotiuk, 2010), closed on what is held
  one joint at a time, with the flesh over them. The hand on the tap has a shape
  for half way and for shut, so that the knuckles bend and the wrist hardly does.
- **Drinking** goes by how the device is held. Without that, or if they say no,
  it is tipped by dragging, or with the arrow keys.

## Going in without the town

A tablet closes the page if it is asked for the town and for another game at
once, and the town cannot be put by: nothing of it is kept once it is on the
graphics card. So on a phone, a tablet, or a computer with little to spare
(`tight` in `main.ts`), going in to Jenny's, to Sam's or to the Lemon Leaf opens this same page again
with `?inside=salon`, `?inside=pub` or `?inside=bakery` (`core/trip.ts`), and `indoors.ts` makes only
the room. Coming out is a reload, to a place link at the door that was on the
address all along.

- With the light town that is 120 MB or so of JavaScript in place of 520, and in
  Sam's 117 shapes on the card in place of 1,700. The cost is the town being built
  again on the way out. Other computers keep the town, and are out at once.
- **`?inside=` comes off the address as soon as it is read.** If the page is closed
  and opened again by itself, that is then back to the town and not to whatever
  was too much.
- It only leaves once it has found that what is inside can be fetched, since there
  is no town to go back to after that.
- The clothes, the time of day, the sound, the language and a tour are all kept by
  the browser already. A horse, or a kart left at the kerb, is back where it lives.
- To try it on a computer: `?quality=light`.

## Playing together

The two people along the top (`ui/together.ts`, `together/`, `TOGETHER` in
`config.ts`) let up to four play, wherever they are. One of them invites, and the
rest join from a list of who is near, by a five-letter code, by scanning it, or by
a link.
Everybody has a name, made up for them until they change it.

- **Each has their own town.** Nothing in it is shared but the people, and what
  they are on, which is a copy: two can ride the same horse. So nobody waits for
  anybody, and no game can be spoilt by another. The dogs are each player's own.
- **Whatever one of them starts, the rest are asked along to** (`together/plays.ts`,
  `ui/asking.ts`): a card with Join in and Not now, which stops nobody doing what
  they are at, and can be pushed up off the screen as well (`TOGETHER.swipe`). The same thing is not asked again for a while
  (`TOGETHER.asking`), and nobody is shown one in the middle of a race. Anything
  new to do needs a line in `Fun` (`together/play.ts`) and in `SAYS`, and
  somewhere in `main.ts` that asks. Races, boats and pints are more than that,
  below; for the rest, joining in is being taken to where it is.
- **A race is the same race** (`together/sharedRace.ts`). It starts at one moment by
  the host's clock, with the players on the grid first and computer drivers in the
  places left. Each drives on their own screen and says how far round they are.
  The computer drivers are driven by whoever asked, and by the next of them if
  that one goes quiet. Who won goes by each one's own time over the line, so a
  slow connection costs nobody a place. If two ask at once there is one race.
  Karts, bicycles, the horse race (`meeting/meeting.ts`) and the running track
  (`play/race.ts`) all go by it: `RACES_IN` in `together/play.ts`. Whoever joins
  a horse race is put up on the nearest horse. There are no computer runners, and
  the others' times come up as they finish.
- **On somebody else's boat** they are stood on its deck (`sailing/deck.ts`), and
  every screen puts them there from where it draws the boat, and not from where
  they say they are, or they would slide about on it. Sailing their own, they get
  one of the same kind `SAILING.after` behind. Boats go through each other.
- **A round of pints** (`together/barRound.ts`) is a number and a score card that
  goes with each one's name, so it is still there after a tablet has opened the
  page again to go indoors. The pub's own page (`indoors.ts`) finds the others for
  itself. When nobody is left to wait for, all the cards are shown, and the best
  glows. More than one does if they are level.
- **Where they all are** is on the little map, by name, and in the list behind the
  two people, where Go to flies there (`FlyCamera.flyBack`).
- **The day and the time are the same for all of them.**
  Whoever joins gets what the others have, and anybody can change it in the
  settings. It goes by way of the host, so if two change it at once they all end
  with the same (`World` in `together/party.ts`). Anything new under World in the
  settings that is about the town, and not about one player, goes in there.
  Gravity is each player's own: somebody turning it on would have dropped the
  others out of the sky.
- **Anything new to ride needs a `Ride`** in `together/friends.ts` and its numbers
  in `together/state.ts`, or the others see somebody sat on nothing. Horses,
  karts, cars, bicycles, balloons and boats have one.
- **Everybody can be seen.** The body called None cannot be chosen while they are
  together, and whoever had it has one until they leave.
- **It is Vroom's way of meeting** (`shared/room.ts`, and its README): the devices
  talk straight to each other, and only need the internet to be introduced, which
  PeerJS's free server does for both games.
- **A code is only good for asking.** The host is shown who it is and lets them
  in, or does not (`ui/knocking.ts`, `knock()` in `together/party.ts`). Until then
  they are told nothing, so **say things with the party's own `say` and `send`**:
  the room's go to everybody connected, and that is whoever is at the door too.
  Whoever has been let in is known by their `id` from then on, and can drop out and
  come back.
- **Two different networks** mostly find a way to each other with no more than a
  free look at their own addresses from outside. When they cannot, it goes by way
  of Cloudflare's relay (`together/relay.ts`, `api/_relay.js`), which only whoever
  joins needs, and is not asked for until they have tried for `TOGETHER.direct`
  seconds to get straight there. So nobody on the same wi-fi uses it. The first 1,000 GB in a month are free, for the whole Cloudflare
  account, and somebody going by it uses about a tenth of one in an hour. So that
  there is never a bill, no passwords to it are given out once `MOST` has gone
  that month, or if Cloudflare will not say how much has.
- **To have the relay**, make a TURN key in Cloudflare (Realtime, TURN Server),
  and an API token that has Account Analytics, Read, and nothing more. The Vercel
  project for Kinsale needs `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`,
  `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_ANALYTICS_TOKEN`. With any of them
  missing there is no relay, and everything else works.
- **What is sent** is `together/state.ts`, twenty times a second: all that a
  `Person` is drawn by. Anything new in `Doing` that shows has to go in there,
  or the others will not see it. They are drawn `smooth` seconds ago
  (`together/friends.ts`), so that they glide, and longer ago than that if what
  they say takes longer to come.
- **The page being opened again is not the end of it**, as a tablet does that to go
  indoors (above). The code is in `sessionStorage`, and it is looked for until it
  is back; a host gets the same code again. Meanwhile the others are told that
  they are being waited for.
- **Who is near** is from `api/kinsale/nearby.js`, as a browser cannot look round
  its own network. Everybody in a house has one address on the internet, and
  whoever has invited is listed under a scrambled form of it, in `kinsale-nearby/`
  in R2, for `FRESH` after they last said so. Nobody is listed who has not pressed
  Invite. With a phone company that puts many homes behind one address there may
  be a stranger's name in what it says. So on games.chofter.com, which is strictly
  for children (`FOR_CHILDREN` in `together/around.ts`), nobody is shown until this screen has got
  to theirs without going outside (`Neighbours` in `shared/room.ts`). On a wi-fi
  that keeps its devices apart that hides friends too, who can use the code. It keeps to `NAME` and `CODE`
  there, which have to match `TOGETHER`.
- The old files there are cleared away by R2 itself, a day after they were last
  written: a lifecycle rule on the bucket called `kinsale-nearby-cleanup`, for that
  folder only. Nothing else in the bucket goes by age, as links to tours and dogs
  are for good.
- To try it on one computer, open `localhost` in one tab and `127.0.0.1` in
  another, which do not share a name. Both have to be in sight, as a hidden tab
  stops drawing and sends nothing. `window.kinsale.party` is all of it.

## Cooking in the Lemon Leaf

The bakery on Main Street has a kitchen: `bakery/visit.ts` is going in and out of
it, `kitchen.ts` the room, and each thing to cook is one file that is a `Cook`
(`cook.ts`): `eggs.ts`, `pancakes.ts`, and five that go in the oven and are a
`Bake` (`bake.ts`): `muffins.ts`, `loaf.ts`, `cake.ts`, `pizza.ts` and `crumble.ts`. A `Cook`
says what there is to press and read and where to look from, and `ui/bakery.ts`
puts that up.

- **Gravity is less than it should be** (`BAKERY.gravity`), so a pancake is in the
  air for long enough to be watched.
- **The pancake is a soft thing of its own** (`floppy.ts`): points held apart by
  how far apart they were, a few times over. It is thrown by the pan and not by the
  finger, so what is touching the pan has to be given the pan's own speed. Without
  that it never leaves it.
- The batter comes out of a jug (`jug.ts`, `BAKERY.jug`), which is kept by its lip and
  tips about that, so what is pouring stays over the middle of the pan. None comes
  out until it is tipped.
- A flick is watched for `BAKERY.pancake.winds` before it is a toss, or a hard one
  and a gentle one are the same: a finger has hardly begun to move by then. How far
  it turns is helped along, and how far sideways it goes is not.
- There can be ten in the pile, and three are enough for all of the marks. What is
  taller than most says so (`Asks.more`, `Meal.more`) and is looked at from further
  off.
- **They say what flavour a cake is, and how many layers it has**, before anything goes
  in the bowl (`FLAVOURS`, which also says what goes in it for that). Only the one is
  baked: the rest drop out from under it on the plate, with cream on each, and are
  thinner the more there are (`build`).
- **A cake can have ten layers** (`tier.ts`, `BAKERY.cake.layers`). More can be added
  on the plate until there are that many. Each of those is baked by itself, in the
  same tin. The one under it is then cut off level, and what was
  poured over that is the filling. All of them show where it is cut (`Meal.bands`).
- Fruit that comes down with its middle past the edge slides off it (`Dropped`), and
  does not fall through what it is half on.
- What is cut is tried against where it is now (`eating.ts`). A pancake moves its own
  points, so how big it was when it was first drawn is no use: pieces went missing.
- **A pancake can be lost**: flicked crooked (`crooked`) or far too hard (`wild`) it
  goes over the side, whatever the pan does, and they begin again with none.
- **What is poured is how deep it is at each place**, and runs level: `dough.ts` in
  a tin, and `layers.ts` for a pizza, which has no tin and so has whatever shape,
  size and height it was given. Sauce and cheese are two more of the same on top.
- **Everything on top is put there by hand** (`garnish.ts`), and where a finger is
  on it is found by following that down from above (`meets` in `cook.ts`), or it
  would be on the far side of anything tall. Peanut butter is spread with a knife
  (`spread.ts`), and what goes on a pizza is thrown, as fast as the finger was
  going (`thrown.ts`).
- **Anything can be taken off again** with the sponge (`off`, `BAKERY.sponge`). A
  tap takes the one thing that the finger is on and leaves what is under it; rubbed
  where there is nothing like that it wipes off what was poured or spread, and then
  the icing. On a pizza that is until it goes in the oven.
- There is no limit to the cheese. Only the last `BAKERY.pizza.strands` bits of it
  are drawn, and the heap under them goes on growing.
- **Crumble is sprinkled by hand** (`BAKERY.crumble`), over apples that have been
  chopped. It is a `dough.ts` that the crumbs heap up into as they land, with the
  last of them drawn on top, and it is done when nine tenths of the apples are
  under it.
- **The bag finds the next muffin case that is not full** by itself. On a phone a
  case is as small as a finger and hidden by it.
- A hard knock leaves shell in the egg (`BAKERY.egg.chips`), to be picked out.
- **Cutting and eating** (`eating.ts`) is the same for all of them: a `Cook` says
  what there is on the plate, its `meal`. Each piece is all of the food over again
  with what is past the cuts left out, by clipping planes, and a wall put in where
  the knife went. It need not be done well: a tap cuts right through the middle, or
  a slice off something long, a short stroke goes on by itself to the far side, and
  dashes show where (`meant`). One hand comes for it, and bites go towards
  that. It is one from the pub (`pub/arms.ts`) in two more poses, for something by
  its edge and for a muffin: `models/eater.py` makes those, out of
  `src/assets/eater.glb`. Crumble is had with a spoon.
- **A finger that starts off the plate goes round it** (`BAKERY.round`), and so do
  two anywhere, or the button. Whatever one finger had begun is taken back when a
  second comes down (`never`). The hand comes from wherever they are looking from.
- **The banana** is one big one (`banana.ts`), kept as how flat each bit of it is
  along from one end, and squashed only where the masher comes down.
- **The crust of a pizza** is how far in from the edge each place is (`round` in
  `layers.ts`), whatever shape that is, and it only comes up in the oven.
- **The pan on the way in** is in `index.html` and not in `ui/bakery.ts`, as on a
  tablet that is another page, which would be black until it had been read.
- **Lemon juice and chocolate are poured, not dropped** (`sauce.ts`,
  `BAKERY.sauces`): how deep it lies is kept on a grid, laid over the top pancake
  as a skin, and it runs down the side where it gets to the edge.
- The best stars for each are kept under `kinsale.cooked`.

## Jenny's Grooming Salon

It is at 17 Featherbed Lane. The yellow house is the map's own, and
`world/groomingSalon.ts` puts up the name over the door and a paw on a bracket.
Within `SALON.asks` of the door there is Go In, and what is inside is
[Pets](../pets/README.md), the whole game, in a frame over the top of the town.
While they are in there the town is neither drawn nor moved on, or is not there at
all: see Going in without the town.

- **None of it is fetched until somebody goes in**, and all of it is thrown away
  when they come out. The dog in the bath (`salon/waiting.ts`) is there until Pets
  says that it is ready. If that has not happened in `SALON.waits.most` seconds
  there is a button to go back.
- **The build puts Pets in `dist/grooming/`** (`tools/grooming.mjs`): it installs
  what Pets needs, builds it and copies it in. It has to, as kinsale.app is made
  from this folder's `dist` and has no gallery to find it in. The dev server runs
  Pets from its source, the first time it is asked for.
- **The two talk by `postMessage`**: `ready` and `leave`, from
  `pets/src/core/host.ts`. Its address has `?in=kinsale`, which is what gives it
  the button to come back here, `&language=`, as it has no button of its own for
  that in here, and `&quiet` if the sound is off.
- **Sharing a dog** needs the functions in the repo's own `/api`, which kinsale.app
  does not have. `vercel.json` hands those requests on to games.chofter.com, and
  `fromHere` in `api/_room.js` lets them in.
- Photographs of dogs are kept for each site, so the ones taken here on
  games.chofter.com are in Pets there as well, and the ones on kinsale.app are not.

## The bicycles

There are two outside Mylie Murphy's in Pearse Street, leaning on the wall
(`BIKES`). They are the kart's own rules with other numbers, so all that is
theirs is what they look like (`kart/bikeShape.ts`, tubes made in the browser),
how they lean and are pedalled (`balance` in `kart/kart.ts`), and how they are
sat on (`cycling` in `person/person.ts`). How fast they go is a bar for the
right thumb (`ui/pedalling.ts`, the same slide as in Sam's Bar), which stays
where it is put: up is faster and they lean over the bars, down slows and stops
(`BIKES.bar`). The stick steers, but sets off from a standstill as well, and
stops and backs up. They have a race and a time trial as
the kart has, against others on bicycles, and a short lap of their own, the Town
Loop: the kart's take ten minutes at the speed of a bicycle.

**Rider's eyes** puts the camera where the rider's eyes are once they have been
posed (`Person.eyes()`, `BIKES.eyes`), so it goes down over the bars with them.
Only some of the leaning into a bend is seen, or it makes you dizzy.

## The rally cars

A Lancia Stratos, a Fulvia and a Delta Integrale are parked outside The Mill
Wheel, in the bays across from its door. Each has a Ride and a Rally Time
Trial. They are the go-kart's own code with other numbers: `RALLY` in
`src/config.ts` has a `spec` for each, in the shape of `KART`, with a `gearbox`.

- **The models** are `models/rally.py` and `models/carkit.py`, and the arms
  in the cockpit `models/driver.py`. The stickers are drawn there too, in `Livery`. The Fulvia is
  the blue of a real one (`BLUE`). They are right-hand drive, as this is Ireland.
- **The gears change by themselves**, when the engine turns as fast as the real
  one was heard to be changed at (`up`). The ratios of the Stratos and the Delta
  are the published ones; the Fulvia's are from how far its note drops. `last` is
  shorter than on the road, or none would be out of second in these lanes.
- **Each thumb has one job** (`ui/carControls.ts`, `CAR_CONTROLS`): the left one
  only steers, across, from wherever it comes down, and the right one has two
  pedals, with the handbrake over them. The brake says Reverse once the car is
  all but stopped. The karts have the same, and only the bicycles and the boats
  still have the stick. How much it steers
  is from driving the trial with a made-up thumb, late by a fifth of a second
  and a little shaky. What has to be gentle at speed is the middle of the slide
  (`bends`), and not the end of it (`most`), which is what gets a car round a
  corner: so try how tightly it turns hard over as well as whether it weaves.
  The kart has numbers of its own (`steers`), as `KART.gentle` does some of that
  for it already.
- **The sound is one wave**, with each multiple of the engine's turning as loud
  as it was measured to be in a recording of a real one (`voice.orders`). The
  rest of `voice` is by ear.
- **Cockpit** is there whenever a car is standing still, and looks out from the
  driver's seat (`FlyCamera.cockpit`, `eyes`). The left hand goes down to the
  gear lever at each change (`RALLY.shift`), and the two needles are real.
- **Straw bales break up the long straights** in the race and both time trials:
  `bales` in a track says from where to where, and `RACING.bales` how many, how
  far apart and how far out. The room on the track comes in round each, so the
  bales, the fence and the other karts all go by the one thing.
  In a rally car they come `RALLY.shy` less far out, so a rally has a `Track` of
  its own, with the bales at the same places.
- **A co-driver calls the corners** in a time trial, in the voice of whatever
  device it is on until there are recordings: put them in
  `src/assets/co-driver`, where the README says what each is to be called.
  `racing/paceNotes.ts` makes the notes from the track itself, so a new one has
  its own: 1 (slowest) to 6, hairpin or square, long, tightens, opens, over
  crest, and how far to the next. `racing/navigator.ts` says when, by how fast
  they are going, and `ui/noteCards.ts` shows the next two. All the numbers are
  in `RALLY.notes`.
- **Hard over, the tyres hold on more than they should** (`steer.bites`), and
  the engine is let off (`gentle.lifts`), or no corner could be got round at any
  speed. A nudge has none of that. The kart is the same.
- **Country Lap is the usual course in one** (`RALLY.usual`): 7.6 km by
  Farranamoy, the old station at Farrangalway and the Bandon road. Compass Hill
  is there to be picked as well, as they both are in the kart. Times are kept
  for each car, under the track's `id` and the car's.
- **Hedges stop whatever has wheels**: their sides lean, so `world/lowWalls.ts`
  keeps them apart, in `banks`. Nobody on foot is stopped by them, and a horse
  jumps them (`jumpable()`).

## The horses

There are eight at the stables, and a unicorn, nearly two kilometres south of
the town. They wander and graze in the ground each is given (`HORSES.grounds`), stop to watch
anyone who walks up, and can be ridden with nothing on their backs. One with a
`name` in `HORSES.herd` has it on the button for getting up.

- **A horse is one skinned mesh**, so there is no seam at any joint. Both kinds,
  horse and Shetland pony, are made by `models/horse.py` with their bones and
  their ways of going, into `src/assets/horse.glb`: `npm --prefix kinsale run
models`, as for the kart. `horses/horse.ts` mixes the gaits by how fast it is
  really going, so its feet do not slide.
- **Riding is still `flyCamera.ts` steering**, faster, with no flying: the up
  button jumps, out of the water too (`SWIM.jump`). The horse is put under
  whoever is on it, not the other way round.
- **Sent across the water with a double tap it goes as fast as it gallops**
  (`HORSES.surge`), with a wake and the camera further back. With the stick it
  only swims, or nobody could keep it off the boats.
- **The unicorn, Tír na nÓg, flies** (`WINGS`, and `magic` in its coat). `horses/wings.ts` is its
  wings and horn, and `coat.ts` its rainbow mane and tail and gold hooves. Its wings are folded
  on the ground, however fast it runs. In the air it goes by
  the same rules as somebody flying without one, ▲ and ▼ and a double tap, even
  with gravity on (`winging` in `flyCamera.ts`). Got down from, it flies home over
  the roofs: `soar` in `herd.ts`. With ▼ held it folds its wings and dives, and
  pulls out before the ground (`WINGS.dive`), but not before water: there it
  goes under with a splash. With ▲ held for two seconds it turns its nose to the
  sky and goes straight up, faster (`WINGS.soar`). Flown at a wall it goes over on
  its side and gallops along it (`WINGS.wall`, and `runs` in `flyCamera.ts`), for
  as long as there is wall, and room beside it. In a race it stays on the ground.
- **Slow and medium only count while the buttons for them are shown**, which they
  are not to begin with. Hidden, everything goes as fast as it can.
- **Up on one they have a helmet, and three outfits to pick from** (`OUTFIT`),
  until they set off; it all comes off when they get down. The clothes are in
  `person/attire.ts` and the hats in `person/hats.ts`. Hair is pressed flat under
  a hat, down to its `edge`. The picture on each card is of the person themselves,
  taken the first time it is wanted: `ui/portraits.ts`.
- **And three things to do on it**, by the clothes: just ride, show jumping, or a
  horse race. All of it is `MEETING` and `src/meeting/`, in the big field across
  the road from the stables. It is only there for somebody on a horse: to
  anybody else that is a field, with nothing in it to jump.
  - `oval.ts` is the racecourse, as how far round and how far across, which is
    all that the others in the race (`rider.ts`) go by. `fences.ts` is the show
    jumping in the middle of it, in the course's own metres.
  - Nothing there is jumped by itself: the arrow over the next fence turns gold
    when it is time to press ▲. A pole that is hit falls and costs
    `fences.costs` seconds. A refusal would only be somebody stuck.
  - They are steered like the kart while it is on (`flyCamera.paces`), and
    turned along a rail and not stopped by it, so holding the stick forward is
    enough to get round, only not first.
- **Sat on and going nowhere it fidgets** (`HORSES.fidgets`): `horses/fidgets.ts`
  picks whether it swishes its tail, stamps, neighs or rears, and `horse.ts`
  does it on top of standing still.
- **Biscuit** (`BISCUIT`, `CAT`, `horses/cat.ts`) is the ginger cat, and a real one. He
  sleeps on his own hay beside the barn, and gets up now and then to walk about
  the yard. `models/biscuit.py` makes `src/assets/biscuit.glb`, fur and all, off
  photographs of him: `biscuit_shape.py` is his shape and his markings, and
  `POSES` is how he sits and lies. His fur is thousands of strips with hairs on
  them, in no order, so drawing fewer of them is a thinner coat and not a bald
  patch.
- **Stand still in the yard and Biscuit comes over** (`CUDDLE`), by way of
  `flyCamera.wayTo`, and rubs round their legs. Down is then to sit cross-legged
  with the cat on their lap, until up or the stick. `flyCamera.sitDown` keeps
  those presses from the kneeling and jumping they are for otherwise.
- **Its path is turned and not eased round** (`HORSES.corner`,
  `flyCamera.corner()`), or it went wide of every corner at a gallop. It leans
  in, and so does its rider (`Mount.lean`).
- **Got down from away from home it gallops back** (`HORSES.homeward`), by the way
  `core/route.ts` finds. Once nobody can see it, it is there.
- **The stables are gone into**, so their walls are thin solids and are kept out
  of `lowWalls`, or people indoors would jump at them. A door is pushed by whoever
  walks at it and swings on a spring: `SwingDoors` in `world/stables.ts`.

- **Each has a stable of its own**, with the name on the door
  (`stable` in `HORSES.herd`). They go in for their dinner and come out again
  (`HORSES.stabled`). It is in a tub just where the nose of the one that lives
  there comes to (`tub` in `world/stables.ts`), and they have it with somebody up
  too, if they are ridden in. The way to the door is found as the way home is,
  and from there it is straight in.

## The gnomes at Robin Rise

Nine of them stand about the garden (`GNOMES`, `world/gnomes.ts`), one waving
the chequered flag by the drive. A new one is a line in `GNOMES.all`: where, what
he looks at, his colours, and what he `does`.

## The dogs at Robin Rise

`horses/dogs.ts` is what the two of them do, and `horses/dogShape.ts` is them: a
curly golden one and a Yorkshire terrier, off their owners' photographs. They are
not models but round lumps run together, with strips of drawn hair laid on, made
when somebody first comes near. Where they go is `DOGS.haunts`. Whoever stands
still near them for five seconds is trotted up to and jumped up and down at, and
down is to kneel and pet the one that is at them (`doing.pets`); up or the stick
gets them up again.

Monty always has his stick with him (`horses/stick.ts`, `MONTY`). When he has come up
to somebody they can **Throw the Stick**, and he brings it back,
however often. It is only thrown to where there is a way for him to run.
`horses/fetched.ts` is the stick itself, in his mouth, their hand and the air, and
Roger's chicken as well.

Jaeger (`JAEGER`) is the black cat with white socks who has a cushion in the sunny
corner by the sheds. He is Biscuit in another coat (`coloured` in
`horses/cat.ts`), so there is one model for the two of them, and he can be
cuddled the same way. The dogs keep off him.

## Roger, behind 70 Eltin's Wood

`horses/roger.ts` is the chocolate brown spaniel who runs round and round one of the
back gardens. He is Monty's shape made longer and lower, with some hair stood up on
his head (`CHOCOLATE` in `horses/dogShape.ts`), and `ROGER` in the config is how he
goes. Whoever comes into the garden is brought his rubber chicken
(`horses/chicken.ts`), and he sits and waits: **Throw the Chicken** has them take it
and throw it (`toss` in `person/person.ts`), and he fetches it, as often as they
like. When they go he drops it and is off round again. Where the fences, the grass
and the things stood on it are comes from `gardenAt` in `world/backGardens.ts`.

## What would make it better

- **Two shelves too close together** make a cliff, or a row of peaks, as every
  house where the ground was not measured has level ground banked up round it.
- **Finer ground.** Only 1.9 of the map's 40 square kilometres were measured from
  the air. Compass Hill, both forts, the Dock and Sandycove are from space, at
  30 m, and see the tops of trees as ground.
- **The rest of the survey.** About 960 buildings have been looked at; the
  other houses, mostly out of town, are built by rule.
- **Speed.** It is built for how it looks, with full-resolution textures,
  shadows and up to 56,000 trees and bushes. Phones and tablets get a lighter
  version, but it has not been tuned on a real one.
- **Memory.** iOS closes a page that uses too much, without a word. So shapes
  go to the graphics card as they are made and are not kept in the page
  (`src/render/builder.ts`), and code run for every square of the map makes no
  new objects. A big list that is finished with is given back there and then by
  `letGo()` (`src/core/letGo.ts`), as a browser left to itself still had 140 MB
  of them when loading ended. **It is empty after that**, so only for what
  nothing will read. Models go by `onlyOnCard()`, and are not fetched until the
  town is up and they have landed, one at a time (`src/core/inTurn.ts`): but for
  any that a link to a place starts somebody beside, which are downloaded while
  the town is built and are there when it is first seen (`PACE.near`). Which of the five towns in
  `QUALITY` a device begins with goes by its graphics chip and its memory
  (`src/core/device.ts`), or on an iPad by the shape of its screen: only the
  Pros with an M4 or better begin with more than `light`. An iPhone begins
  with `light` too: a 17 Pro drew `fine`, which is `light` drawn sharper, at 23
  frames a second, and closed the page, or froze, when it was given more. Any that fails, loading or later, gets the next one down when it tries again, and begins
  there for two weeks before it is tried with more, twice as long each time that
  is too much (`src/core/careful.ts`). Add
  `?quality=high`, `tablet`, `fine`, `light` or `least` to the address to try one. The simulator does not
  enforce the limit: measure there, but try it on a real one. An iPad A16 had its
  graphics card taken back with `light`, and with `least` when that was 540 MB by
  the debug card. So `least` leaves out whatever is under 20 cm (`specks`), and
  is a hundred less. What would do
  away with it is keeping only the part of town near the camera.

## Checking the whole map

In a dev build, `kinsale.audit()` in the console goes over every building,
road and tree for things that could not be so: doors in the air or in the
ground, houses with no way in, buildings in the road, in the sea or in each
other, big blocks all one colour, roads too steep to drive, trees in the
street. It gives each kind as a list with places, worst first; see
[src/audit.ts](src/audit.ts). Run it after anything that moves the ground.

## Loading only one spot

All of it takes about twenty seconds to load, which is a long wait to look at one
wall again. In a dev build, put where to look after a `#`, and how many metres
round about to build (150 if left out):

    http://localhost:5175/#near=51.7021,-8.5213,150

That takes about six, and stands you there. The houses, streets, plants, hedges
and the slowest of the one-off places outside the circle are left out, and so is
the flight down from space. The ground, the water and the shore are all there,
and so are the other one-off places, which take next to no time. What is inside is
as it is in the whole town: the same trees in the same spots, only turned and
tinted a little differently. Changing the numbers loads it again.

It is in [src/core/nearby.ts](src/core/nearby.ts), and none of it is in the built
game. `kinsale.audit()` needs the whole town, so not with this. To see where the time goes,
`performance.getEntriesByType("mark")` has each step of the loading.

## How well it is running

Tap the word "Settings" five times, and the developer's settings have a button
for each way the town can be drawn, which loads it again that way, and one for
"Debug info": how quickly it is drawn, what the graphics card has been given to
keep, and the last forty frames that came late with what was going on in each
([src/core/gauge.ts](src/core/gauge.ts)). It can be copied and sent, which is how
to find out about a device that is not here. Safari tells a page nothing about
memory or how long the graphics card took, so the memory is added up from what it
is handed, and a late frame that took little script was the graphics card's.

It also has how big the page, the game and the screen say they are, and each
change to that since it was opened, for a strip along an edge that should not be
there. "Show the edges of the screen" draws round them, for a screenshot:

- **Pink** is page that the game does not reach, which is for the page to mend.
- **Black outside the red line** is not the page's. The phone has put the page
  somewhere else, and only what it is told when the game is added can help.
- **No red line on one side** is page that is off the screen there.

### When it is left and come back to

On an iPad the town takes about 1.3 GB, and Safari keeps the last two pages that
somebody has left just as they were, in case they go back. So opening it again was
two towns at once, and now and then the new one was stopped for it. Three things
keep that from happening:

- The page is sent with `no-store` (`vercel.json`), and Safari does not keep a
  page that says so. It costs a megabyte more each visit; the map and the models
  are kept as ever.
- What it has on the graphics card is handed back as it is left (`pagehide` in
  `main.ts`), for wherever else it is served from.
- The first time that the card is taken away, it is tried again just as it was,
  before being given less for two weeks (`onceMore()` in `core/careful.ts`).

### Timing it on an iPad

**Not from the dev server by its address on the network.** Safari runs a page
that came over plain `http` without its quick compiler, and the same sums took
sixty times as long: everything measured that way is wrong, and loading takes
minutes. It has to come over `https`.

And never go by one number. The same view takes 22 ms or 37 from one minute to the
next, by how fast the graphics card has chosen to run. To see what something
costs, draw with and without it in turn, over and over, in the one sitting. If it
is suddenly a perfect 60, look whether it is drawing at all: when the graphics
card has been taken away the page goes on and the picture stops.

## Keeping it quick

The whole town is on show at once from up in the air, so what matters is not
drawing what cannot be seen. Each of these is a distance in `src/config.ts`:

- Trees and bushes are drawn in full near by, as a few cards further off, and as
  a lump and five to fourteen cards beyond that (`GREEN.near`, `plainBush`,
  `plainTree`).
- Further off again each is one flat picture of itself, turned to face the
  camera and lit like the rest (`GREEN.flatBush`, `flatTree`;
  `world/farTrees.ts`).
- With `least` people are cut half as finely, which is a third of the triangles
  (`people` in `QUALITY`, `person/shapes.ts`), but for you while you dress.
- From `fine` down there are fewer of those the further off they are (`thins` and
  `woods` in `QUALITY`). Each shrinks away at a distance of its own, and the rest
  are bigger for it, so that none is seen to go and no wood goes bald.
- The water's reflection is drawn every second frame, every tenth while the
  camera is still, and not at all where no sea can be seen (`WATER.reflectEvery`,
  `reflectStillEvery`). **A game with moving boats will want the second lower.**
  When all that can be seen of the sea is far off, as from the hills that the
  rally goes over, it is drawn a quarter as often and from much less
  (`WATER.distant`). How far off it is comes from `Unseen.sea`.
  With `least` there is none: the sea has only the colour of the sky in it.
- **Everything far off is one piece, drawn all at once** (`render/distant.ts`).
  Each square of the town and the ground leaves a rough copy of itself as it is
  made, and beyond `far.from` in `QUALITY` the copies are drawn and the squares
  are not. They are lit by their corners alone (`render/plain.ts`). High over the
  harbour that is 125 things to draw where it was 1,100.
- So that nobody sees one become the other, somebody sent a long way is looked
  down on from above for half a second as they set off. All along the way, and
  all round the end of it, is made near then, and the camera comes back behind
  them (`survey()` in `core/flyCamera.ts`). It stays near until it is out of
  sight (`held` in `render/distant.ts`).
- **Keep each shader small.** A phone's driver may write out every branch and
  every call of one in full. All the surfaces were painted by one program
  (`render/surfaces.ts`), and on a Galaxy A32 that took over two gigabytes before
  it drew anything, so Android closed it at every quality. Now there is a program
  for each material.
- There is no one thing that is slow. Facing the town no kind of thing takes an
  iPad more than two milliseconds of twenty-two, as without it there is only
  something else behind to be drawn. But just short of keeping up, its graphics
  card settles at a slower speed and stays there: a tenth more to draw was 24
  frames a second and not 37. So small savings are worth having.
- Each `QUALITY` says how far off things are drawn from fewer
  triangles: trees, the ground (`detail`), small parts of buildings (`crumbs`, by
  `thinOut()` in `render/builder.ts`), and what is in the water's reflection.
- Down among the houses, whatever is wholly behind a roof or a hill is not drawn
  (`render/unseen.ts`). It is given everything on the frames that a shadow is
  drawn afresh, as what cannot be seen may still throw one. The reflection goes
  without it too: that is the view from down at the water, where whatever is
  behind something from up here is behind it as well.
- From where the last of its small parts is left off, a house is only the outline
  of each flat piece of it (`ROUGH`, `roughly()` in `render/builder.ts`): a wall
  was mostly strips round windows that were not drawn from there, and is two
  triangles. It is a second list of which corners to join, beside the first.
- Moored boats are a third of their triangles from further off than
  `ROUGH.boatFrom` says (`fromAfar()` in `world/boats.ts`), a square of them at a time.
- Hedges and moored boats stop altogether once they are specks (`SPECK`), and of
  the real trees only those in front of the camera are drawn (`fillNear()` in
  `world/trees.ts`). A rally is all lanes with trees down both sides.
- What is painted on the balloons and the rally cars is only there for somebody
  near enough to make it out, or who has picked one from the menu, and is let go
  of again when they leave: until then each is the one colour that it mostly is
  (`UP_CLOSE`, `render/upClose.ts`).
- Trees are only made when somebody comes near them, and thrown away after.
- How sharp it is goes by how many dots there are in all (`dots`), and not only by
  how many to a point: at 1.25 to each, a phone had a third of an iPad's picture,
  on the sharper screen.
- When frames still come slowly the picture is drawn at a smaller size, and put
  back once they do not (`SHARPNESS`, `render/sharpness.ts`). If the smallest is
  slow too, reflections, grass and the shade in corners go, a step at a time
  (`EASE`, `render/ease.ts`), and the next visit begins with less.
- The smallest parts of buildings, the edges of windows and the faces of kerbs
  each stop at their own distance (`TRIM`).
- The ground uses fewer posts wherever that moves it by less than a third of a
  pixel, and no grain beyond `GROUND.plainFrom`.
- Shadow pictures are drawn by themselves, before the picture (`Sun.draw()`), one
  a frame and a few frames apart (`SHADOW.apart`). All three at once, or with
  all that the picture has in it, was ten million triangles in one frame, and an
  iPad stuck each time. The wider ones leave out what is less than a dot in them
  (`SHADOW.detail`).
- What is loaded after the town is got ready for the graphics card before it is
  seen (`Picture.warm()`). **Anything new that comes late needs that too**, or
  everything stops the first time somebody looks at it.
- The widest of them has nothing in it that is smaller than one of its own dots,
  on every level but `high` (`SHADOW.wide`): no small parts of buildings, no
  hedges, nothing low, half the far trees, each bigger to make up for it, and
  coarser ground. It is drawn in one go, so its size is felt as a stutter.
  Whatever is put out for it must be put back before the picture is drawn.
- The middle one is most often the biggest of the three, and is looked at from
  nearer, so less can go (`SHADOW.middle`): specks, moored boats and the finer
  detail of the ground. Trees and hedges are missed if they do.
- From far off a kart, a rally car or a bicycle is one plain shape (`FAR_OFF`,
  `kart/farOff.ts`): each go-kart is 36 pieces and 33,000 triangles near to, and
  they stand four in a row. It is beside the model and not in it, as other
  people's are copied from what is in that.
- With `light` and `least` a blade of grass is one triangle and not three
  (`bent` in `QUALITY`).
- **A corner of the town is twenty bytes on the graphics card and not
  thirty-two** (`render/packing.ts`), which for eight million of them is ninety
  megabytes. Where it is is counted in steps of 1 to 8 mm from the middle of its
  square, so each square's mesh is moved and stretched, and **its geometry's own
  box and sphere are in those steps**: `geometry.userData.about` is the sphere in
  metres. A material that is given to `MeshBuilder.tiles()` has to say `packed`
  to `dress()`, or it is lit as if it faced nowhere; and if it reads texture
  coordinates of its own, the builder has to be told they are `measured`. What
  does not fit is left as it was.
- A shadow picture is redrawn only once the camera has gone far enough to need a
  different one (`SHADOW.slack`). **A game that adds things that move must have
  the nearest one redrawn every frame**, or their shadows will stay behind.
