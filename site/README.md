# games.chofter.com

The static gallery that links to every game in this repo.

## Build

```bash
npm --prefix site run build
```

That builds **every game** and then the gallery. Output lands in `site/dist/`,
which is entirely self-contained — deploy that folder and nothing else:

```
site/dist/
  index.html          the gallery, with styles.css inside it
  manifest.webmanifest
  sw.js               offline cache
  chofter-logo-<hash>.png
  icons/              the Chofter mark, at every size the install needs
  apps/               App Store icons, content-hashed
  games/
    bee/
      index.html      the game
      card-<hash>.png
      <asset>-<hash>.jpg  the game's own pictures, emitted by its build
      manifest.webmanifest
      version.json
  version.json          build stamp, polled by running pages
```

## Installing it

Two metas decide how an installed copy sits on the screen, and both are set the
way they are for a reason:

- `apple-mobile-web-app-status-bar-style: default` — sits the app _below_ the
  status bar. `black-translucent` puts it underneath, and iOS then makes the
  web view a status bar shorter than the screen while still starting it at the
  top, stranding those 20pt as a bare strip along the bottom.
- `theme-color` is white on light and black on dark, not the brand amber. iOS
  tints the status bar of an installed app with it, and an orange bar behind
  the clock and battery looks like a bug rather than a brand.

iOS records both when the app is added to the home screen, so changing them
only takes effect for a copy installed afterwards.

The gallery is a PWA. Add it to the home screen and it opens full-screen with
no browser chrome, under the Chofter knotwork icon — and because games live on
the same origin, tapping one stays inside the installed app.

Each game also gets its own manifest, so a game page can be installed directly
as its own app if you'd rather skip the gallery.

Tapping a card puts a turning rainbow round it and changes Play to Loading until
the game arrives (`CARD_LOADING` in `build.mjs`, `.card.loading` in
`styles.css`).

The icons in `site/assets/icons/` are generated from `assets/web-app-manifest-512x512.png`
(Chofter's own mark) flattened onto the site's cream — iOS drops transparency,
so an unflattened icon would sit on black. To regenerate them after a logo
change:

```bash
python3 - <<'PY'
from PIL import Image
src = Image.open('site/assets/web-app-manifest-512x512.png').convert('RGBA')
BG = (253, 247, 236, 255)
def render(size, inset):
    c = Image.new('RGBA', (size, size), BG)
    box = round(size * (1 - inset * 2))
    c.alpha_composite(src.resize((box, box), Image.LANCZOS), ((size - box) // 2,) * 2)
    return c
render(192, 0.08).save('site/assets/icons/icon-192.png')
render(512, 0.08).save('site/assets/icons/icon-512.png')
render(512, 0.20).save('site/assets/icons/icon-maskable-512.png')  # 80% safe zone
render(180, 0.10).save('site/assets/icons/apple-touch-icon.png')
PY
```

The service worker precaches the gallery and stale-while-revalidates everything
else on the origin, so a game you've played once keeps working with no network.
Its cache name carries the build timestamp, so each deploy replaces the old one.

## Images are cached forever, on purpose

Pictures are most of what this site weighs and almost never what changes, so
they don't live in the per-build cache at all. Every image gets a content hash
in its filename — Vite does it for a game's own assets, `stampAsset` does it
for the gallery's cards, logo and App Store icons — and anything named that way
is kept in `chofter-assets`, a cache with no build stamp on it that a deploy
never bins.

The hash is what makes that safe rather than reckless: the name is a promise
about the bytes. Redraw a card and it is staged as `card-<newhash>.png`, the
page links to the new name, and the old file is simply never requested again —
the cache-bust is the URL. Nothing has to be expired, and nothing that hasn't
changed is downloaded twice.

`vercel.json` puts the same policy at the HTTP level, so a returning browser
doesn't even ask. It holds three rules, and since JSON can't carry comments,
here is what each is for:

| `source`                                          | why                                                                                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/:prefix*/:name-:hash([A-Za-z0-9_-]{8}).:ext(…)` | The hashed images: `max-age=31536000, immutable`. Matching on the hash is what keeps `icons/icon-192.png` out of it.                              |
| `/(.*)version.json`                               | `no-store`. Cached, the stamp would advertise its own deploy for as long as the CDN felt like it and no open tab would ever hear about a new one. |
| `/sw.js`                                          | `no-cache`. It carries the build id, so it has to be revalidated or the worker never updates.                                                     |

Vercel validates that file against its schema before it builds anything, and
rejects unknown keys — including `"//"` used as a comment. A deployment that
fails with nothing but a link to the project-configuration docs is this, not
your build.

Two consequences worth keeping in mind if you touch it. The immutable rule is
matched on the filename (a dash, eight hash characters, a media extension), so
don't hand-name a file that way unless you mean it. And the PWA icons under
`icons/` deliberately stay on stable names: they're install-time identity read
from the manifest by the operating system, not by the page, and a home-screen
icon whose URL moves every deploy is a liability.

## Telling a running app it's out of date

Every build writes `version.json` — at the root and next to each game — holding
the same build stamp. The gallery and every game read it once a minute (and whenever the
app is brought back to the foreground), and if the stamp has changed since the
copy it first saw, they offer "A new version is ready". Taking the offer deletes
the caches and reloads, which is the part that matters: without the cache
purge the service worker would hand back the very page you're trying to
replace. `chofter-assets` is the exception — see above.

The service worker deliberately does _not_ intercept `version.json` — a cached
update-check can never notice an update. Keep it that way if you touch
`renderServiceWorker`.

### Unwedging a copy by hand

Every page defines `window.chofter`:

```js
chofter.build; // the build stamp this copy is running
chofter.diagnose(); // build, URL, standalone?, every viewport measurement, caches, workers
chofter.update(); // take a pending update now — purge the caches and reload
chofter.reset(); // unregister the worker, bin every cache, reload past the HTTP cache
```

`diagnose()` is there because the interesting bugs are all on a device with no
devtools of its own — it returns the numbers worth pasting back.

Service workers and caches are per-origin, so running it in an ordinary browser
tab also fixes the copy installed on the home screen — no reinstall. It's the
hammer for a build old enough that its _own_ update path is broken; the banner
is the polite version and doesn't touch the worker.

Two rules the update path learned the hard way:

- **Never await the service worker before reloading.** `registration.update()`
  can simply never settle on iOS — the worker is torn down mid-install and the
  promise hangs, which left the banner stuck on "Updating…" for good. Both
  copies now purge the caches with a timeout and reload regardless.
- **Precache one URL at a time, and don't precache `./`.** `cache.addAll` is
  all-or-nothing, so a single URL that 404s or redirects fails the whole
  install and kills the worker; a bare directory URL is the entry most likely
  to redirect, and a redirected response can't be cached at all.

The game's copy of this lives in `bee/src/core/updates.ts`; the gallery's is a
small inline script in `build.mjs` (`UPDATE_WATCH`), so the gallery stays two
files with no build step of its own. They implement the same contract — change
one and check the other.

Other scripts:

| Command                            | What it does                                 |
| ---------------------------------- | -------------------------------------------- |
| `npm --prefix site run build`      | Build all games, then the gallery            |
| `npm --prefix site run build:site` | Gallery only — fast, for tweaking the design |
| `npm --prefix site run serve`      | Preview `site/dist` at http://localhost:4173 |

## Games that aren't in this repo

Native apps are listed by hand in `APP_STORE` at the top of `build.mjs` — name,
App Store id, and an icon in `site/assets/apps/`. They render in their own
section under the playable games, as links out rather than cards you can press
play on.

The links are built as `apps.apple.com/app/id<id>`, without Apple's `/ie/`
storefront segment: with it, every visitor lands in the Irish store.

## How a folder becomes a game

`build.mjs` treats every top-level folder in the repo as a candidate, skipping
`site`, `docs`, `node_modules` and anything starting with a dot. For each one it:

1. Runs `npm install` if `node_modules` is missing, then `npm run build` — if
   the folder has a `package.json` with a `build` script.
2. Copies the whole of `<game>/dist/` to `site/dist/games/<game>/`. The whole
   folder, not just `index.html`, so a game that builds to multiple files works
   too.
3. Copies `card.png` next to it.

A folder with no `dist/index.html` after all that is skipped with a warning —
the build doesn't fail. So you can keep non-game folders at the root safely.

## Adding a game

Drop it in as a top-level folder with its own `package.json` and a `build`
script that writes to `dist/`. Then:

- **`card.png`** — the gallery looks for it at `card.png`, `assets/card.png` or
  `public/card.png`. Any aspect ratio works (it's cropped to 16:10), but around
  1280×800 is the sweet spot. Without one the card falls back to a coloured
  tile with the game's initial, so a missing card never looks broken — it just
  looks less good.
- **Title and description** come from the folder name and `package.json`'s
  `description`. To override either, add a `game.json`:

  ```json
  {"title": "Bee", "description": "Fly a bee, found a hive."}
  ```

- **In Korean**: give `game.json` a `korean` with a `title` and `description` of
  its own, for when the Korean flag is chosen. Without them the card stays in English.

**Build your game with relative asset URLs.** Games are served from a sub-path
(`/games/<name>/`), not the domain root, so absolute `/assets/…` paths break.
In Vite that means `base: './'`.

## Korean or English

The round flag in the corner of the front page is the language it is in. Tap it
and the other flag bounces out from behind; tap that one to change over. Both
languages are in the page: `written()` in `build.mjs` puts the Korean in a
`data-ko` beside the English, and the `LANGUAGE` script swaps them. The choice is
kept as `chofter.language`, and the games go by that as well. Until somebody
chooses, it is whatever the tablet is in.

## Sharing

The one thing here that needs a server. The functions in the repo's `/api`
folder are picked up by Vercel by themselves:

| Request                     | What it does                                                 |
| --------------------------- | ------------------------------------------------------------ |
| `POST /api/share`           | Puts a photograph and a recipe in R2, and answers with an id |
| `POST /api/unshare?id=<id>` | Throws one away, for whoever shared it                       |
| `GET /api/dogs/<id>/photo`  | The photograph                                               |
| `GET /api/dogs/<id>/model`  | The recipe, or for an old one its `.glb`                     |

In the bucket they are `<user>/<dog>.jpg` and `<user>/<dog>.dog` (`.glb` for old
ones), and the id is `<user>-<dog>`. The bucket can and should stay private. These have to be set in
Vercel:

- `R2_ENDPOINT`, as Cloudflare shows it: `https://<account>.r2.cloudflarestorage.com`,
  with or without the bucket's name on the end
- `R2_ACCESS_KEY_ID` and `R2_SECRET`, of a token that can read and write objects
- `R2_BUCKET`, only if it is not `chofter-games` and is not on the end of the
  endpoint either

Without them the game says that sharing is not working just now, and the reason
is in Vercel's log.

**There is only so much room**, and `MOST` in `api/_room.js` says how much: 30 dogs
for each player, and 5 GB for everybody together, which is thirty thousand dogs or
so. There are no accounts, so somebody determined can become a new player, and it is
the second number that looks after the bill. `tally.json` in the bucket keeps count.
If anything is ever deleted from the bucket by hand, delete that too, and it is
added up again.

**Only whoever shared a dog can take it down.** Their id is in the link, so it proves
nothing; their tablet also has a key, and `<user>/key` holds what it adds up to. The
first key to be used on a folder locks it.

`npm --prefix site run serve` runs them as well, given the same settings, and a
game's own dev server passes `/api` on to it.

Pets is in Kinsale as well, and kinsale.app passes these on to here
(`kinsale/vercel.json`).

## Deploying

`site/dist` is gitignored, so this is meant to be built in CI: run the build
command above and publish `site/dist` as the site root. Any static host will
do, except that sharing needs the functions in `/api`.

If you'd rather commit the built output instead, remove `dist` from the root
`.gitignore` (note that would also start committing each game's `dist/`).
